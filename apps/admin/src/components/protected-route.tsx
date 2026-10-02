import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/context/auth-context'
import AdminLayout from '@/layout/admin-layout'

/** Everything behind the sidebar. While the stored token is being checked the
 *  app must not redirect — a reload would otherwise bounce a signed-in admin
 *  to the login page before /auth/me has answered. */
export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) return <FullScreenSpinner />
  if (!isAuthenticated) return <Navigate to="/login" replace />

  return (
    <AdminLayout>
      <Outlet />
    </AdminLayout>
  )
}

/** The login page. An admin who is already signed in gets sent on rather than
 *  being shown a form they do not need. */
export function PublicOnlyRoute() {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) return <FullScreenSpinner />
  if (isAuthenticated) return <Navigate to="/" replace />

  return <Outlet />
}

function FullScreenSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="size-6 animate-spin rounded-full border-2 border-muted border-t-primary" />
    </div>
  )
}
