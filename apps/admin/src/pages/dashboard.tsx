import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { PageHeader } from '@/layout/admin-layout'
import { StatTile, HeroFigure } from '@/components/stat-tile'
import { TrendChart } from '@/components/charts/trend-chart'
import { RevenueChart } from '@/components/charts/revenue-chart'
import { CategoryBars } from '@/components/charts/category-bars'
import { ShareBar, Meter } from '@/components/charts/share-bar'
import { getBreakdown, getOverview, getTimeseries } from '@/api/admin'
import { useApi } from '@/hooks/use-api'
import { compact, count, money, percent, titleCase } from '@/lib/format'
import type { TimeseriesPoint } from '@/types'

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
]

/**
 * Change against the equivalent window immediately before, taken from the
 * series already on screen — so the delta and the chart can never disagree.
 *
 * Returns nothing when the prior window is empty: a rise from zero is not a
 * percentage, and "+∞%" is worse than no delta at all.
 */
function splitDelta(series: TimeseriesPoint[], key: keyof TimeseriesPoint) {
  if (series.length < 4) return undefined

  const half = Math.floor(series.length / 2)
  const sum = (points: TimeseriesPoint[]) => points.reduce((total, point) => total + Number(point[key]), 0)

  const prior = sum(series.slice(0, half))
  const recent = sum(series.slice(half))
  if (prior === 0) return undefined

  return {
    change: Math.round(((recent - prior) / prior) * 100),
    period: `prior ${half} days`,
  }
}

export default function DashboardPage() {
  const [days, setDays] = useState(30)

  const overview = useApi(() => getOverview(), [])
  const timeseries = useApi(() => getTimeseries(days), [days])
  const breakdown = useApi(() => getBreakdown(), [])

  const stats = overview.data
  const series = timeseries.data?.series ?? []
  const currency = stats?.revenue.currency ?? 'USD'

  const error = overview.error ?? timeseries.error ?? breakdown.error

  if (error) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
          {error}
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Players, games and revenue across the whole deployment"
        actions={
          <button
            type="button"
            onClick={() => {
              overview.refetch()
              timeseries.refetch()
              breakdown.refetch()
            }}
            className="flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </button>
        }
      />

      {/* ---- Headline ---------------------------------------------------- */}
      <section className="mb-6 grid gap-3 lg:grid-cols-4">
        <HeroFigure
          label="Monthly recurring revenue"
          value={stats ? money(stats.revenue.mrr, currency, true) : '—'}
          caption={
            stats
              ? `${count(stats.revenue.monthly_subs)} monthly · ${count(stats.revenue.quarterly_subs)} quarterly, normalised to a month`
              : undefined
          }
        />

        <StatTile
          label="Total users"
          value={stats ? compact(stats.users.total) : '—'}
          delta={splitDelta(series, 'signups')}
          trend={series.map((point) => point.signups)}
          hint={stats ? `${count(stats.users.new_30d)} joined in the last 30 days` : undefined}
        />

        <StatTile
          label="Paying subscribers"
          value={stats ? compact(stats.users.paying) : '—'}
          hint={
            stats
              ? `${percent(stats.users.conversion_rate)} of accounts${stats.users.cancelling ? ` · ${count(stats.users.cancelling)} cancelling` : ''}`
              : undefined
          }
        />

        <StatTile
          label="Gross revenue"
          value={stats ? money(stats.revenue.gross_total, currency, true) : '—'}
          delta={splitDelta(series, 'revenue')}
          trend={series.map((point) => point.revenue)}
          hint={stats ? `${money(stats.revenue.gross_30d, currency, true)} in the last 30 days` : undefined}
        />
      </section>

      <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Games played"
          value={stats ? compact(stats.games.total) : '—'}
          delta={splitDelta(series, 'games')}
          trend={series.map((point) => point.games)}
          hint={stats ? `${count(stats.games.active)} still in play` : undefined}
        />
        <StatTile
          label="Active players (30d)"
          value={stats ? compact(stats.games.players_30d) : '—'}
          hint={stats ? `${count(stats.games.players_7d)} in the last 7 days` : undefined}
        />
        <StatTile
          label="Moves recorded"
          value={stats ? compact(stats.games.moves_total) : '—'}
          hint={stats ? `${stats.games.avg_moves} per game on average` : undefined}
        />
        <StatTile
          label="Tutor messages this month"
          value={
            stats?.usage.tutor_messages === null
              ? 'Unavailable'
              : stats
                ? compact(stats.usage.tutor_messages ?? 0)
                : '—'
          }
          hint={
            // A Redis outage is reported as exactly that. Rendering it as zero
            // would read as "nobody used the tutor", which is a different and
            // much more alarming claim.
            stats?.usage.tutor_messages === null
              ? 'Redis unreachable — counters could not be read'
              : stats
                ? `${compact(stats.usage.voice_turns ?? 0)} voice turns · ${stats.usage.period}`
                : undefined
          }
        />
      </section>

      {/* ---- Trends ------------------------------------------------------
          The range control scopes exactly the two charts under it; the
          breakdowns below are all-time and say so. */}
      <section className="mb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-foreground">Trends</h2>
          <div className="flex items-center gap-1 rounded-lg border border-border p-0.5">
            {RANGES.map((range) => (
              <button
                key={range.days}
                type="button"
                onClick={() => setDays(range.days)}
                aria-pressed={days === range.days}
                className={
                  days === range.days
                    ? 'rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary'
                    : 'rounded-md px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground'
                }
              >
                {range.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 xl:grid-cols-2">
          <TrendChart series={series} stale={timeseries.isStale} />
          <RevenueChart series={series} currency={timeseries.data?.currency ?? currency} stale={timeseries.isStale} />
        </div>
      </section>

      {/* ---- Breakdowns --------------------------------------------------- */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-foreground">
          Breakdowns <span className="font-normal text-muted-foreground">· all time</span>
        </h2>

        <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
          <CategoryBars
            title="Games by difficulty"
            subtitle="Which strength players actually choose"
            unit="Games"
            // An ordered ladder, so it gets the one-hue ordinal ramp and stays
            // in ladder order rather than being sorted by size.
            ordered
            data={(breakdown.data?.games_by_difficulty ?? []).map((row) => ({
              label: titleCase(row.difficulty),
              value: row.games,
            }))}
            stale={breakdown.isStale}
          />

          <ShareBar
            title="Games by status"
            subtitle="Where games end up"
            unit="Games"
            data={(breakdown.data?.games_by_status ?? []).map((row) => ({
              label: titleCase(row.status),
              value: row.games,
            }))}
            stale={breakdown.isStale}
          />

          <ShareBar
            title="How accounts sign in"
            subtitle="Password, Google, or both linked"
            unit="Users"
            data={(breakdown.data?.users_by_auth ?? []).map((row) => ({
              label: titleCase(row.method),
              value: row.users,
            }))}
            stale={breakdown.isStale}
          />

          <Meter
            label="Free to Pro conversion"
            value={stats?.users.paying ?? 0}
            total={stats?.users.total ?? 0}
            caption={
              stats
                ? `${count(stats.users.paying)} paying of ${count(stats.users.total)} accounts · ${count(stats.users.lapsed)} lapsed`
                : undefined
            }
          />

          <CategoryBars
            title="Revenue by plan"
            subtitle={`Successful payments, in ${breakdown.data?.currency ?? currency}`}
            unit="Payments"
            data={(breakdown.data?.revenue_by_interval ?? []).map((row) => ({
              label: titleCase(row.interval),
              value: row.payments,
            }))}
            stale={breakdown.isStale}
          />

          <div className="rounded-xl border border-border bg-card p-4">
            <h3 className="text-sm font-semibold text-foreground">Account health</h3>
            <dl className="mt-3 space-y-2 text-xs">
              {[
                ['Active accounts', stats ? count(stats.users.active) : '—'],
                ['Disabled accounts', stats ? count(stats.users.disabled) : '—'],
                ['Admins', stats ? count(stats.users.admins) : '—'],
                ['Cancelling (still in period)', stats ? count(stats.users.cancelling) : '—'],
                ['Lapsed subscriptions', stats ? count(stats.users.lapsed) : '—'],
                ['Failed payments', stats ? count(stats.revenue.payments_failed) : '—'],
                ['ARPU (all accounts)', stats ? money(Math.round(stats.revenue.arpu), currency) : '—'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="tabular font-medium text-foreground">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>
    </>
  )
}
