import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import AuthLayout from '@/layout/auth-layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldContent, FieldError, FieldLabel } from '@/components/ui/field'
import { requestPasswordReset } from '@/api/auth'
import { forgotPasswordSchema, type ForgotPasswordSchema } from '@/validations/auth'
import { usePageTitle } from '@/hooks/use-page-title'

export default function ForgotPasswordPage() {
  usePageTitle('Forgot password — The Chess Tutor')
  const [submitted, setSubmitted] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordSchema>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  const onSubmit = async ({ email }: ForgotPasswordSchema) => {
    try {
      await requestPasswordReset(email)
      setSubmitted(true)
    } catch (cause) {
      setError('email', {
        message: cause instanceof Error ? cause.message : 'Could not submit the request. Please try again.',
      })
    }
  }

  return (
    <AuthLayout>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold text-white">Reset your password</h1>
          <p className="text-sm text-gray-300">
            Enter the email address associated with your account.
          </p>
        </div>

        {submitted ? (
          <div role="status" className="rounded-lg border border-border bg-card p-4 text-sm leading-6 text-gray-200">
            If an account exists, we&apos;ve sent a password reset link.
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <Field>
              <FieldLabel className="text-gray-200">Email</FieldLabel>
              <FieldContent>
                <Input
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="text-white"
                  {...register('email')}
                />
                <FieldError errors={errors.email ? [errors.email] : []} />
              </FieldContent>
            </Field>
            <Button type="submit" disabled={isSubmitting} className="mt-2 w-full">
              {isSubmitting ? 'Sending…' : 'Send reset link'}
            </Button>
          </form>
        )}

        <p className="text-center text-sm text-gray-300">
          <Link to="/login" className="font-medium text-white underline underline-offset-4 hover:text-gray-200">
            Back to sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}