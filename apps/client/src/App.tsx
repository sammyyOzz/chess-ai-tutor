import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import LoginPage from "@/pages/auth/login";
import RegisterPage from "@/pages/auth/register";
import GamePage from "@/pages/game";
import { ChessProvider } from "./context/chess-context";
import StartGame from "./pages/game/start-game";
import LandingPage from "./pages/landing";

function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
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
        <Route path="/" element={<LandingPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
