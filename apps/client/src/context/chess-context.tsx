import { createContext, useContext, useRef, useState, ReactNode } from 'react'
import { Chess } from 'chess.js'
import type { Square, Piece } from 'react-chessboard/dist/chessboard/types'
import type { Message } from '../types'
import { sendChat } from '../api'

interface ChessContextType {
  // Chess game state
  chessPosition: string
  game: Chess
  onPieceDrop: (sourceSquare: Square, targetSquare: Square, piece: Piece) => boolean
  makeMove: (from: string, to: string, promotion?: string) => boolean
  resetGame: () => void
  
  // Chat state
  messages: Message[]
  loading: boolean
  sendMessage: (content: string) => Promise<void>
  
  // UI state
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
}

const ChessContext = createContext<ChessContextType | undefined>(undefined)

const INITIAL_MESSAGE: Message = {
  role: 'assistant',
  content:
    "Hello! I'm your chess tutor. Ask me anything — openings, tactics, endgames, or strategy. How can I help you improve your game today?",
}

export function ChessProvider({ children }: { children: ReactNode }) {
  const chessGameRef = useRef(new Chess())
  const game = chessGameRef.current
  console.log("ascii", game.ascii())
  
  const [chessPosition, setChessPosition] = useState(game.fen())
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE])
  const [loading, setLoading] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)

  const makeRandomMove = () => {
    const possibleMoves = game.moves()

    if (game.isGameOver()) {
      return
    }

    const randomMove = possibleMoves[Math.floor(Math.random() * possibleMoves.length)]
    game.move(randomMove)
    setChessPosition(game.fen())
  }

  const onPieceDrop = (sourceSquare: Square, targetSquare: Square, piece: Piece): boolean => {
    if (!targetSquare) {
      return false
    }

    try {
      game.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: 'q',
      })

      setChessPosition(game.fen())
      setTimeout(makeRandomMove, 500)

      return true
    } catch {
      return false
    }
  }

  const makeMove = (from: string, to: string, promotion = 'q'): boolean => {
    try {
      game.move({ from, to, promotion })
      setChessPosition(game.fen())
      return true
    } catch {
      return false
    }
  }

  const resetGame = () => {
    game.reset()
    setChessPosition(game.fen())
  }

  const sendMessage = async (content: string) => {
    const text = content.trim()
    if (!text || loading) return

    const userMessage: Message = { role: 'user', content: text }
    const updatedMessages = [...messages, userMessage]
    setMessages(updatedMessages)
    setLoading(true)

    try {
      const response = await sendChat({
        user_command: text,
        game_state_fen: chessPosition,
      })
      console.log("Chat response:", response)

      if (response.result_type === 'fen') {
        setChessPosition(response.answer)
        game.load(response.answer)
        setTimeout(makeRandomMove, 500)
      }
      const content = response.result_type === 'fen' ? game.ascii() : response.answer
      setMessages([...updatedMessages, { role: 'assistant', content, type: response.result_type }])
    } catch {
      setMessages([
        ...updatedMessages,
        { role: 'assistant', content: '⚠️ Something went wrong. Please try again.' },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <ChessContext.Provider
      value={{
        chessPosition,
        game,
        onPieceDrop,
        makeMove,
        resetGame,
        messages,
        loading,
        sendMessage,
        sidebarOpen,
        setSidebarOpen,
      }}
    >
      {children}
    </ChessContext.Provider>
  )
}

export function useChess() {
  const context = useContext(ChessContext)
  if (context === undefined) {
    throw new Error('useChess must be used within a ChessProvider')
  }
  return context
}
