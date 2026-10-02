import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Ban, CheckCircle2, Crown, ShieldMinus, ShieldPlus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/layout/admin-layout'
import { Button } from '@/components/ui/button'
import { Badge, PlanBadge, StatusBadge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Meter } from '@/components/charts/share-bar'
import { deleteUser, getUser, updateUser, type UserUpdate } from '@/api/admin'
import { useApi } from '@/hooks/use-api'
import { useAuth } from '@/context/auth-context'
import { count, date, dateTime, limit, money, outcomeLabel, plural, relative, titleCase } from '@/lib/format'

type PendingAction = 'disable' | 'enable' | 'promote' | 'demote' | 'grant' | 'revoke' | 'delete' | null

export default function UserDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { admin } = useAuth()

  const [pending, setPending] = useState<PendingAction>(null)
  const { data, error, isLoading, refetch } = useApi(() => getUser(id), [id])

  const user = data?.user
  // Every self-destructive action is refused by the API too; hiding the buttons
  // just means the operator never gets that far.
  const isSelf = !!user && user.id === admin?.id

  const apply = async (body: UserUpdate, message: string) => {
    try {
      await updateUser(id, body)
      toast.success(message)
      refetch()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not update the account')
    }
  }

  const remove = async () => {
    try {
      await deleteUser(id)
      toast.success('Account deleted')
      navigate('/users')
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not delete the account')
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="h-8 w-48 animate-pulse rounded bg-muted" />
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      </div>
    )
  }

  if (error || !user || !data) {
    return (
      <>
        <BackLink />
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
          {error ?? 'User not found'}
        </div>
      </>
    )
  }

  const lapsed = user.plan === 'pro' && user.effective_plan === 'free'
  /* Take the currency from what this account was actually charged in, rather
     than assuming the deployment's configured one — an account that paid
     before a currency switch would otherwise have its old payments relabelled. */
  const currency = data.payments[0]?.currency ?? 'USD'

  return (
    <>
      <BackLink />

      <PageHeader
        title={user.username}
        subtitle={user.email}
        actions={
          <>
            <PlanBadge plan={user.effective_plan} lapsed={lapsed} />
            {user.role === 'admin' && <Badge tone="accent">Admin</Badge>}
            {user.is_active ? <Badge tone="good">Active</Badge> : <Badge tone="critical">Disabled</Badge>}
          </>
        }
      />

      {/* ---- Actions ------------------------------------------------------ */}
      <section className="mb-5 rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">Actions</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          A granted Pro period lives only in this database — it does not create a Paystack
          subscription and it does not renew.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {user.effective_plan === 'pro' ? (
            <Button variant="outline" size="sm" onClick={() => setPending('revoke')}>
              <Crown className="size-3.5" />
              Revoke Pro
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setPending('grant')}>
              <Crown className="size-3.5" />
              Grant Pro (30 days)
            </Button>
          )}

          {user.role === 'admin' ? (
            <Button variant="outline" size="sm" disabled={isSelf} onClick={() => setPending('demote')}>
              <ShieldMinus className="size-3.5" />
              Demote to player
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setPending('promote')}>
              <ShieldPlus className="size-3.5" />
              Make admin
            </Button>
          )}

          {user.is_active ? (
            <Button variant="outline" size="sm" disabled={isSelf} onClick={() => setPending('disable')}>
              <Ban className="size-3.5" />
              Disable account
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setPending('enable')}>
              <CheckCircle2 className="size-3.5" />
              Enable account
            </Button>
          )}

          <Button variant="destructive" size="sm" disabled={isSelf} onClick={() => setPending('delete')}>
            <Trash2 className="size-3.5" />
            Delete account
          </Button>
        </div>

        {isSelf && (
          <p className="mt-2 text-xs text-muted-foreground">
            This is your own account — disabling, demoting and deleting it are blocked so the panel
            cannot be locked.
          </p>
        )}
      </section>

      <div className="grid gap-3 lg:grid-cols-3">
        {/* ---- Account ---------------------------------------------------- */}
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">Account</h2>
          <dl className="space-y-2 text-xs">
            <Row label="User id" value={<span className="font-mono text-[11px]">{user.id}</span>} />
            <Row label="Role" value={titleCase(user.role)} />
            <Row label="Sign-in" value={user.auth_methods.join(' + ') || '—'} />
            <Row label="Joined" value={date(user.created_at)} />
            <Row label="Last active" value={relative(user.last_active_at)} />
            <Row label="Games" value={count(user.games)} />
            <Row label="Lifetime spend" value={user.total_spend ? money(user.total_spend, currency) : '—'} />
          </dl>
        </section>

        {/* ---- Subscription ----------------------------------------------- */}
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">Subscription</h2>
          <dl className="space-y-2 text-xs">
            <Row label="Plan column" value={titleCase(user.plan)} />
            <Row label="In force now" value={titleCase(user.effective_plan)} />
            <Row label="Interval" value={user.plan_interval ? titleCase(user.plan_interval) : '—'} />
            <Row label="Expires" value={dateTime(user.plan_expires_at)} />
            <Row label="Cancelled" value={dateTime(user.plan_cancelled_at)} />
            <Row label="Paystack subscription" value={user.has_subscription ? 'Linked' : 'None'} />
          </dl>
          {lapsed && (
            <p className="mt-3 rounded-lg border border-[#fab219]/30 bg-[#fab219]/5 px-2.5 py-2 text-xs text-[#fab219]">
              The plan column still says Pro, but the paid period has run out — this account is on
              free limits right now.
            </p>
          )}
        </section>

        {/* ---- Usage ------------------------------------------------------ */}
        <section className="space-y-3">
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-sm font-semibold text-foreground">
              Allowance <span className="font-normal text-muted-foreground">· {data.usage.period}</span>
            </h2>
            <dl className="mt-3 space-y-2 text-xs">
              <Row
                label="Tutor messages"
                value={`${count(data.usage.tutor_messages.used)} / ${limit(data.usage.tutor_messages.limit)}`}
              />
              <Row
                label="Voice turns"
                value={`${count(data.usage.voice_turns.used)} / ${limit(data.usage.voice_turns.limit)}`}
              />
              <Row label="Saved games" value={`${count(user.games)} / ${limit(data.usage.saved_games.limit)}`} />
              <Row label="Analysis depth" value={String(data.usage.analysis_depth)} />
            </dl>
          </div>

          {data.usage.tutor_messages.limit !== null && (
            <Meter
              label="Tutor allowance used"
              value={data.usage.tutor_messages.used}
              total={data.usage.tutor_messages.limit}
              caption={`${count(data.usage.tutor_messages.remaining ?? 0)} messages left this month`}
            />
          )}
        </section>
      </div>

      {/* ---- Recent games ------------------------------------------------- */}
      <section className="mt-5">
        <h2 className="mb-3 text-sm font-semibold text-foreground">Recent games</h2>
        {data.recent_games.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            This account has not played a game yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5 text-left font-medium">Game</th>
                  <th scope="col" className="px-4 py-2.5 text-left font-medium">Status</th>
                  <th scope="col" className="px-4 py-2.5 text-left font-medium">Difficulty</th>
                  <th scope="col" className="num px-4 py-2.5 text-right font-medium">Moves</th>
                  <th scope="col" className="px-4 py-2.5 text-left font-medium">Result</th>
                  <th scope="col" className="px-4 py-2.5 text-left font-medium">Updated</th>
                </tr>
              </thead>
              <tbody>
                {data.recent_games.map((game) => (
                  <tr key={game.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5">
                      <Link to={`/games/${game.id}`} className="font-mono text-xs text-primary hover:underline">
                        {game.id.slice(0, 8)}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5"><StatusBadge status={game.status} /></td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{titleCase(game.difficulty)}</td>
                    <td className="num px-4 py-2.5 text-right">{count(game.moves)}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{outcomeLabel(game.outcome)}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{relative(game.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ---- Payments ----------------------------------------------------- */}
      <section className="mt-5">
        <h2 className="mb-3 text-sm font-semibold text-foreground">Payments</h2>
        {data.payments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No payments recorded for this account.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5 text-left font-medium">Reference</th>
                  <th scope="col" className="num px-4 py-2.5 text-right font-medium">Amount</th>
                  <th scope="col" className="px-4 py-2.5 text-left font-medium">Interval</th>
                  <th scope="col" className="px-4 py-2.5 text-left font-medium">Status</th>
                  <th scope="col" className="px-4 py-2.5 text-left font-medium">Date</th>
                </tr>
              </thead>
              <tbody>
                {data.payments.map((payment) => (
                  <tr key={payment.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5 font-mono text-xs">{payment.reference}</td>
                    <td className="num px-4 py-2.5 text-right">{money(payment.amount, payment.currency)}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {payment.interval ? titleCase(payment.interval) : '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={payment.status === 'success' ? 'good' : 'critical'}>
                        {titleCase(payment.status)}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{dateTime(payment.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={pending === 'delete'}
        onOpenChange={(open) => !open && setPending(null)}
        title={`Delete ${user.username}?`}
        description={`This permanently removes the account, its ${plural(user.games, 'game')} and its payment records. It cannot be undone — disable the account instead if you need to keep the audit trail.`}
        confirmLabel="Delete account"
        destructive
        onConfirm={remove}
      />

      <ConfirmDialog
        open={pending === 'disable'}
        onOpenChange={(open) => !open && setPending(null)}
        title={`Disable ${user.username}?`}
        description="They will be signed out on their next request and cannot sign back in until the account is enabled again. Their games and payments are kept."
        confirmLabel="Disable account"
        destructive
        onConfirm={() => apply({ is_active: false }, 'Account disabled')}
      />

      <ConfirmDialog
        open={pending === 'enable'}
        onOpenChange={(open) => !open && setPending(null)}
        title={`Enable ${user.username}?`}
        description="The account can sign in again immediately."
        confirmLabel="Enable account"
        onConfirm={() => apply({ is_active: true }, 'Account enabled')}
      />

      <ConfirmDialog
        open={pending === 'promote'}
        onOpenChange={(open) => !open && setPending(null)}
        title={`Make ${user.username} an admin?`}
        description="They get full access to this panel, including the ability to delete accounts and change plans. Admins also bypass every plan limit."
        confirmLabel="Make admin"
        onConfirm={() => apply({ role: 'admin' }, 'Account promoted to admin')}
      />

      <ConfirmDialog
        open={pending === 'demote'}
        onOpenChange={(open) => !open && setPending(null)}
        title={`Demote ${user.username}?`}
        description="They lose access to this panel and go back to normal plan limits."
        confirmLabel="Demote to player"
        destructive
        onConfirm={() => apply({ role: 'user' }, 'Account demoted')}
      />

      <ConfirmDialog
        open={pending === 'grant'}
        onOpenChange={(open) => !open && setPending(null)}
        title={`Grant Pro to ${user.username}?`}
        description="Pro entitlements for 30 days from now. This is local to this database: nothing is created at Paystack and it will not renew."
        confirmLabel="Grant 30 days"
        onConfirm={() => apply({ plan: 'pro', plan_days: 30 }, 'Pro granted for 30 days')}
      />

      <ConfirmDialog
        open={pending === 'revoke'}
        onOpenChange={(open) => !open && setPending(null)}
        title={`Revoke Pro from ${user.username}?`}
        description="They drop to free limits immediately. If they have a live Paystack subscription, cancel it there too — otherwise the next webhook will restore the plan."
        confirmLabel="Revoke Pro"
        destructive
        onConfirm={() => apply({ plan: 'free' }, 'Pro revoked')}
      />
    </>
  )
}

function BackLink() {
  return (
    <Link
      to="/users"
      className="mb-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-3.5" />
      All users
    </Link>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium text-foreground">{value}</dd>
    </div>
  )
}
