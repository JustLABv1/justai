# Run with: ruby charts/justai/tests/scaling_test.rb
require 'minitest/autorun'
require 'open3'
require 'tmpdir'
require 'yaml'
require 'json'

class ScalingChartTest < Minitest::Test
  CHART = File.expand_path('..', __dir__)
  S3 = {
    'config' => { 'transcription' => { 'storageDriver' => 's3', 's3Bucket' => 'media' } },
    'secrets' => { 'refs' => { 's3AccessKey' => { 'name' => 's3' }, 's3SecretKey' => { 'name' => 's3' } } }
  }.freeze

  def render(values = {}, error: nil)
    Dir.mktmpdir('justai-chart-test') do |dir|
      path = File.join(dir, 'values.yaml')
      File.write(path, values.to_json)
      out, err, status = Open3.capture3({ 'HELM_PLUGINS' => File.join(dir, 'plugins') },
                                        'helm', 'template', 'scaling-test', CHART, '-f', path)
      if error
        refute status.success?, 'invalid scaling configuration rendered successfully'
        assert_includes err, error
        return
      end
      assert status.success?, err
      YAML.load_stream(out).compact
    end
  end

  def deep_merge(a, b)
    a.merge(b) { |_k, x, y| x.is_a?(Hash) && y.is_a?(Hash) ? deep_merge(x, y) : y }
  end

  def find(docs, kind, component)
    docs.find { |d| d['kind'] == kind && d.dig('metadata', 'labels', 'app.kubernetes.io/component') == component }
  end

  def test_defaults_stay_single_replica_without_autoscaling
    docs = render
    %w[backend frontend].each do |component|
      assert_equal 1, find(docs, 'Deployment', component).dig('spec', 'replicas')
      assert_nil find(docs, 'HorizontalPodAutoscaler', component)
      assert_nil find(docs, 'PodDisruptionBudget', component)
    end
  end

  def test_replicas_spread_softly_across_nodes
    docs = render
    %w[backend frontend].each do |component|
      spread = find(docs, 'Deployment', component).dig('spec', 'template', 'spec', 'topologySpreadConstraints')
      assert_equal 1, spread.length
      assert_equal 'ScheduleAnyway', spread.first['whenUnsatisfiable']
      assert_equal component, spread.first.dig('labelSelector', 'matchLabels', 'app.kubernetes.io/component')
    end
    off = render({ 'backend' => { 'spreadAcrossNodes' => false } })
    assert_nil find(off, 'Deployment', 'backend').dig('spec', 'template', 'spec', 'topologySpreadConstraints')
  end

  def test_autoscaling_and_disruption_budgets
    values = deep_merge(S3, {
      'backend' => { 'autoscaling' => { 'enabled' => true, 'targetMemoryUtilizationPercentage' => 80 },
                     'podDisruptionBudget' => { 'enabled' => true } },
      'frontend' => { 'autoscaling' => { 'enabled' => true, 'maxReplicas' => 6 },
                      'podDisruptionBudget' => { 'enabled' => true } }
    })
    docs = render(values)
    backend_hpa = find(docs, 'HorizontalPodAutoscaler', 'backend')
    assert_equal 'scaling-test-justai-backend', backend_hpa.dig('spec', 'scaleTargetRef', 'name')
    assert_equal [2, 4], [backend_hpa.dig('spec', 'minReplicas'), backend_hpa.dig('spec', 'maxReplicas')]
    assert_equal %w[cpu memory], backend_hpa.dig('spec', 'metrics').map { |m| m.dig('resource', 'name') }
    assert_equal 6, find(docs, 'HorizontalPodAutoscaler', 'frontend').dig('spec', 'maxReplicas')
    %w[backend frontend].each do |component|
      refute find(docs, 'Deployment', component)['spec'].key?('replicas'), 'the HPA owns the replica count'
      pdb = find(docs, 'PodDisruptionBudget', component)
      assert_equal 1, pdb.dig('spec', 'maxUnavailable')
      assert_equal component, pdb.dig('spec', 'selector', 'matchLabels', 'app.kubernetes.io/component')
    end
  end

  def test_frontend_scales_without_shared_storage
    docs = render({ 'frontend' => { 'replicaCount' => 3 } })
    assert_equal 3, find(docs, 'Deployment', 'frontend').dig('spec', 'replicas')
  end

  def test_several_backends_need_shared_media_storage
    render({ 'backend' => { 'replicaCount' => 2 } }, error: 'emptyDir')
    render({ 'backend' => { 'replicaCount' => 2 }, 'uploads' => { 'persistence' => { 'enabled' => true } } },
           error: 'ReadWriteMany')
    render({ 'backend' => { 'autoscaling' => { 'enabled' => true } } }, error: 'emptyDir')
    render({ 'deploymentMode' => 'monolith', 'replicaCount' => 2 }, error: 'emptyDir')

    rwx = render({ 'backend' => { 'replicaCount' => 2 },
                   'uploads' => { 'persistence' => { 'enabled' => true, 'accessModes' => ['ReadWriteMany'] } } })
    pvc = rwx.find { |d| d['kind'] == 'PersistentVolumeClaim' && d.dig('metadata', 'labels', 'app.kubernetes.io/component') == 'uploads' }
    assert_equal ['ReadWriteMany'], pvc.dig('spec', 'accessModes')
    assert_equal 2, find(render(deep_merge(S3, { 'backend' => { 'replicaCount' => 2 } })), 'Deployment', 'backend').dig('spec', 'replicas')
  end

  def test_invalid_autoscaling_is_rejected
    render(deep_merge(S3, { 'backend' => { 'autoscaling' => { 'enabled' => true, 'minReplicas' => 3, 'maxReplicas' => 2 } } }),
           error: 'maxReplicas must not be below minReplicas')
    render({ 'frontend' => { 'autoscaling' => { 'enabled' => true, 'targetCPUUtilizationPercentage' => '' } } },
           error: 'needs targetCPUUtilizationPercentage')
    render({ 'deploymentMode' => 'monolith', 'frontend' => { 'autoscaling' => { 'enabled' => true } } },
           error: 'only supported with deploymentMode=microservices')
  end
end
