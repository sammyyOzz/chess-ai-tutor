import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Clock, Calendar, ChevronRight, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
import { useAuth } from '@/context/auth-context'
import { createGame, deleteGame, listGames } from '@/api/game'
import { PlanLimitError } from '@/api/http'
import { SavedGame } from '@/types'
import { toast } from 'sonner'
import GameLayout from '@/layout/game-layout'
import { useChess } from '@/context/chess-context'
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  DIFFICULTY_INFO,
} from '@/lib/difficulty'
import type { Difficulty } from '@/types'
import { usePageTitle } from '@/hooks/use-page-title'

function StartGame() {
  usePageTitle('Your games — The Chess Tutor')

  const navigate = useNavigate()
  const { user } = useAuth()
  const { handleGameIdChange } = useChess()

  const [games, setGames] = useState<SavedGame[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [gameToDelete, setGameToDelete] = useState<SavedGame | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY)

  useEffect(() => {
    loadGames()
  }, [])

  const loadGames = async () => {
    try {
      const response = await listGames()
      if (response.games) {
        setGames(response.games)
      }
    } catch (error) {
      toast.error('Failed to load games')
    } finally {
      setIsLoading(false)
    }
  }

  const handleNewGame = async () => {
    setIsCreating(true)
    try {
      const response = await createGame(difficulty)
      if (response.id) {
        handleGameIdChange(response.id)
        navigate(`/game/${response.id}`)
      } else {
        toast.error('Failed to create game')
      }
    } catch (error) {
      if (error instanceof PlanLimitError) {
        // The player has games to delete or a plan to upgrade — either way
        // there is something to do, so say what.
        toast.error(error.message, {
          action: { label: 'See Pro', onClick: () => navigate('/pricing') },
        })
      } else {
        toast.error('Failed to create game')
      }
    } finally {
      setIsCreating(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!gameToDelete) return

    setIsDeleting(true)
    try {
      await deleteGame(gameToDelete.id)
      setGames((prev) => prev.filter((g) => g.id !== gameToDelete.id))
      setGameToDelete(null)
    } catch (error) {
      toast.error('Failed to delete game')
    } finally {
      setIsDeleting(false)
    }
  }

  const handleLoadGame = (game: SavedGame) => {
    handleGameIdChange(game.id)
    navigate(`/game/${game.id}`)
    // navigate(`/game/${game.id}`, { state: { savedGame: game } })
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  }

  const getGameStatus = (game: SavedGame) => {
    switch (game.status) {
      case 'active':
        return { label: 'In Progress', color: 'text-emerald-400' }
      case 'completed':
        return { label: 'Completed', color: 'text-blue-400' }
      case 'abandoned':
        return { label: 'Abandoned', color: 'text-gray-400' }
      default:
        return { label: game.status, color: 'text-gray-400' }
    }
  }

  const getMoveCount = (game: SavedGame) => {
    return game.move_history?.length || 0
  }

  return (
    <GameLayout>
      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-5 py-8">
        {/* Welcome Section */}
        <div className="mb-10">
          <h2 className="text-3xl font-bold text-white mb-2">
            Welcome back, {user?.username || 'Player'}!
          </h2>
          <p className="text-gray-400">
            Continue your chess journey or start a new game.
          </p>
        </div>

        {/* New Game Card */}
        <div className="mb-10 max-w-xl">
          <div className="mb-3">
            <p className="mb-2 text-sm font-medium text-gray-300">Difficulty</p>
            <div className="grid grid-cols-2 gap-2">
              {DIFFICULTIES.map((level) => {
                const isActive = level === difficulty
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setDifficulty(level)}
                    aria-pressed={isActive}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      isActive
                        ? 'border-[#e2b96f] bg-[#e2b96f]/10 text-[#e2b96f]'
                        : 'border-[#0f3460] bg-[#16213e] text-gray-300 hover:border-[#e2b96f]/50'
                    }`}
                  >
                    <span className="block text-sm font-semibold">
                      {DIFFICULTY_INFO[level].label}
                    </span>
                    <span className="block text-xs opacity-70">
                      {DIFFICULTY_INFO[level].description}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <button
            onClick={handleNewGame}
            disabled={isCreating}
            className="w-full group relative overflow-hidden rounded-xl bg-linear-to-r from-[#e2b96f] to-[#d4a85c] p-6 text-left transition-all hover:shadow-lg hover:shadow-[#e2b96f]/20 hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-[#16213e] mb-1">
                  Start New Game
                </h3>
                <p className="text-[#16213e]/70 text-sm">
                  Begin a fresh chess match against the AI
                </p>
              </div>
              <div className="flex items-center justify-center w-14 h-14 rounded-full bg-[#16213e]/10">
                <Plus className="w-7 h-7 text-[#16213e]" />
              </div>
            </div>
            {isCreating && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#e2b96f]">
                <div className="w-6 h-6 border-2 border-[#16213e] border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </button>
        </div>

        {/* Previous Games Section */}
        <div>
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-semibold text-white">
              Previous Games
            </h3>
            <span className="text-sm text-gray-400">
              {games.length} {games.length === 1 ? 'game' : 'games'} found
            </span>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(3)].map((_, i) => (
                <div
                  key={i}
                  className="h-40 rounded-xl bg-[#16213e]/50 animate-pulse"
                />
              ))}
            </div>
          ) : games.length === 0 ? (
            <div className="text-center py-16 rounded-xl bg-[#16213e]/30 border border-[#0f3460]/50">
              <div className="text-4xl mb-4">♟</div>
              <h4 className="text-lg font-medium text-white mb-2">
                No games yet
              </h4>
              <p className="text-gray-400 mb-4">
                Start your first game to begin learning!
              </p>
              <Button
                onClick={handleNewGame}
                disabled={isCreating}
                className="bg-[#e2b96f] text-[#16213e] hover:bg-[#d4a85c]"
              >
                <Plus className="w-4 h-4 mr-2" />
                New Game
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {games?.map((game) => {
                const status = getGameStatus(game)
                const moveCount = getMoveCount(game)

                return (
                  <div
                    key={game.id}
                    className="group relative rounded-xl bg-[#16213e] border border-[#0f3460] transition-all hover:border-[#e2b96f]/50 hover:shadow-lg hover:shadow-[#0f3460]/20 hover:-translate-y-1"
                  >
                    <button
                      onClick={() => handleLoadGame(game)}
                      className="w-full p-5 text-left"
                    >
                      {/* Game Info */}
                      <div className="mb-4">
                        <h4 className="text-lg font-semibold text-white mb-1">
                          Game #{game.id.slice(0, 8)}
                        </h4>
                        <p className="text-sm text-gray-400">
                          {moveCount} {moveCount === 1 ? 'move' : 'moves'} played
                        </p>
                      </div>

                      {/* Meta Info */}
                      <div className="space-y-2 text-sm text-gray-500">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4" />
                          <span>Created {formatDate(game.created_at)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4" />
                          <span>Updated {formatDate(game.updated_at)}</span>
                        </div>
                      </div>
                    </button>

                    {/* Status Badge + Delete */}
                    <div className="absolute top-4 right-4 flex items-center gap-2">
                      <span className={`text-xs font-medium ${status.color}`}>
                        {status.label}
                      </span>
                      <button
                        onClick={() => setGameToDelete(game)}
                        aria-label={`Delete game #${game.id.slice(0, 8)}`}
                        className="invisible rounded p-1 text-gray-400 transition-colors group-hover:visible hover:bg-[#0f3460] hover:text-red-400 focus-visible:visible"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Arrow Icon */}
                    <div className="absolute bottom-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                      <ChevronRight className="w-5 h-5 text-[#e2b96f]" />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </main>

      <AlertDialog
        open={gameToDelete !== null}
        onOpenChange={(open) => !open && setGameToDelete(null)}
      >
        <AlertDialogContent className="bg-[#16213e] border-[#0f3460]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">
              Delete game #{gameToDelete?.id.slice(0, 8)}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-gray-400">
              This permanently deletes the game and its{' '}
              {gameToDelete ? getMoveCount(gameToDelete) : 0} recorded moves.
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="bg-[#0f3460]/30 border-[#0f3460]">
            <AlertDialogCancel
              disabled={isDeleting}
              className="border-[#0f3460] bg-transparent text-gray-300 hover:bg-[#0f3460] hover:text-white"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting}
              className="bg-red-500/15 text-red-400 hover:bg-red-500/25"
              onClick={(event) => {
                event.preventDefault()
                handleConfirmDelete()
              }}
            >
              {isDeleting ? 'Deleting…' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </GameLayout>
  )
}

export default StartGame
