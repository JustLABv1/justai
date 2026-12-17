# Run with: ruby charts/justai/tests/transcription_limits_test.rb
require 'minitest/autorun'
require 'open3'
require 'tmpdir'
require 'yaml'
require 'json'

# Transcription limits are written to config.yaml only when set, so platform
# admins can change them in the frontend.
class TranscriptionLimitsChartTest < Minitest::Test
  CHART = File.expand_path('..', __dir__)
  LIMITS = %w[audio_retention_days max_session_hours video_upload_max_bytes video_max_duration_hours live_stream_reconnect_seconds].freeze

  def transcription(values = {})
    Dir.mktmpdir('justai-chart-test') do |dir|
      path = File.join(dir, 'values.yaml')
      File.write(path, values.to_json)
      out, err, status = Open3.capture3({'HELM_PLUGINS' => File.join(dir, 'plugins')},
                                        'helm', 'template', 'limits-test', CHART, '-f', path)
      assert status.success?, err
      configmap = YAML.load_stream(out).compact.find { |doc| doc['kind'] == 'ConfigMap' && doc.dig('data', 'config.yaml') }
      YAML.safe_load(configmap['data']['config.yaml'])['transcription']
    end
  end

  def test_limits_are_left_to_the_admin_by_default
    config = transcription
    LIMITS.each { |key| refute config.key?(key), "#{key} is pinned by default" }
    assert_equal 16_777_216, config['video_upload_part_bytes']
  end

  def test_set_limits_are_written
    config = transcription(config: {transcription: {audioRetentionDays: 14, videoUploadMaxBytes: 10_737_418_240}})
    assert_equal 14, config['audio_retention_days']
    assert_equal 10_737_418_240, config['video_upload_max_bytes']
    refute config.key?('max_session_hours')
  end
end
