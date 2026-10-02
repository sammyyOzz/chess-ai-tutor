import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ChartCard, ChartEmpty } from './chart-card'
import { ChartTooltip, axisProps, gridProps } from './tooltip'
import { CHROME, SERIES } from '@/lib/palette'
import { money, moneyAxis, shortDate } from '@/lib/format'
import type { TimeseriesPoint } from '@/types'

/** One series, so no legend box — the title already says what is plotted. */
export function RevenueChart({
  series,
  currency,
  stale,
}: {
  series: TimeseriesPoint[]
  currency: string
  stale?: boolean
}) {
  const isEmpty = series.every((point) => !point.revenue)

  return (
    <ChartCard
      title="Revenue"
      subtitle={`Successful payments per day, in ${currency}`}
      columns={[
        { key: 'date', label: 'Date' },
        { key: 'revenue', label: `Revenue (${currency})`, numeric: true },
      ]}
      rows={series.map((point) => ({
        date: shortDate(point.date),
        revenue: money(point.revenue, currency),
      }))}
      stale={stale}
    >
      {isEmpty ? (
        <ChartEmpty message="No payments in this range" />
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={series} margin={{ top: 4, right: 12, bottom: 0, left: -4 }}>
            <defs>
              {/* A wash, never a saturated block: the hue at ~10%, fading out
                  toward the baseline so the line stays the loudest thing. */}
              <linearGradient id="revenue-wash" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={SERIES[0]} stopOpacity={0.18} />
                <stop offset="100%" stopColor={SERIES[0]} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={28} {...axisProps} />
            <YAxis
              tickFormatter={(value: number) => moneyAxis(value, currency)}
              width={72}
              {...axisProps}
            />
            <Tooltip
              cursor={{ stroke: CHROME.axis, strokeWidth: 1 }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <ChartTooltip
                    title={shortDate(String(label))}
                    rows={[
                      {
                        label: 'Revenue',
                        color: SERIES[0],
                        value: money(Number(payload[0]?.value ?? 0), currency),
                      },
                    ]}
                  />
                ) : null
              }
            />
            <Area
              type="linear"
              dataKey="revenue"
              stroke={SERIES[0]}
              strokeWidth={2}
              fill="url(#revenue-wash)"
              activeDot={{ r: 4, strokeWidth: 2, stroke: CHROME.surface }}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}
