import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/context/auth-context";
import { LoadingScreen } from "@/components/loading-screen";
import { SupportWidget } from "@/components/support-widget";

/** Gate for pages that need a signed-in user. Sends everyone else to /login,
 *  remembering where they were headed. */
export function ProtectedRoute() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return (
    <>
      <Outlet />
      <SupportWidget />
    </>
  );
}

/** The mirror image: keeps signed-in users off the login and register pages. */
export function PublicOnlyRoute() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (user) {
    return <Navigate to="/game" replace />;
  }

  return <Outlet />;
}
