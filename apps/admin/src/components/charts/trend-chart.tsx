import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ChartCard, ChartEmpty } from './chart-card'
import { ChartTooltip, axisProps, gridProps } from './tooltip'
import { CHROME, SERIES } from '@/lib/palette'
import { compact, count, shortDate } from '@/lib/format'
import type { TimeseriesPoint } from '@/types'

/* All three are daily counts, so they share one axis honestly. Revenue is
   deliberately not here: money on the same scale as counts would be a
   two-scale chart in disguise, and those invent correlations. It gets its
   own card. */
const LINES = [
  { key: 'signups', label: 'Signups', color: SERIES[0] },
  { key: 'games', label: 'Games started', color: SERIES[1] },
  { key: 'players', label: 'Active players', color: SERIES[2] },
] as const

export function TrendChart({ series, stale }: { series: TimeseriesPoint[]; stale?: boolean }) {
  const isEmpty = series.every((point) => !point.signups && !point.games && !point.players)

  return (
    <ChartCard
      title="Activity"
      subtitle="Daily signups, games started, and accounts that played"
      legend={LINES.map((line) => ({ label: line.label, color: line.color, shape: 'line' }))}
      columns={[
        { key: 'date', label: 'Date' },
        { key: 'signups', label: 'Signups', numeric: true },
        { key: 'games', label: 'Games', numeric: true },
        { key: 'players', label: 'Players', numeric: true },
      ]}
      rows={series.map((point) => ({
        date: shortDate(point.date),
        signups: count(point.signups),
        games: count(point.games),
        players: count(point.players),
      }))}
      stale={stale}
    >
      {isEmpty ? (
        <ChartEmpty message="No activity in this range" />
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={series} margin={{ top: 4, right: 12, bottom: 0, left: -12 }}>
            <CartesianGrid {...gridProps} />
            <XAxis
              dataKey="date"
              tickFormatter={shortDate}
              minTickGap={28}
              {...axisProps}
            />
            <YAxis allowDecimals={false} tickFormatter={compact} width={44} {...axisProps} />
            <Tooltip
              // The crosshair finds the x: readers aim at a date, not at a 2px line.
              cursor={{ stroke: CHROME.axis, strokeWidth: 1 }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <ChartTooltip
                    title={shortDate(String(label))}
                    rows={LINES.map((line) => ({
                      label: line.label,
                      color: line.color,
                      value: count(
                        Number(payload.find((item) => item.dataKey === line.key)?.value ?? 0)
                      ),
                    }))}
                  />
                ) : null
              }
            />
            {LINES.map((line) => (
              <Line
                key={line.key}
                /* Straight segments, not a spline: these are one reading per
                   day, and a curve draws a smooth hump implying values on days
                   that have none. */
                type="linear"
                dataKey={line.key}
                name={line.label}
                stroke={line.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                dot={false}
                // The 2px surface ring keeps the marker legible where lines
                // cross, and makes the hit target bigger than the mark.
                activeDot={{ r: 4, strokeWidth: 2, stroke: CHROME.surface }}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}
