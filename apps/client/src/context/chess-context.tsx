import { createContext, useContext, useRef, useState, ReactNode } from 'react'
import { Chess, validateFen } from 'chess.js'
import type { Square, Piece } from 'react-chessboard/dist/chessboard/types'
import type { ChatResponse, Message } from '../types'
import { sendChatStream, sendAudioChatStream } from '../api'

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
  streamingContent: string
  thoughtProcess: ThoughtEntry[]
  sendMessage: (content: string) => Promise<void>
  sendAudioMessage: (audioBlob: Blob) => Promise<void>

  // UI state
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
}

interface ThoughtEntry {
  agent: string;
  content: string;
  timestamp: number;
}

const ChessContext = createContext<ChessContextType | undefined>(undefined)

const INITIAL_MESSAGE: Message = {
  role: 'assistant',
  content:
    // `The board position is <span class="fen-info">rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1</span>`
    "Hello! I'm your chess tutor. Ask me anything — openings, tactics, endgames, or strategy. How can I help you improve your game today?",
}

export function ChessProvider({ children }: { children: ReactNode }) {
  const chessGameRef = useRef(new Chess())
  const game = chessGameRef.current

  const [chessPosition, setChessPosition] = useState(game.fen())
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE])
  const [loading, setLoading] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [streamingContent, setStreamingContent] = useState('')
  const [thoughtProcess, setThoughtProcess] = useState<ThoughtEntry[]>([])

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

// Helper to check if a string is a valid FEN
  const isFenString = (str: string): boolean => {
    if (!str || str.length < 20) return false
    return validateFen(str).ok
  }

  const validateResponse = (response: ChatResponse) => {
    if (response.move_answer.length > 0 && !validateFen(response.move_answer).ok) {
      throw new Error('Invalid FEN received from server')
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
    setStreamingContent('')
    setThoughtProcess([])

    let finalResponse: ChatResponse | null = null

    try {
      await sendChatStream(
        {
          query: text,
          game_state_fen: chessPosition,
        },
        {
          onThought: (agent, thoughtContent) => {
            setThoughtProcess(prev => [
              ...prev,
              { agent, content: thoughtContent, timestamp: Date.now() }
            ])
          },
          onChunk: (chunk) => {
            setStreamingContent(prev => prev + chunk)
          },
          onFinal: (response) => {
            finalResponse = response
          },
          onError: (errorMsg) => {
            console.error('Stream error:', errorMsg)
          },
        }
      )

      if (finalResponse) {
        validateResponse(finalResponse)

        if (finalResponse.move_answer.length > 0) {
          setChessPosition(finalResponse.move_answer)
          game.load(finalResponse.move_answer)
          setTimeout(makeRandomMove, 500)
        }

        // Build final content: if answer is a FEN, render it nicely on a separate line
        const answerIsFen = isFenString(finalResponse.answer)
        const finalContent = answerIsFen
          ? `${finalResponse.answer}\n\n${game.ascii()}`
          : finalResponse.answer

        const assistantMessage: Message = { role: 'assistant', content: finalContent }
        setMessages([...updatedMessages, assistantMessage])
      }
    } catch (error) {
      console.error('Error in sendMessage:', error)
      const errMsg: Message = { role: 'assistant', content: '⚠️ Something went wrong. Please try again.' }
      setMessages([...updatedMessages, errMsg])
    } finally {
      setLoading(false)
      setStreamingContent('')
      setThoughtProcess([])
    }
  }

  const sendAudioMessage = async (audioBlob: Blob) => {
    if (loading) return

    setLoading(true)
    setStreamingContent('')
    setThoughtProcess([])

    let finalResponse: ChatResponse | null = null
    let transcriptionText = ''

    try {
      await sendAudioChatStream(
        audioBlob,
        chessPosition,
        {
          onTranscription: (transcription) => {
            transcriptionText = transcription
          },
          onThought: (agent, thoughtContent) => {
            setThoughtProcess(prev => [
              ...prev,
              { agent, content: thoughtContent, timestamp: Date.now() }
            ])
          },
          onChunk: (chunk) => {
            setStreamingContent(prev => prev + chunk)
          },
          onFinal: (response) => {
            finalResponse = response
          },
          onError: (errorMsg) => {
            console.error('Stream error:', errorMsg)
          },
        }
      )

      // Add transcription as the user's message
      const updatedMessages = transcriptionText
        ? [...messages, { role: 'user', content: transcriptionText } as Message]
        : [...messages]
      setMessages(updatedMessages)

      if (finalResponse) {
        validateResponse(finalResponse)

        if (finalResponse.move_answer.length > 0) {
          setChessPosition(finalResponse.move_answer)
          game.load(finalResponse.move_answer)
          setTimeout(makeRandomMove, 500)
        }

        // Build final content: if answer is a FEN, render it nicely on a separate line
        const answerIsFen = isFenString(finalResponse.answer)
        const finalContent = answerIsFen
          ? `${finalResponse.answer}\n\n${game.ascii()}`
          : finalResponse.answer

        const assistantMessage: Message = { role: 'assistant', content: finalContent }
        setMessages([...updatedMessages, assistantMessage])
      }
    } catch (error) {
      console.error('Error in sendAudioMessage:', error)
      const errMsg: Message = { role: 'assistant', content: '⚠️ Audio processing failed. Please try again.' }
      setMessages([...messages, errMsg])
    } finally {
      setLoading(false)
      setStreamingContent('')
      setThoughtProcess([])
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
        streamingContent,
        thoughtProcess,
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
