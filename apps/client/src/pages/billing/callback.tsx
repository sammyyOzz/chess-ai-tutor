import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { usePageTitle } from '@/hooks/use-page-title'
import { verifyPayment } from '@/api/billing'
import { useSubscription } from '@/context/subscription-context'
import { getMe } from '@/api/auth'
import { useAuth } from '@/context/auth-context'

type State = 'checking' | 'success' | 'failed'

/** Where Paystack sends the browser after checkout.
 *
 *  Paystack puts the reference in the query string. The webhook is what really
 *  grants the plan, but it can land after the player is already here, so this
 *  asks the server to verify the reference directly. Both paths go through the
 *  same idempotent code, so whichever gets there first wins. */
function BillingCallbackPage() {
  usePageTitle('Confirming your payment — The Chess Tutor')

  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { refresh } = useSubscription()
  const { _setUser } = useAuth()

  const [state, setState] = useState<State>('checking')
  const [message, setMessage] = useState('')
  // StrictMode mounts effects twice in development; verifying twice is
  // harmless on the server but would flash the wrong state here.
  const started = useRef(false)

  const reference = params.get('reference') ?? params.get('trxref')

  useEffect(() => {
    if (started.current) return
    started.current = true

    if (!reference) {
      setState('failed')
      setMessage('That link is missing its payment reference.')
      return
    }

    const confirm = async () => {
      try {
        const result = await verifyPayment(reference)

        if (result.status !== 'success') {
          setState('failed')
          setMessage('Paystack did not record that payment as complete.')
          return
        }

        await refresh()
        // The plan is on the user object too, and the game screen reads it.
        try {
          _setUser((await getMe()).user)
        } catch {
          // Not worth failing the page over — refresh() already has the plan.
        }
        setState('success')
      } catch (error) {
        setState('failed')
        setMessage(
          error instanceof Error ? error.message : 'We could not confirm that payment.',
        )
      }
    }

    confirm()
  }, [reference, refresh, _setUser])

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center">
        {state === 'checking' && (
          <>
            <Spinner className="mx-auto size-7 text-primary" />
            <h1 className="mt-6 text-xl font-semibold text-foreground">Confirming your payment</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              This takes a moment. Don't close the tab.
            </p>
          </>
        )}

        {state === 'success' && (
          <>
            <CheckCircle2 className="mx-auto size-10 text-emerald-400" strokeWidth={1.75} />
            <h1 className="mt-5 text-xl font-semibold text-foreground">You're on Pro</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Unlimited tutor messages and voice play, deeper analysis on every move, and as many
              saved games as you like.
            </p>
            <Button
              size="lg"
              onClick={() => navigate('/game')}
              className="mt-7 h-11 w-full rounded-xl bg-linear-to-r from-primary to-accent-violet text-sm font-semibold text-white hover:opacity-90"
            >
              Back to your games
            </Button>
          </>
        )}

        {state === 'failed' && (
          <>
            <XCircle className="mx-auto size-10 text-destructive" strokeWidth={1.75} />
            <h1 className="mt-5 text-xl font-semibold text-foreground">
              That payment didn't go through
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {message} You have not been charged for a payment that failed. If money did leave
              your account, it will show up here within a few minutes.
            </p>
            <div className="mt-7 flex gap-3">
              <Button
                asChild
                variant="outline"
                size="lg"
                className="h-11 flex-1 rounded-xl border-[#474b59] bg-transparent text-sm dark:bg-transparent"
              >
                <Link to="/game">Keep playing</Link>
              </Button>
              <Button
                asChild
                size="lg"
                className="h-11 flex-1 rounded-xl bg-linear-to-r from-primary to-accent-violet text-sm font-semibold text-white hover:opacity-90"
              >
                <Link to="/pricing">Try again</Link>
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default BillingCallbackPage
