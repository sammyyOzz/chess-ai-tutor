import { Link } from "react-router-dom";
import { useAuth } from "@/context/auth-context";
import { useSubscription } from "@/context/subscription-context";
import useLogout from "@/hooks/use-logout";
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarTrigger,
} from "@/components/ui/menubar";
import { Sparkles, User } from "lucide-react";

/** Chrome for the signed-in pages. ProtectedRoute guarantees a user by the time
 *  this renders, so there is no auth gate here. */
function GameLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { subscription } = useSubscription();
  const { handleLogout } = useLogout();

  const isPro = subscription?.plan === "pro";

  return (
    <div className="min-h-screen bg-[#0f1419]">
      <header className="flex items-center gap-2.5 px-5 py-4 bg-[#16213e] border-b border-[#0f3460]">
        <span className="text-[28px] text-white">♟</span>
        <h1 className="text-xl font-semibold text-[#e2b96f] tracking-wide">
          Chess Tutor
        </h1>

        {/* Free accounts get a way to Pro from every signed-in page; paid
            ones get the badge instead of an upsell they have already taken. */}
        {isPro ? (
          <span className="ml-auto flex items-center gap-1.5 rounded-full border border-[#e2b96f]/40 px-3 py-1 text-xs font-semibold tracking-wide text-[#e2b96f] uppercase">
            <Sparkles className="size-3" />
            Pro
          </span>
        ) : (
          <Link
            to="/pricing"
            className="ml-auto flex items-center gap-1.5 rounded-full border border-[#e2b96f]/40 px-3 py-1 text-xs font-semibold text-[#e2b96f] transition-colors hover:bg-[#0f3460]"
          >
            <Sparkles className="size-3" />
            Upgrade
          </Link>
        )}

        <Menubar className="border-none bg-transparent">
          <MenubarMenu>
            <MenubarTrigger className="cursor-pointer text-[#e2b96f] hover:bg-[#0f3460]">
              <User className="size-5" />
              <span className="ml-2 hidden text-sm font-medium sm:inline">
                {user?.username}
              </span>
            </MenubarTrigger>
            <MenubarContent align="end">
              <MenubarItem asChild>
                <Link to="/pricing">Plan &amp; billing</Link>
              </MenubarItem>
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
