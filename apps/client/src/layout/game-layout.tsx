import { useAuth } from "@/context/auth-context";
import useLogout from "@/hooks/use-logout";
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarTrigger,
} from "@/components/ui/menubar";
import { User } from "lucide-react";

function GameLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const { handleLogout } = useLogout();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (user?.id) {
    return (
      <div className="min-h-screen bg-[#0f1419]">
        <header className="flex items-center gap-2.5 px-5 py-4 bg-[#16213e] border-b border-[#0f3460]">
          <span className="text-[28px] text-white">♟</span>
          <h1 className="text-xl font-semibold text-[#e2b96f] tracking-wide">
            Chess Tutor
          </h1>

          <Menubar className="ml-auto border-none bg-transparent">
            <MenubarMenu>
              <MenubarTrigger className="cursor-pointer text-[#e2b96f] hover:bg-[#0f3460]">
                <User className="size-5" />
              </MenubarTrigger>
              <MenubarContent align="end">
                <MenubarItem onClick={handleLogout}>Logout</MenubarItem>
              </MenubarContent>
            </MenubarMenu>
          </Menubar>
        </header>
        {children}
      </div>
    );
  }

  return <LoadingScreen />;
}

export default GameLayout;

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-[#0f1419] flex flex-col items-center justify-center">
      <div className="relative">
        {/* Chess piece with pulse effect */}
        <div className="text-6xl animate-bounce text-white">♟</div>
        {/* Orbiting ring */}
        <div className="absolute inset-0 -m-4">
          <div className="w-16 h-16 border-2 border-[#e2b96f] border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
      <p className="mt-6 text-[#e2b96f] text-sm tracking-widest uppercase animate-pulse">
        Loading
      </p>
    </div>
  );
}
