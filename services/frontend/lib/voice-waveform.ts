// RMS per time window preserves pauses. Compress the dynamic range for quiet syllables.
export function waveformLevels(pcm: Float32Array, bars = 96) {
  const values = Array.from({ length: bars }, (_, i) => {
    const start = Math.floor((i * pcm.length) / bars)
    const end = Math.floor(((i + 1) * pcm.length) / bars)
    let energy = 0
    for (let j = start; j < end; j++) energy += pcm[j] ** 2
    return Math.sqrt(energy / Math.max(1, end - start))
  })
  const peak = Math.max(0.0001, ...values)
  return values.map((v) => Math.sqrt(v / peak))
}
