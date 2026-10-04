import { BrowserRouter, Routes, Route, Outlet } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { ProtectedRoute, PublicOnlyRoute } from "@/components/protected-route";
import LoginPage from "@/pages/auth/login";
import RegisterPage from "@/pages/auth/register";
import ForgotPasswordPage from "@/pages/auth/forgot-password";
import ResetPasswordPage from "@/pages/auth/reset-password";
import GamePage from "@/pages/game";
import { ChessProvider } from "./context/chess-context";
import StartGame from "./pages/game/start-game";
import LandingPage from "./pages/landing";
import PricingPage from "./pages/pricing";
import BillingCallbackPage from "./pages/billing/callback";
import NotFoundPage from "./pages/not-found";

function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" />
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Route>

        <Route
          element={
            <ProtectedRoute />
          }
        >
          <Route
            element={
              <ChessProvider>
                <Outlet />
              </ChessProvider>
            }
          >
            <Route path="/game" element={<StartGame />} />
            <Route path="/game/:id" element={<GamePage />} />
          </Route>

          {/* Paystack sends the browser here, so it must be behind the guard:
              the reference can only be verified as the account that paid. */}
          <Route path="/billing/callback" element={<BillingCallbackPage />} />
        </Route>

        <Route path="/" element={<LandingPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
