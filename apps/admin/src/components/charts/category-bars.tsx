import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ChartCard, ChartEmpty } from './chart-card'
import { ChartTooltip, axisProps, gridProps } from './tooltip'
import { CHROME, SERIES, ordinalStep } from '@/lib/palette'
import { compact, count } from '@/lib/format'

export interface CategoryDatum {
  label: string
  value: number
}

/**
 * Horizontal bars for a set of named categories.
 *
 * `ordered` says whether the categories sit on a scale (the difficulty ladder)
 * or are merely different (statuses, plans). Ordered gets the one-hue ordinal
 * ramp; unordered gets a single colour for every bar — colouring nominal bars
 * darker-where-bigger would double-encode the length as hue and burn the only
 * free channel on information the bar already shows.
 */
export function CategoryBars({
  title,
  subtitle,
  data,
  unit,
  ordered = false,
  stale,
}: {
  title: string
  subtitle?: string
  data: CategoryDatum[]
  unit: string
  ordered?: boolean
  stale?: boolean
}) {
  const isEmpty = data.every((datum) => !datum.value)
  const colorAt = (index: number) => (ordered ? ordinalStep(index, data.length) : SERIES[0])

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      columns={[
        { key: 'label', label: 'Category' },
        { key: 'value', label: unit, numeric: true },
      ]}
      rows={data.map((datum) => ({ label: datum.label, value: count(datum.value) }))}
      stale={stale}
    >
      {isEmpty ? (
        <ChartEmpty message={`No ${unit.toLowerCase()} yet`} />
      ) : (
        <ResponsiveContainer width="100%" height={Math.max(180, data.length * 34 + 32)}>
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 4 }}>
            <CartesianGrid {...gridProps} vertical horizontal={false} />
            <XAxis type="number" allowDecimals={false} tickFormatter={compact} {...axisProps} />
            <YAxis
              type="category"
              dataKey="label"
              width={96}
              axisLine={false}
              tickLine={false}
              tick={{ fill: CHROME.muted, fontSize: 11 }}
            />
            <Tooltip
              // On bars the mark is the hit target, so the cursor is a soft
              // wash over the hovered band rather than a crosshair.
              cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <ChartTooltip
                    title={String(payload[0]?.payload?.label ?? '')}
                    rows={[
                      {
                        label: unit,
                        color: colorAt(data.findIndex((d) => d.label === payload[0]?.payload?.label)),
                        value: count(Number(payload[0]?.value ?? 0)),
                      },
                    ]}
                  />
                ) : null
              }
            />
            {/* Capped rather than filling the band, so the leftover is air.
                Rounded at the data end, square at the baseline. */}
            <Bar dataKey="value" maxBarSize={24} radius={[0, 4, 4, 0]} isAnimationActive={false}>
              {data.map((datum, index) => (
                <Cell key={datum.label} fill={colorAt(index)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}
