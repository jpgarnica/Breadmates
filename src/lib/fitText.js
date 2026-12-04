// Picks the biggest font size (22px down to 15px, one pixel at a time) at which a text still fits in a width.
// `measure(text, px)` returns the text's width in pixels. In the browser it uses a canvas, so the result is measured, not guessed.
export function fitFontSize({ text, measure, maxWidth = 82, start = 22, min = 15, letterSpacing = -0.5 }) {
  for (let px = start; px >= min; px--) {
    const width = measure(text, px) + letterSpacing * text.length
    if (width <= maxWidth) return px
  }
  return min
}
