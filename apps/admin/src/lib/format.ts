/** Money, dates and labels. Every table and chart formats through here, so a
 *  number cannot be shown two different ways on two different pages. */

/* Paystack reports amounts in the currency's smallest unit — cents for USD,
   kobo for NGN — and that is what the payments table stores. Both of those
   have two decimal places, as do all the currencies Paystack settles in, so
   the conversion is a fixed divide rather than a per-currency lookup. */
const MINOR_UNITS = 100

export function money(minor: number, currency: string, compact = false): string {
  const amount = minor / MINOR_UNITS
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      notation: compact && Math.abs(amount) >= 10_000 ? 'compact' : 'standard',
      maximumFractionDigits: compact && Math.abs(amount) >= 10_000 ? 1 : 2,
    }).format(amount)
  } catch {
    // An unknown currency code would otherwise throw and take the page down.
    return `${currency} ${amount.toFixed(2)}`
  }
}

/* Axis ticks need one consistent shape. `money(..., compact)` only compacts
   above 10,000, which on a revenue axis puts "NGN 12K" directly above
   "NGN 9,000.00" — two formats on one scale, and the wider one gets clipped by
   the axis gutter. This always compacts and always drops the decimals. */
export function moneyAxis(minor: number, currency: string): string {
  const amount = minor / MINOR_UNITS
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: amount >= 1000 ? 1 : 0,
    }).format(amount)
  } catch {
    return `${currency} ${Math.round(amount)}`
  }
}

export function count(value: number): string {
  return new Intl.NumberFormat('en-US').format(value)
}

/** Stat-tile and axis figures: 12.9K rather than 12,894. */
export function compact(value: number): string {
  if (Math.abs(value) < 10_000) return count(value)
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

/** "1 payment" / "2 payments". Counts are rendered through `count`, so the
 *  thousands separator comes along too. */
export function plural(value: number, singular: string, many?: string): string {
  return `${count(value)} ${value === 1 ? singular : (many ?? `${singular}s`)}`
}

export function percent(value: number): string {
  return `${value.toFixed(value < 10 ? 1 : 0)}%`
}

export function date(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function dateTime(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** Axis ticks: "Sep 3", with no year — the range is stated above the chart. */
export function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function relative(iso: string | null): string {
  if (!iso) return 'Never'

  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 60) return 'Just now'

  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['minute', 60],
    ['hour', 3600],
    ['day', 86400],
    ['week', 604800],
    ['month', 2592000],
    ['year', 31536000],
  ]

  const formatter = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' })
  let chosen: [Intl.RelativeTimeFormatUnit, number] = units[0]
  for (const unit of units) {
    if (seconds >= unit[1]) chosen = unit
  }
  return formatter.format(-Math.round(seconds / chosen[1]), chosen[0])
}

export function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ')
}

const OUTCOME_LABELS: Record<string, string> = {
  white_won: 'Player won',
  black_won: 'AI won',
  stalemate: 'Stalemate',
  insufficient_material: 'Draw — material',
  draw_claimable: 'Draw claimable',
  ongoing: 'In play',
  unknown: 'Unknown',
}

export function outcomeLabel(outcome: string): string {
  return OUTCOME_LABELS[outcome] ?? titleCase(outcome)
}

/** "Unlimited" is the honest rendering of a null limit — Pro has no ceiling
 *  rather than a very large one. */
export function limit(value: number | null): string {
  return value === null ? 'Unlimited' : count(value)
}
