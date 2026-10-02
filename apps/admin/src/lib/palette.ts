/** The chart palette, as TypeScript.
 *
 *  Recharts needs real colour strings for its SVG props, so the tokens defined
 *  in index.css are mirrored here rather than read back off the DOM. The two
 *  must stay in step; index.css is the place the reasoning lives.
 *
 *  Every value below was checked with the palette validator against this app's
 *  card surface (#0e111d) — the categorical set for CVD separation and
 *  contrast, the ordinal ramp for monotone lightness and step size. Do not add
 *  a sixth categorical hue by eye: fold the tail into "Other" instead.
 */

/** Categorical — identity. Assigned in this fixed order, never cycled. */
export const SERIES = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181'] as const

/** Ordinal — an ordered scale (the difficulty ladder). One hue, light to dark. */
export const ORDINAL = ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95'] as const

/** Status — state, never a series. Always paired with an icon or a label. */
export const STATUS = {
  good: '#0ca30c',
  warning: '#fab219',
  serious: '#ec835a',
  critical: '#d03b3b',
} as const

/** Chart furniture and the surface the marks sit on. The surface doubles as
 *  the colour of the 2px gaps and rings that separate touching marks. */
export const CHROME = {
  surface: '#0e111d',
  grid: '#1a1f2e',
  axis: '#2a3145',
  muted: '#6b7488',
  /** The de-emphasis hue: context series in an emphasis chart, and the
   *  unfilled half of a meter track. */
  deemphasis: '#39405a',
} as const

/** A slot from the ordinal ramp for position `index` of `total`, so a ladder
 *  of any length still spans the ramp end to end. */
export function ordinalStep(index: number, total: number): string {
  if (total <= 1) return ORDINAL[ORDINAL.length - 1]
  const position = Math.round((index / (total - 1)) * (ORDINAL.length - 1))
  return ORDINAL[position]
}
