import { GoogleLogin } from "@react-oauth/google"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { googleSignIn } from "@/api/auth"
import { useAuth } from "@/context/auth-context"
import { config } from "@/config"

/**
 * Google's own button, plus the divider above it. Shared by the login and
 * register pages — the server treats both the same, since it either matches an
 * existing account by email or creates one.
 *
 * Renders nothing when VITE_GOOGLE_CLIENT_ID is unset, so the password forms
 * still work in an environment where Google is not configured.
 */
export function GoogleSignIn({ redirectTo = "/game" }: { redirectTo?: string }) {
  const navigate = useNavigate()
  const { _setUser } = useAuth()

  if (!config.googleClientId) return null

  const onCredential = async (credential?: string) => {
    if (!credential) {
      toast.error("Google sign-in failed. Please try again.")
      return
    }

    try {
      const authResponse = await googleSignIn(credential)
      toast.success("Logged in successfully")
      _setUser(authResponse.user)
      navigate(redirectTo, { replace: true })
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Google sign-in failed. Please try again."
      )
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-white/15" />
        <span className="text-xs uppercase tracking-wider text-gray-400">or</span>
        <span className="h-px flex-1 bg-white/15" />
      </div>

      {/* Centred rather than stretched: Google renders the button in an iframe
          it sizes itself, so it will not line up with the form's full width. */}
      <div className="flex justify-center">
        <GoogleLogin
          theme="filled_black"
          text="continue_with"
          shape="rectangular"
          width="320"
          onSuccess={(response) => onCredential(response.credential)}
          onError={() => toast.error("Google sign-in failed. Please try again.")}
        />
      </div>
    </div>
  )
}
