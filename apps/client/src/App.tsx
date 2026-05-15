import { ChessProvider } from './context/chess-context'
import { Chessboard } from './components/chessboard/'
import { Sidebar } from './components/sidebar'
import './App.css'

function App() {
  return (
    <ChessProvider>
      <div className="app">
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

export default App
