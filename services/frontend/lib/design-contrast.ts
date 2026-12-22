export type Color = [red: number, green: number, blue: number, alpha: number]

const luminance = ([r, g, b]: Color) => {
  const [x, y, z] = [r, g, b].map((channel) => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * x + 0.7152 * y + 0.0722 * z
}

export function contrast(a: Color, b: Color) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** Lays a translucent color over an opaque one. */
export function blend(top: Color, bottom: Color): Color {
  const mix = (i: number) => top[i] * top[3] + bottom[i] * (1 - top[3])
  return [mix(0), mix(1), mix(2), 1]
}

/**
 * A replacement for text that cannot be read on its background, else null.
 * The limit is far below the usual 4.5: quiet grey text is a design decision,
 * dark text on a dark button is a mistake.
 */
export function readableColor(text: Color, background: Color) {
  if (text[3] < 0.1) return null // drawn some other way, e.g. a gradient
  if (contrast(blend(text, background), background) >= 2) return null
  return contrast([255, 255, 255, 1], background) >
    contrast([24, 24, 27, 1], background)
    ? "#ffffff"
    : "#18181b"
}
