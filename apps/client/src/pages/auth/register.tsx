import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Link, useNavigate } from "react-router-dom"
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
import { registerSchema, type RegisterSchema } from "@/validations/auth"
import { registerUser } from "@/api/auth"
import { useAuth } from "@/context/auth-context"
import { GoogleSignIn } from "@/components/google-sign-in"
import { usePageTitle } from "@/hooks/use-page-title"

function RegisterPage() {
  usePageTitle("Create an account — The Chess Tutor")

  const navigate = useNavigate()

  const { _setUser } = useAuth()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterSchema>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      username: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  })

  const onSubmit = async (data: RegisterSchema) => {
    try {
      const { confirmPassword: _, ...credentials } = data
      const response = await registerUser(credentials)
      toast.success("Account created successfully")
      _setUser(response.user)
      navigate("/game")
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Registration failed. Please try again."
      )
    }
  }

  return (
    <AuthLayout>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold text-white">Create an account</h1>
          <p className="text-sm text-gray-300">
            Enter your details to get started
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <Field>
            <FieldLabel className="text-gray-200">Username</FieldLabel>
            <FieldContent>
              <Input
                type="text"
                placeholder="johndoe"
                autoComplete="username"
                className="text-white"
                {...register("username")}
              />
              <FieldError errors={errors.username ? [errors.username] : []} />
            </FieldContent>
          </Field>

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
            <FieldLabel className="text-gray-200">Password</FieldLabel>
            <FieldContent>
              <Input
                type="password"
                placeholder="••••••••"
                autoComplete="new-password"
                className="text-white"
                {...register("password")}
              />
              <FieldError errors={errors.password ? [errors.password] : []} />
            </FieldContent>
          </Field>

          <Field>
            <FieldLabel className="text-gray-200">Confirm Password</FieldLabel>
            <FieldContent>
              <Input
                type="password"
                placeholder="••••••••"
                autoComplete="new-password"
                className="text-white"
                {...register("confirmPassword")}
              />
              <FieldError
                errors={errors.confirmPassword ? [errors.confirmPassword] : []}
              />
            </FieldContent>
          </Field>

          <Button type="submit" disabled={isSubmitting} className="mt-2 w-full">
            {isSubmitting ? "Creating account..." : "Create account"}
          </Button>
        </form>

        <GoogleSignIn />

        <p className="text-center text-sm text-gray-300">
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-medium text-white underline underline-offset-4 hover:text-gray-200"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}

export default RegisterPage
