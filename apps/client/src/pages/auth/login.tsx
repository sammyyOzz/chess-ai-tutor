import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import AuthLayout from "@/layout/auth-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Field,
  FieldLabel,
  FieldError,
  FieldContent,
} from "@/components/ui/field"
import { loginSchema, type LoginSchema } from "@/validations/auth"
import { loginUser } from "@/api/auth"
import { useAuth } from "@/context/auth-context"
import { GoogleSignIn } from "@/components/google-sign-in"
import { usePageTitle } from "@/hooks/use-page-title"

function LoginPage() {
  usePageTitle("Sign in — The Chess Tutor")

  const navigate = useNavigate()
  const location = useLocation()

  // Set by ProtectedRoute when it bounced an unauthenticated visitor.
  const redirectTo = (location.state as { from?: string } | null)?.from ?? "/game"

  const { _setUser } = useAuth()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginSchema>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  })

  const onSubmit = async (data: LoginSchema) => {
    try {
      const authResponse = await loginUser(data)
      toast.success("Logged in successfully")
      _setUser(authResponse.user)
      navigate(redirectTo, { replace: true })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Login failed. Please try again."
      )
    }
  }

  return (
    <AuthLayout>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold text-white">Welcome back</h1>
          <p className="text-sm text-gray-300">
            Enter your credentials to access your account
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <Field>
            <FieldLabel className="text-gray-200">Email</FieldLabel>
            <FieldContent>
              <Input
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                className="text-white"
                {...register("email")}
              />
              <FieldError errors={errors.email ? [errors.email] : []} />
            </FieldContent>
          </Field>

          <Field>
            <div className="flex items-center justify-between">
              <FieldLabel className="text-gray-200">Password</FieldLabel>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <FieldContent>
              <Input
                type="password"
                placeholder="••••••••"
                autoComplete="current-password"
                className="text-white"
                {...register("password")}
              />
              <FieldError errors={errors.password ? [errors.password] : []} />
            </FieldContent>
          </Field>

          <Button type="submit" disabled={isSubmitting} className="mt-2 w-full">
            {isSubmitting ? "Signing in..." : "Sign in"}
          </Button>
        </form>

        <GoogleSignIn redirectTo={redirectTo} />

        <p className="text-center text-sm text-gray-300">
          Don't have an account?{" "}
          <Link
            to="/register"
            className="font-medium text-white underline underline-offset-4 hover:text-gray-200"
          >
            Sign up
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}

export default LoginPage
