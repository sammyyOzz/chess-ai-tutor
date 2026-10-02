import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { usePageSeo, usePageTitle } from '@/hooks/use-page-title'
import { useAuth } from '@/context/auth-context'
import { useSubscription } from '@/context/subscription-context'
import { fetchPlans, formatPrice, startCheckout } from '@/api/billing'
import type { BillingInterval, BillingPlans } from '@/types'
import Navbar from '@/pages/landing/navbar'
import Footer from '@/pages/landing/footer'
import { Spinner } from '@/components/ui/spinner'
import PlanCard from './plan-card'
import ComparisonTable from './comparison-table'
import CurrentPlanBanner from './current-plan-banner'
import Faq from './faq'

/** How much the quarterly plan saves against three months of monthly, or null
 *  when it saves nothing — never advertise a discount that is not there. */
function savingsBadge(monthly: number, quarterly: number, currency: string): string | null {
  const saved = monthly * 3 - quarterly
  return saved > 0 ? `Save ${formatPrice(saved, currency)}` : null
}

function PricingPage() {
  usePageTitle('Pricing — The Chess Tutor')
  usePageSeo(
    '/pricing',
    'Free gets you full games against Stockfish and a monthly tutor-message allowance. Pro lifts the limits. Compare The Chess Tutor plans.',
  )

  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const { subscription, refresh } = useSubscription()

  const [catalogue, setCatalogue] = useState<BillingPlans | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [checkingOut, setCheckingOut] = useState<BillingInterval | null>(null)

  useEffect(() => {
    fetchPlans()
      .then(setCatalogue)
      .catch(() => toast.error('Could not load the plans. Please refresh.'))
      .finally(() => setIsLoading(false))
  }, [])

  // A player who paid in another tab, or whose webhook has just landed, should
  // see the change on their way back to this page.
  useEffect(() => {
    if (isAuthenticated) refresh()
  }, [isAuthenticated, refresh])

  const handleUpgrade = async (interval: BillingInterval) => {
    if (!isAuthenticated) {
      navigate('/register', { state: { from: '/pricing' } })
      return
    }

    setCheckingOut(interval)
    try {
      const { authorization_url } = await startCheckout(interval)
      // Paystack hosts the card form; we never see the card details.
      window.location.href = authorization_url
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not start checkout.')
      setCheckingOut(null)
    }
  }

  const free = catalogue?.plans.find((p) => p.id === 'free')
  const monthly = catalogue?.plans.find((p) => p.id === 'pro-monthly')
  const quarterly = catalogue?.plans.find((p) => p.id === 'pro-quarterly')

  const isPro = subscription?.plan === 'pro'
  const billingOff = catalogue ? !catalogue.billing_enabled : false

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="mx-auto max-w-[1600px] px-6 pt-14 pb-16 lg:px-10">
        <div className="text-center">
          <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">Pricing</p>
          <h1 className="mx-auto mt-4 max-w-3xl text-4xl leading-[1.1] font-bold tracking-tight text-foreground sm:text-5xl">
            Play for free.{' '}
            <span className="bg-linear-to-r from-[#b3aefe] to-[#7d84fe] bg-clip-text text-transparent">
              Upgrade
            </span>{' '}
            when you want the tutor talking.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-muted-foreground">
            The whole game is free, at every strength, for as long as you like. Pro is for the
            players who want the tutor answering without a monthly ceiling.
          </p>
        </div>

        <CurrentPlanBanner />

        {isLoading ? (
          <div className="flex justify-center py-24">
            <Spinner className="size-6" />
          </div>
        ) : (
          <>
            {billingOff && (
              <p className="mx-auto mt-10 max-w-2xl rounded-xl border border-dashed border-border bg-card px-5 py-3 text-center text-sm text-muted-foreground">
                Checkout is not switched on yet — these are the plans as they will be priced.
              </p>
            )}

            <div className="mx-auto mt-12 grid max-w-6xl gap-6 lg:grid-cols-3">
              {free && (
                <PlanCard
                  plan={free}
                  action="Start playing"
                  onAction={() => navigate(isAuthenticated ? '/game' : '/register')}
                  current={!!subscription && subscription.plan === 'free'}
                />
              )}
              {monthly && (
                <PlanCard
                  plan={monthly}
                  featured
                  action="Upgrade to Pro"
                  onAction={() => handleUpgrade('monthly')}
                  busy={checkingOut === 'monthly'}
                  disabled={billingOff || isPro || checkingOut !== null}
                  current={isPro && subscription?.interval === 'monthly'}
                />
              )}
              {quarterly && monthly && (
                <PlanCard
                  plan={quarterly}
                  badge={savingsBadge(monthly.amount, quarterly.amount, quarterly.currency) ?? undefined}
                  action="Upgrade to Pro"
                  onAction={() => handleUpgrade('quarterly')}
                  busy={checkingOut === 'quarterly'}
                  disabled={billingOff || isPro || checkingOut !== null}
                  current={isPro && subscription?.interval === 'quarterly'}
                />
              )}
            </div>

            <p className="mt-8 text-center text-xs text-muted-foreground">
              Payments are handled by Paystack. Card details never reach this app.
            </p>
          </>
        )}

        <ComparisonTable usage={subscription?.usage} />
        <Faq />
      </main>

      <Footer />
    </div>
  )
}

export default PricingPage
