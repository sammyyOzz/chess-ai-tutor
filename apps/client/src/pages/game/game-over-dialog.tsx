import { useNavigate } from 'react-router-dom'
import { Crown, Handshake, Flag } from 'lucide-react'
import type { GameResult } from '@/types'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

const outcomeStyle = {
  win: { icon: Crown, tint: 'text-[#e2b96f]', ring: 'bg-[#e2b96f]/10', heading: 'You won' },
  loss: { icon: Flag, tint: 'text-red-400', ring: 'bg-red-500/10', heading: 'You lost' },
  draw: { icon: Handshake, tint: 'text-sky-400', ring: 'bg-sky-500/10', heading: 'Draw' },
} as const

interface GameOverDialogProps {
  result: GameResult | null
  open: boolean
  onDismiss: () => void
  onUndo: () => void
  canUndo: boolean
}

export function GameOverDialog({ result, open, onDismiss, onUndo, canUndo }: GameOverDialogProps) {
  const navigate = useNavigate()

  if (!result) return null

  const { icon: Icon, tint, ring, heading } = outcomeStyle[result.outcome]

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onDismiss()}>
      <AlertDialogContent className="border-[#0f3460] bg-[#16213e]">
        <AlertDialogHeader>
          <div className={`mx-auto mb-3 flex size-14 items-center justify-center rounded-full ${ring}`}>
            <Icon className={`size-7 ${tint}`} strokeWidth={1.75} />
          </div>
          <AlertDialogTitle className="text-center text-2xl text-white">
            {heading}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-center text-gray-400">
            <span className="block font-medium text-gray-300">{result.title}</span>
            {result.detail}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter className="sm:justify-center">
          <AlertDialogCancel
            onClick={onDismiss}
            className="border-[#0f3460] bg-transparent text-gray-300 hover:bg-[#0f3460] hover:text-white"
          >
            Review board
          </AlertDialogCancel>
          {canUndo && (
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault()
                onUndo()
              }}
              className="border border-[#0f3460] bg-transparent text-gray-300 hover:bg-[#0f3460] hover:text-white"
            >
              Take it back
            </AlertDialogAction>
          )}
          <AlertDialogAction
            onClick={() => navigate('/game')}
            className="bg-[#e2b96f] text-[#16213e] hover:bg-[#d4a85c]"
          >
            New game
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
