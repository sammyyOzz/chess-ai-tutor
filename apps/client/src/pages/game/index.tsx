import { useEffect } from 'react'
import { useLocation, useParams } from 'react-router-dom'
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
  console.log('User:', user)

  const { restoreGame } = useChess()
  const location = useLocation()
  const params = useParams()

  useEffect(() => {
    const loadGame = async () => {
      const savedGame: SavedGame = location.state?.savedGame
      console.log('Saved game from state:', savedGame)
      if (savedGame) {
        restoreGame(savedGame)
      } else if (params.id) {
        try {
          const response = await fetchGame(params.id)
          console.log('Fetched game:', response)
          if (response.game) {
            restoreGame(response.game)
          }
        } catch (error) {
          toast.error('Failed to load game')
        }
      }
    }
    loadGame()
  }, [location.state, params.id])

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
