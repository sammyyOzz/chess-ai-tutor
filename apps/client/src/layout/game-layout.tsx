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

/** Chrome for the signed-in pages. ProtectedRoute guarantees a user by the time
 *  this renders, so there is no auth gate here. */
function GameLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { handleLogout } = useLogout();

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
              <span className="ml-2 hidden text-sm font-medium sm:inline">
                {user?.username}
              </span>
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

export default GameLayout;
