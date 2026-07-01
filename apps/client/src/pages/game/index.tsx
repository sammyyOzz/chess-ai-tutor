import { ChessProvider } from '@/context/chess-context'
import { Chessboard } from '@/components/chessboard/'
import { Sidebar } from '@/components/sidebar'
import './game.css'

function GamePage() {
  return (
    <ChessProvider>
      <div className="game">
        <header className="header">
          <span className="header-icon">♟</span>
          <h1>Chess Tutor</h1>
        </header>

        <div className="main-content">
          <div className="board-section">
            <Chessboard />
          </div>

          <Sidebar />
        </div>
      </div>
    </ChessProvider>
  )
}

export default GamePage
