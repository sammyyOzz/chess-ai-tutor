import { AlertTriangle, CheckCircle2, HelpCircle, RefreshCw, XCircle } from 'lucide-react'
import { PageHeader } from '@/layout/admin-layout'
import { Badge } from '@/components/ui/badge'
import { getSystem } from '@/api/admin'
import { useApi } from '@/hooks/use-api'
import { limit, money, titleCase } from '@/lib/format'
import { STATUS } from '@/lib/palette'

/* Status is a state, not a series, so it gets the reserved status colours —
   and always with an icon and a word, never colour alone. */
const SERVICE_STATE = {
  up: { icon: CheckCircle2, color: STATUS.good, label: 'Up' },
  down: { icon: XCircle, color: STATUS.critical, label: 'Down' },
  unknown: { icon: HelpCircle, color: STATUS.warning, label: 'Unknown' },
} as const

export default function SystemPage() {
  const { data, error, isLoading, isStale, refetch } = useApi(() => getSystem(), [])

  return (
    <>
      <PageHeader
        title="System"
        subtitle="What this deployment is wired to, and whether it answers"
        actions={
          <button
            type="button"
            onClick={refetch}
            className="flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <RefreshCw className="size-3.5" />
            Re-check
          </button>
        }
      />

      {error && (
        <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[...Array(4)].map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : (
        data && (
          <div className={isStale ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
            <section className="mb-5">
              <h2 className="mb-3 text-sm font-semibold text-foreground">Dependencies</h2>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {data.services.map((service) => {
                  const state = SERVICE_STATE[service.status] ?? SERVICE_STATE.unknown
                  const Icon = state.icon
                  return (
                    <div key={service.name} className="rounded-xl border border-border bg-card p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-medium text-foreground">{service.name}</h3>
                        <span
                          className="flex shrink-0 items-center gap-1 text-xs font-medium"
                          style={{ color: state.color }}
                        >
                          <Icon className="size-3.5" aria-hidden />
                          {state.label}
                        </span>
                      </div>
                      <p className="mt-2 text-xs break-words text-muted-foreground">{service.detail}</p>
                    </div>
                  )
                })}
              </div>
            </section>

            <section className="mb-5">
              <h2 className="mb-3 text-sm font-semibold text-foreground">Integrations</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                {data.integrations.map((integration) => (
                  <div key={integration.name} className="rounded-xl border border-border bg-card p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-medium text-foreground">{integration.name}</h3>
                      {integration.configured ? (
                        <Badge tone="good">
                          <CheckCircle2 className="size-3" aria-hidden />
                          Configured
                        </Badge>
                      ) : (
                        <Badge tone="warning">
                          <AlertTriangle className="size-3" aria-hidden />
                          Not set up
                        </Badge>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">{integration.detail}</p>
                  </div>
                ))}
              </div>
            </section>

            <div className="grid gap-3 lg:grid-cols-2">
              <section className="rounded-xl border border-border bg-card p-4">
                <h2 className="mb-3 text-sm font-semibold text-foreground">Plan limits</h2>
                <p className="mb-3 text-xs text-muted-foreground">
                  Read live from the API — these are the numbers actually enforced, not a copy.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th scope="col" className="py-2 text-left font-medium">Limit</th>
                        {data.plans.map((plan) => (
                          <th key={plan.plan} scope="col" className="num py-2 text-right font-medium">
                            {titleCase(plan.plan)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(
                        [
                          ['Tutor messages / month', 'tutor_messages_per_month'],
                          ['Voice turns / month', 'voice_turns_per_month'],
                          ['Saved games', 'saved_games'],
                        ] as const
                      ).map(([label, key]) => (
                        <tr key={key} className="border-b border-border last:border-0">
                          <td className="py-2 text-muted-foreground">{label}</td>
                          {data.plans.map((plan) => (
                            <td key={plan.plan} className="num py-2 text-right text-foreground">
                              {limit(plan[key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                      <tr>
                        <td className="py-2 text-muted-foreground">Analysis depth</td>
                        {data.plans.map((plan) => (
                          <td key={plan.plan} className="num py-2 text-right text-foreground">
                            {plan.analysis_depth}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="rounded-xl border border-border bg-card p-4">
                <h2 className="mb-3 text-sm font-semibold text-foreground">Pricing &amp; settings</h2>
                <dl className="space-y-2 text-xs">
                  <Row label="Currency" value={data.pricing.currency} />
                  <Row label="Pro monthly" value={money(data.pricing.monthly, data.pricing.currency)} />
                  <Row label="Pro quarterly" value={money(data.pricing.quarterly, data.pricing.currency)} />
                  <Row
                    label="Session length"
                    value={`${Math.round(data.settings.jwt_expire_minutes / 60 / 24)} days`}
                  />
                  <Row label="Billing callback" value={data.settings.billing_callback_url} />
                  <Row label="CORS origins" value={data.settings.cors_origins.join(', ') || '—'} />
                </dl>
              </section>

              <section className="rounded-xl border border-border bg-card p-4 lg:col-span-2">
                <h2 className="mb-3 text-sm font-semibold text-foreground">Engine difficulty ladder</h2>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th scope="col" className="py-2 text-left font-medium">Level</th>
                        <th scope="col" className="num py-2 text-right font-medium">Stockfish skill</th>
                        <th scope="col" className="num py-2 text-right font-medium">Search depth</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(data.settings.difficulties).map(([level, settings]) => (
                        <tr key={level} className="border-b border-border last:border-0">
                          <td className="py-2 text-foreground">{titleCase(level)}</td>
                          <td className="num py-2 text-right text-muted-foreground">{settings.skill_level}</td>
                          <td className="num py-2 text-right text-muted-foreground">{settings.depth}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>
        )
      )}
    </>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right break-all font-medium text-foreground">{value}</dd>
    </div>
  )
}
