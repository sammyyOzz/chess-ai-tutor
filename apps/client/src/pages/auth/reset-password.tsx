import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import AuthLayout from '@/layout/auth-layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldContent, FieldError, FieldLabel } from '@/components/ui/field'
import { resetPassword as submitPasswordReset } from '@/api/auth'
import { resetPasswordSchema, type ResetPasswordSchema } from '@/validations/auth'
import { usePageTitle } from '@/hooks/use-page-title'

export default function ResetPasswordPage() {
  usePageTitle('Choose a new password — The Chess Tutor')
  const [searchParams] = useSearchParams()
  const [requestError, setRequestError] = useState<string | null>(null)
  const navigate = useNavigate()
  const token = searchParams.get('token') ?? ''
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordSchema>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  })

  const onSubmit = async ({ password }: ResetPasswordSchema) => {
    setRequestError(null)
    try {
      await submitPasswordReset({ token, new_password: password })
      toast.success('Password reset. You can now sign in.')
      navigate('/login', { replace: true })
    } catch (cause) {
      setRequestError(
        cause instanceof Error
          ? cause.message
          : 'This reset link is invalid or has expired. Request a new one.'
      )
    }
  }

  const linkInvalid = !token || !!requestError?.toLowerCase().includes('invalid or has expired')

  return (
    <AuthLayout>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold text-white">Choose a new password</h1>
          <p className="text-sm text-gray-300">Use at least 8 characters.</p>
        </div>

        {!token ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm leading-6 text-destructive">
            This reset link is invalid or has expired. Request a new one.
          </p>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <Field>
              <FieldLabel className="text-gray-200">New password</FieldLabel>
              <FieldContent>
                <Input type="password" autoComplete="new-password" className="text-white" {...register('password')} />
                <FieldError errors={errors.password ? [errors.password] : []} />
              </FieldContent>
            </Field>
            <Field>
              <FieldLabel className="text-gray-200">Confirm new password</FieldLabel>
              <FieldContent>
                <Input type="password" autoComplete="new-password" className="text-white" {...register('confirmPassword')} />
                <FieldError errors={errors.confirmPassword ? [errors.confirmPassword] : []} />
              </FieldContent>
            </Field>
            {requestError && (
              <p role="alert" className={`text-sm ${linkInvalid ? 'text-destructive' : 'text-gray-300'}`}>
                {requestError}
              </p>
            )}
            {linkInvalid && requestError && (
              <Link to="/forgot-password" className="text-sm font-medium text-white underline underline-offset-4">
                Request a new reset link
              </Link>
            )}
            <Button type="submit" disabled={isSubmitting} className="mt-2 w-full">
              {isSubmitting ? 'Updating…' : 'Reset password'}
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