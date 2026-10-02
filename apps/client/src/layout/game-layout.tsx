import { Link } from 'react-router-dom'
import { MessageSquare, Mic, Sparkles, User } from 'lucide-react'
import { useAuth } from '@/context/auth-context'
import { useSubscription } from '@/context/subscription-context'
import useLogout from '@/hooks/use-logout'
import Logo from '@/pages/landing/logo'
import { isLow } from '@/lib/allowance'
import type { Usage } from '@/types'
import { Button } from '@/components/ui/button'
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarTrigger,
} from '@/components/ui/menubar'

/** What is left of the month's allowances, for a free account.
 *
 *  The same two numbers the chat sidebar shows, but that strip only exists
 *  while the chat is open — below lg it is a drawer — so a player can otherwise
 *  spend a whole month without once seeing the count. Hidden on the narrowest
 *  screens, where the header has no room for it. */
function AllowancePill({ usage }: { usage: Usage }) {
  const { tutor_messages: tutor, voice_turns: voice } = usage

  return (
    <Link
      to="/pricing"
      title={`${tutor.remaining} tutor messages and ${voice.remaining} voice turns left this month`}
      className="hidden items-center gap-2.5 rounded-full border border-border bg-secondary/60 px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 sm:flex"
    >
      <span
        className={`flex items-center gap-1.5 ${isLow(tutor) ? 'font-semibold text-primary' : ''}`}
      >
        <MessageSquare className="size-3.5" />
        {tutor.remaining}
      </span>
      <span aria-hidden className="h-3 w-px bg-border" />
      <span
        className={`flex items-center gap-1.5 ${isLow(voice) ? 'font-semibold text-primary' : ''}`}
      >
        <Mic className="size-3.5" />
        {voice.remaining}
      </span>
    </Link>
  )
}

/** Chrome for the signed-in pages. ProtectedRoute guarantees a user by the time
 *  this renders, so there is no auth gate here.
 *
 *  Deliberately the same shell as the landing navbar — same height, same
 *  padding, same logo — so signing in does not look like a different product.
 *  The 4rem height is assumed by the game page and the mobile chat drawer. */
function GameLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const { subscription } = useSubscription()
  const { handleLogout } = useLogout()

  const isPro = subscription?.plan === 'pro'
  // null remaining means unlimited, so pro and admin accounts get no pill.
  const usage = subscription?.usage
  const showAllowance = usage != null && usage.tutor_messages.remaining !== null

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-md">
        <nav className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-6 lg:px-10">
          <Link to="/">
            <Logo />
          </Link>

          <div className="flex items-center gap-3">
            {showAllowance && <AllowancePill usage={usage} />}

            {/* Free accounts get a way to Pro from every signed-in page; paid
                ones get the badge instead of an upsell they have already taken. */}
            {isPro ? (
              <span className="flex items-center gap-1.5 rounded-full border border-primary/40 px-3 py-1 text-xs font-semibold tracking-wide text-primary uppercase">
                <Sparkles className="size-3" />
                Pro
              </span>
            ) : (
              <Button
                asChild
                size="lg"
                className="bg-linear-to-r from-[#4066f9] to-[#625bfa] px-5 text-white hover:opacity-90"
              >
                <Link to="/pricing">
                  <Sparkles className="size-4" />
                  Upgrade
                </Link>
              </Button>
            )}

            <Menubar className="border-none bg-transparent p-0">
              <MenubarMenu>
                <MenubarTrigger className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground">
                  <User className="size-5" />
                  <span className="ml-2 hidden text-sm font-medium sm:inline">
                    {user?.username}
                  </span>
                </MenubarTrigger>
                <MenubarContent align="end">
                  <MenubarItem asChild>
                    <Link to="/pricing">Plan &amp; billing</Link>
                  </MenubarItem>
                  <MenubarItem onClick={handleLogout}>Logout</MenubarItem>
                </MenubarContent>
              </MenubarMenu>
            </Menubar>
          </div>
        </nav>
      </header>
      {children}
    </div>
  )
}

export default GameLayout
