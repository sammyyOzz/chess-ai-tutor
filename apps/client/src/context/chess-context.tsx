import { createContext, useContext, useRef, useState, ReactNode } from 'react'
import { Chess, validateFen } from 'chess.js'
import type { Square, Piece } from 'react-chessboard/dist/chessboard/types'
import type { Message } from '../types'
import { sendChat, sendAudioChat } from '../api'

interface ChessContextType {
  // Chess game state
  chessPosition: string
  game: Chess
  onPieceDrop: (sourceSquare: Square, targetSquare: Square, _piece: Piece) => boolean
  makeMove: (from: string, to: string, promotion?: string) => boolean
  resetGame: () => void
  
  // Chat state
  messages: Message[]
  loading: boolean
  sendMessage: (content: string) => Promise<void>
  sendAudioMessage: (audioBlob: Blob) => Promise<void>
  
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

  const onPieceDrop = (sourceSquare: Square, targetSquare: Square, _piece: Piece): boolean => {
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

  const validateResponse = (response: any) => {
    if (response.result_type === 'fen' && !validateFen(response.answer).ok) {
      throw new Error('Invalid FEN received from server')
    }

    if (response.result_type !== "fen" && validateFen(response.answer).ok) {
      throw new Error('Expected a non-FEN response but received a valid FEN')
    }

    if (!response.answer) {
      throw new Error('Response is missing an answer field')
    }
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

      validateResponse(response)

      if (response.result_type === 'fen') {
        setChessPosition(response.answer)
        game.load(response.answer)
        setTimeout(makeRandomMove, 500)
      }
      const content = response.result_type === 'fen' ? game.ascii() : response.answer
      const assistantMessage: Message = { role: 'assistant', content, type: response.result_type as Message['type'] }
      setMessages([...updatedMessages, assistantMessage])
    } catch {
      const errMsg: Message = { role: 'assistant', content: '⚠️ Something went wrong. Please try again.' }
      setMessages([
        ...updatedMessages,
        errMsg,
      ])
    } finally {
      setLoading(false)
    }
  }

  const sendAudioMessage = async (audioBlob: Blob) => {
    if (loading) return

    setLoading(true)

    // Optimistically show a placeholder while processing
    try {
      const response = await sendAudioChat(audioBlob, chessPosition)

      // Add transcription (if present) as the user's message
      const transcription = response.transcription || ''
      const updatedMessages = transcription
        ? [...messages, { role: 'user', content: transcription } as Message]
        : messages
      setMessages(updatedMessages)

      validateResponse(response)

      if (response.result_type === 'fen') {
        setChessPosition(response.answer)
        game.load(response.answer)
        setTimeout(makeRandomMove, 500)
      }

      const content = response.result_type === 'fen' ? game.ascii() : response.answer
      const assistantMessage: Message = { role: 'assistant', content, type: response.result_type as Message['type'] }
      setMessages([...updatedMessages, assistantMessage])
    } catch (error) {
      const errMsg: Message = { role: 'assistant', content: '⚠️ Audio processing failed. Please try again.' }
      setMessages([
        ...messages,
        errMsg,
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
        sendAudioMessage,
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
