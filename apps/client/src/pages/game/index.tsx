import { Chessboard } from '@/components/chessboard/'
import { Sidebar } from '@/components/sidebar'
import { useAuth } from '@/context/auth-context'
import useLogout from '@/hooks/use-logout'
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarTrigger,
} from '@/components/ui/menubar'
import { User } from 'lucide-react'

function GamePage() {
  const { user } = useAuth()
  const { handleLogout } = useLogout()
  console.log('Current user:', user)

  return (
    <div className="flex flex-col h-screen">
      <header className="flex items-center gap-2.5 px-5 py-4 bg-[#16213e] border-b border-[#0f3460]">
        <span className="text-[28px]">♟</span>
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

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 flex items-center justify-center bg-[#0f1419] p-5">
          <Chessboard />
        </div>

        <Sidebar />
      </div>
    </div>
  )
}

export default GamePage
