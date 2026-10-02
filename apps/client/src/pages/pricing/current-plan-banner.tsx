import { useState } from 'react'
import { ShieldCheck, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { cancelSubscription } from '@/api/billing'
import { useSubscription } from '@/context/subscription-context'

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/** Shown to an account that already has Pro — by paying for it, or by being an
 *  admin. An admin has no subscription to manage, so it says so instead of
 *  offering a cancel button that would fail. */
function CurrentPlanBanner() {
  const { subscription, refresh } = useSubscription()
  const [confirming, setConfirming] = useState(false)
  const [isCancelling, setIsCancelling] = useState(false)

  if (!subscription || subscription.plan !== 'pro') return null

  const handleCancel = async () => {
    setIsCancelling(true)
    try {
      await cancelSubscription()
      await refresh()
      toast.success('Your subscription will not renew.')
      setConfirming(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not cancel your subscription.')
    } finally {
      setIsCancelling(false)
    }
  }

  return (
    <>
      <div className="mx-auto mt-10 flex max-w-3xl flex-col items-center gap-5 rounded-2xl border border-primary/25 bg-linear-to-r from-[#171c3f] to-[#11162f] px-7 py-6 sm:flex-row sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/20">
            {subscription.is_admin ? (
              <ShieldCheck className="size-5 text-accent-violet" />
            ) : (
              <Sparkles className="size-5 text-accent-violet" />
            )}
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">
              {subscription.is_admin ? 'Admin account — everything unlocked' : "You're on Pro"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {subscription.is_admin
                ? 'Every feature is on, with no limits and no subscription.'
                : subscription.cancelled
                  ? `Cancelled. Pro stays on until ${
                      subscription.expires_at ? formatDate(subscription.expires_at) : 'the end of the period'
                    }.`
                  : `${subscription.interval === 'quarterly' ? 'Quarterly' : 'Monthly'}, renewing ${
                      subscription.expires_at ? `on ${formatDate(subscription.expires_at)}` : 'automatically'
                    }.`}
            </p>
          </div>
        </div>

        {subscription.can_cancel && (
          <Button
            variant="outline"
            size="lg"
            onClick={() => setConfirming(true)}
            className="h-10 shrink-0 rounded-xl border-[#474b59] bg-transparent text-sm dark:bg-transparent"
          >
            Cancel subscription
          </Button>
        )}
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel your subscription?</AlertDialogTitle>
            <AlertDialogDescription>
              Pro stays on until{' '}
              {subscription.expires_at
                ? formatDate(subscription.expires_at)
                : 'the end of the period you have paid for'}
              , and nothing renews after that. Your games and history are untouched.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCancelling}>Keep Pro</AlertDialogCancel>
            <AlertDialogAction onClick={handleCancel} disabled={isCancelling}>
              {isCancelling ? 'Cancelling…' : 'Cancel subscription'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export default CurrentPlanBanner
