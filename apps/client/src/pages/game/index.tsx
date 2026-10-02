import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Plus, Redo2, Undo2 } from 'lucide-react'
import { Chessboard } from '@/components/chessboard/'
import { Sidebar } from '@/components/sidebar'
import { useChess } from '@/context/chess-context'
import { useAuth } from '@/context/auth-context'
import { fetchGame, fetchGameMessages } from '@/api/game'
import { formatVerboseHistory, getTurnFromFen } from '@/utils'
import { toast } from 'sonner'
import GameLayout from '@/layout/game-layout'
import { summariseAnalysis, useAnalysis } from '@/hooks/use-analysis'
import { GameOverDialog } from './game-over-dialog'
import {
  CapturedPanel,
  DifficultyPanel,
  MoveList,
  PlayerCard,
  RailButton,
  StatsPanel,
  ThinkingPanel,
} from './game-panels'
import { usePageTitle } from '@/hooks/use-page-title'

function GamePage() {
  usePageTitle('Playing — The Chess Tutor')

  const {
    restoreGame,
    restoreMessages,
    handleGameIdChange,
    game,
    chessPosition,
    isComputerMoveLoading,
    undoLastMove,
    redoLastMove,
    canUndo,
    canRedo,
    isUndoing,
    isRedoing,
    gameResult,
    difficulty,
    reviewPly,
    isReviewing,
    goToPly,
    returnToLive,
  } = useChess()
  const { user } = useAuth()
  const navigate = useNavigate()
  const params = useParams()

  const [resultDismissed, setResultDismissed] = useState(false)

  const _gameId = String(params?.id)

  useEffect(() => {
    const loadGame = async () => {
      try {
          const response = await fetchGame(_gameId)
          restoreGame(response.game)
          handleGameIdChange(response.game.id)

          try {
            const savedMessages = await fetchGameMessages(_gameId)
            restoreMessages(savedMessages)
          } catch (error) {
            console.error('Failed to load game messages:', error)
            toast.error('Failed to load chat history')
          }

        } catch (error) {
          toast.error('Failed to load game')
          console.log('Error loading game:', error)
        }
    }

    if (params?.id) {
      setResultDismissed(false)
      loadGame()
    }
  }, [params?.id])

  // The Chess instance is mutable, so re-derive whenever the position changes.
  const { history, uciHistory, verbose } = useMemo(() => {
    const verbose = game.history({ verbose: true })
    return { history: game.history(), uciHistory: formatVerboseHistory(verbose), verbose }
  }, [chessPosition])

  // Ply the board is showing: the reviewed one, or the latest move.
  const activePly = reviewPly ?? history.length - 1

  /* Captures are counted up to the ply on the board, so the panels cannot show
     pieces taken in moves the player has scrolled back past. */
  const { capturedByHuman, capturedByAi } = useMemo(() => {
    const played = verbose.slice(0, activePly + 1)
    return {
      capturedByHuman: played.filter((m) => m.color === 'w' && m.captured).map((m) => m.captured!),
      capturedByAi: played.filter((m) => m.color === 'b' && m.captured).map((m) => m.captured!),
    }
  }, [verbose, activePly])

  const turn = getTurnFromFen(chessPosition)

  const analysis = useAnalysis(_gameId, uciHistory)
  const summary = useMemo(() => summariseAnalysis(analysis, 'w'), [analysis])

  const handleUndo = async () => {
    try {
      await undoLastMove()
      setResultDismissed(false)
    } catch {
      toast.error('Could not take that move back')
    }
  }

  const handleRedo = async () => {
    try {
      await redoLastMove()
      setResultDismissed(false)
    } catch {
      toast.error('Could not replay that move')
    }
  }

  return (
    <GameLayout>
      <div
        className="flex min-h-[calc(100vh-64px)] flex-col lg:h-[calc(100vh-64px)] lg:min-h-0 lg:flex-row lg:overflow-hidden"
        style={{
          background:
            'radial-gradient(120% 80% at 50% 0%, #0a1524 0%, #050c14 55%, #03080e 100%)',
        }}
      >
        {/* Player cards sit side by side above the board on narrow screens, and
            split into the two rails from lg up. */}
        <aside
          className="gp-rail gp-human order-1 flex shrink-0 flex-wrap items-start gap-3 p-3 lg:order-none lg:w-[230px] lg:flex-col lg:flex-nowrap lg:items-stretch lg:overflow-y-auto"
          style={{ ['--gp-wash-x' as string]: '20%' }}
        >
          <div className="min-w-[240px] flex-1 lg:min-w-0 lg:flex-none">
            <PlayerCard accent="human" name={user?.username || 'You'} isTurn={turn === 'w'} />
          </div>
          <div className="hidden lg:block">
            <CapturedPanel accent="human" pieces={capturedByHuman} color="b" />
          </div>
          <div className="hidden lg:block">
            <StatsPanel summary={summary} />
          </div>

          <div className="flex shrink-0 flex-wrap gap-2 max-lg:items-start lg:mt-auto lg:w-full lg:flex-col lg:pt-3">
            <RailButton icon={Plus} label="New game" onClick={() => navigate('/game')} />
            <RailButton
              icon={Undo2}
              label={isUndoing ? 'Undoing…' : 'Undo'}
              onClick={handleUndo}
              disabled={!canUndo}
              title={canUndo ? 'Take back your last move' : 'Nothing to take back yet'}
            />
            <RailButton
              icon={Redo2}
              label={isRedoing ? 'Redoing…' : 'Redo'}
              onClick={handleRedo}
              disabled={!canRedo}
              title={canRedo ? 'Replay the move you took back' : 'Nothing to replay'}
            />
          </div>
        </aside>

        <div className="order-2 flex min-w-0 flex-1 flex-col lg:order-none">
          {/* Size container so the board can be squared against whichever axis is
              tighter; clamping one axis alone lets aspect-square lose to h-full. */}
          <div className="gp-board-area flex min-h-0 flex-1 items-center justify-center p-3 sm:p-4">
            <div className="gp-board-fit relative">
              {/* Bleeds 48px past the board, which overflows the viewport once
                  the board is full-width; purely decorative, so it is dropped
                  on the stacked layout. */}
              <div
                aria-hidden
                className="pointer-events-none absolute -inset-12 -z-10 hidden lg:block"
                style={{
                  background:
                    'radial-gradient(50% 50% at 50% 50%, rgba(30,90,160,0.18), transparent 70%)',
                }}
              />
              <Chessboard />
            </div>
          </div>

          <MoveList
            history={history}
            analysis={analysis}
            activePly={activePly}
            isReviewing={isReviewing}
            onSelectPly={goToPly}
            onReturnToLive={returnToLive}
          />
        </div>

        <aside
          className="gp-rail gp-ai order-3 flex shrink-0 flex-wrap items-start gap-3 p-3 lg:order-none lg:w-[230px] lg:flex-col lg:flex-nowrap lg:items-stretch lg:overflow-y-auto"
          style={{ ['--gp-wash-x' as string]: '80%' }}
        >
          <div className="min-w-[240px] flex-1 lg:min-w-0 lg:flex-none">
            <PlayerCard accent="ai" name="AI" isTurn={turn === 'b'} />
          </div>
          <div className="hidden lg:block">
            <CapturedPanel accent="ai" pieces={capturedByAi} color="w" />
          </div>
          <div className="hidden lg:block">
            <ThinkingPanel isThinking={isComputerMoveLoading} />
          </div>

          <div className="min-w-[200px] flex-1 shrink-0 lg:mt-auto lg:w-full lg:min-w-0 lg:flex-none lg:pt-3">
            <DifficultyPanel value={difficulty} />
          </div>
        </aside>

        <Sidebar />
      </div>

      <GameOverDialog
        result={gameResult}
        open={!!gameResult && !resultDismissed}
        onDismiss={() => setResultDismissed(true)}
        onUndo={handleUndo}
        canUndo={canUndo}
      />
    </GameLayout>
  )
}

export default GamePage
