import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { Chessboard } from '@/components/chessboard/'
import { Sidebar } from '@/components/sidebar'
import { useAuth } from '@/context/auth-context'
import { useChess } from '@/context/chess-context'
import { fetchGame } from '@/api/game'
import { toast } from 'sonner'
import { SavedGame } from '@/types'
import GameLayout from '@/layout/game-layout'

function GamePage() {
  const { user } = useAuth()
  const { gameId } = useChess()
  // console.log('User:', user)

  const { restoreGame, handleGameIdChange } = useChess()
  const params = useParams()

  const _gameId = String(params?.id)
  console.log('Game ID:', gameId)

  useEffect(() => {
    const loadGame = async () => {
      try {
          const response = await fetchGame(_gameId)
          console.log('Fetched game:', response)
          console.log('Restored game with ID:', response.game.id)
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

  return (
    <GameLayout>
      <div className="flex flex-col h-[calc(100vh-75px)]">
        <div className="flex flex-1 overflow-hidden">
          <div className="flex-1 flex items-center justify-center bg-[#0f1419] p-5">
            <Chessboard />
          </div>

          <Sidebar />
        </div>
      </div>
    </GameLayout>
  )
}

export default GamePage
