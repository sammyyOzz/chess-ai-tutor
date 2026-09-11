import { FormEvent, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/context/auth-context'
import { ForbiddenError } from '@/api/http'

/**
 * Password sign-in, and nothing else.
 *
 * There is deliberately no registration link and no Google button: an admin
 * account is created by seeding (see ADMIN_EMAIL in the API config) or promoted
 * from the Users page, never self-served. A player's own credentials will
 * authenticate fine and then be refused here, which is the message below.
 */
export default function LoginPage() {
  const { signIn } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (isSubmitting) return

    setIsSubmitting(true)
    setError(null)

    try {
      await signIn(email.trim(), password)
    } catch (cause) {
      setError(
        cause instanceof ForbiddenError
          ? 'That account is not an admin.'
          : cause instanceof Error
            ? cause.message
            : 'Could not sign in.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex size-11 items-center justify-center rounded-xl border border-border bg-card">
            <ShieldCheck className="size-5 text-primary" />
          </div>
          <h1 className="text-lg font-semibold text-foreground">Sign in to admin</h1>
          <p className="mt-1 text-sm text-muted-foreground">The Chess Tutor operations panel</p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-xl border border-border bg-card p-5">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                required
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </p>
            )}

            <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </div>
        </form>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Admin accounts are provisioned by an operator. There is no sign-up.
        </p>
      </div>
    </div>
  )
}
