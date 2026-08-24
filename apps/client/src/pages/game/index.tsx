import { useEffect, useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Plus, Settings, Undo2 } from 'lucide-react'
import { Chessboard } from '@/components/chessboard/'
import { Sidebar } from '@/components/sidebar'
import { useChess } from '@/context/chess-context'
import { useAuth } from '@/context/auth-context'
import { fetchGame } from '@/api/game'
import { getTurnFromFen } from '@/utils'
import { toast } from 'sonner'
import GameLayout from '@/layout/game-layout'
import {
  CapturedPanel,
  MoveList,
  PlayerCard,
  RailButton,
  StatsPanel,
  ThinkingPanel,
} from './game-panels'

function GamePage() {
  const { restoreGame, handleGameIdChange, game, chessPosition, isComputerMoveLoading } = useChess()
  const { user } = useAuth()
  const navigate = useNavigate()
  const params = useParams()

  const _gameId = String(params?.id)

  useEffect(() => {
    const loadGame = async () => {
      try {
          const response = await fetchGame(_gameId)
          restoreGame(response.game)
          handleGameIdChange(response.game.id)
          
        } catch (error) {
          toast.error('Failed to load game')
          console.log('Error loading game:', error)
        }
    }
    
    if (params?.id) {
      loadGame()
    }
  }, [params?.id])

  // The Chess instance is mutable, so re-derive whenever the position changes.
  const { history, capturedByHuman, capturedByAi } = useMemo(() => {
    const verbose = game.history({ verbose: true })
    return {
      history: game.history(),
      capturedByHuman: verbose.filter((m) => m.color === 'w' && m.captured).map((m) => m.captured!),
      capturedByAi: verbose.filter((m) => m.color === 'b' && m.captured).map((m) => m.captured!),
    }
  }, [chessPosition])

  const turn = getTurnFromFen(chessPosition)

  return (
    <GameLayout>
      <div
        className="flex h-[calc(100vh-75px)] overflow-hidden"
        style={{
          background:
            'radial-gradient(120% 80% at 50% 0%, #0a1524 0%, #050c14 55%, #03080e 100%)',
        }}
      >
        <aside
          className="gp-rail gp-human flex w-[230px] shrink-0 flex-col gap-3 overflow-y-auto p-3"
          style={{ ['--gp-wash-x' as string]: '20%' }}
        >
          <PlayerCard accent="human" name={user?.username || 'You'} isTurn={turn === 'w'} />
          <CapturedPanel accent="human" pieces={capturedByHuman} color="b" />
          <StatsPanel />

          <div className="mt-auto flex flex-col gap-2 pt-3">
            <RailButton icon={Plus} label="New game" onClick={() => navigate('/game')} />
            <RailButton icon={Undo2} label="Undo" disabled title="Undo is not available yet" />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Size container so the board can be squared against whichever axis is
              tighter; clamping one axis alone lets aspect-square lose to h-full. */}
          <div
            className="flex min-h-0 flex-1 items-center justify-center p-4"
            style={{ containerType: 'size' }}
          >
            <div
              className="relative"
              style={{ width: 'min(100cqw, 100cqh, 720px)', aspectRatio: '1' }}
            >
              <div
                aria-hidden
                className="pointer-events-none absolute -inset-12 -z-10"
                style={{
                  background:
                    'radial-gradient(50% 50% at 50% 50%, rgba(30,90,160,0.18), transparent 70%)',
                }}
              />
              <Chessboard />
            </div>
          </div>

          <MoveList history={history} />
        </div>

        <aside
          className="gp-rail gp-ai flex w-[230px] shrink-0 flex-col gap-3 overflow-y-auto p-3"
          style={{ ['--gp-wash-x' as string]: '80%' }}
        >
          <PlayerCard accent="ai" name="AI" isTurn={turn === 'b'} />
          <CapturedPanel accent="ai" pieces={capturedByAi} color="w" />
          <ThinkingPanel isThinking={isComputerMoveLoading} />

          <div className="mt-auto pt-3">
            <RailButton
              icon={Settings}
              label="Settings"
              accent="ai"
              disabled
              title="Settings are not available yet"
            />
          </div>
        </aside>

        <Sidebar />
      </div>
    </GameLayout>
  )
}

export default GamePage
