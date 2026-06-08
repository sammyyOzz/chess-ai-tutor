import { createContext, useContext, useRef, useState, ReactNode, useEffect, useCallback } from 'react'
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
  displayedContent: string  // Gradually revealed content for animation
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
    "Hello! I'm your chess tutor. Ask me anything — openings, tactics, endgames, or strategy. How can I help you improve your game today?",
}

// Configuration for streaming animation
const STREAMING_CONFIG = {
  baseDelay: 15,      // Base delay between characters in ms
  randomVariance: 10, // Random variance for natural feel
  chunkSize: 3,       // Number of characters to add per tick
}

export function ChessProvider({ children }: { children: ReactNode }) {
  const chessGameRef = useRef(new Chess())
  const game = chessGameRef.current

  const [chessPosition, setChessPosition] = useState(game.fen())
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE])
  const [loading, setLoading] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [streamingContent, setStreamingContent] = useState('')
  const [displayedContent, setDisplayedContent] = useState('')
  const [thoughtProcess, setThoughtProcess] = useState<ThoughtEntry[]>([])

  // Use refs to capture final response and transcription in callbacks
  const finalResponseRef = useRef<ChatResponse | null>(null)
  const transcriptionRef = useRef<string>('')

  // Animation effect for gradual content reveal
  useEffect(() => {
    if (!streamingContent || displayedContent.length >= streamingContent.length) {
      return
    }

    const remaining = streamingContent.length - displayedContent.length
    const charsToAdd = Math.min(STREAMING_CONFIG.chunkSize, remaining)
    const nextChunk = streamingContent.slice(displayedContent.length, displayedContent.length + charsToAdd)

    // Calculate delay with some randomness for natural typing effect
    const delay = STREAMING_CONFIG.baseDelay + Math.random() * STREAMING_CONFIG.randomVariance

    const timer = setTimeout(() => {
      setDisplayedContent(prev => prev + nextChunk)
    }, delay)

    return () => clearTimeout(timer)
  }, [streamingContent, displayedContent])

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

  const validateResponse = useCallback((response: ChatResponse) => {
    if (response.move_answer && response.move_answer.length > 0 && !validateFen(response.move_answer).ok) {
      throw new Error('Invalid FEN received from server')
    }

    if (!response.answer) {
      throw new Error('Response is missing an answer field')
    }
  }, [])

  // Wait for the animation to complete
  const waitForAnimation = useCallback(async () => {
    return new Promise<void>((resolve) => {
      const checkInterval = setInterval(() => {
        setDisplayedContent(current => {
          setStreamingContent(currentStreaming => {
            if (current.length >= currentStreaming.length) {
              clearInterval(checkInterval)
              resolve()
            }
            return currentStreaming
          })
          return current
        })
      }, 50)
      // Timeout after 3 seconds to prevent hanging
      setTimeout(() => {
        clearInterval(checkInterval)
        resolve()
      }, 3000)
    })
  }, [])

  const sendMessage = async (content: string) => {
    const text = content.trim()
    if (!text || loading) return

    const userMessage: Message = { role: 'user', content: text }
    const updatedMessages = [...messages, userMessage]
    setMessages(updatedMessages)
    setLoading(true)
    setStreamingContent('')
    setDisplayedContent('')
    setThoughtProcess([])
    finalResponseRef.current = null

    try {
      await sendChatStream(
        {
          query: text,
          game_state_fen: chessPosition,
          messages: updatedMessages,  // Send full conversation history
        },
        {
          onThought: (agent: string, thoughtContent: string) => {
            setThoughtProcess(prev => [
              ...prev,
              { agent, content: thoughtContent, timestamp: Date.now() }
            ])
          },
          onChunk: (chunk: string) => {
            setStreamingContent(prev => prev + chunk)
          },
          onFinal: (response: ChatResponse) => {
            finalResponseRef.current = response
          },
          onError: (errorMsg: string) => {
            console.error('Stream error:', errorMsg)
          },
        }
      )

      await waitForAnimation()

      const responseData: ChatResponse | null = finalResponseRef.current
      if (responseData) {
        validateResponse(responseData)

        if (responseData.move_answer && responseData.move_answer.length > 0) {
          setChessPosition(responseData.move_answer)
          game.load(responseData.move_answer)
          setTimeout(makeRandomMove, 500)
        }

        // Build final content
        const answerIsFen = isFenString(responseData.answer)
        const finalContent = answerIsFen
          ? `${responseData.answer}\n\n${game.ascii()}`
          : responseData.answer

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
      setDisplayedContent('')
      setThoughtProcess([])
      finalResponseRef.current = null
    }
  }

  const sendAudioMessage = async (audioBlob: Blob) => {
    if (loading) return

    setLoading(true)
    setStreamingContent('')
    setDisplayedContent('')
    setThoughtProcess([])
    finalResponseRef.current = null
    transcriptionRef.current = ''

    try {
      await sendAudioChatStream(
        audioBlob,
        chessPosition,
        messages,  // Send full conversation history
        {
          onTranscription: (transcription: string) => {
            transcriptionRef.current = transcription
          },
          onThought: (agent: string, thoughtContent: string) => {
            setThoughtProcess(prev => [
              ...prev,
              { agent, content: thoughtContent, timestamp: Date.now() }
            ])
          },
          onChunk: (chunk: string) => {
            setStreamingContent(prev => prev + chunk)
          },
          onFinal: (response: ChatResponse) => {
            finalResponseRef.current = response
          },
          onError: (errorMsg: string) => {
            console.error('Stream error:', errorMsg)
          },
        }
      )

      const transcriptionText = transcriptionRef.current

      // Add transcription as the user's message
      const updatedMessages = transcriptionText
        ? [...messages, { role: 'user', content: transcriptionText } as Message]
        : [...messages]
      setMessages(updatedMessages)

      await waitForAnimation()

      const responseData: ChatResponse | null = finalResponseRef.current
      if (responseData) {
        validateResponse(responseData)

        if (responseData.move_answer && responseData.move_answer.length > 0) {
          setChessPosition(responseData.move_answer)
          game.load(responseData.move_answer)
          setTimeout(makeRandomMove, 500)
        }

        // Build final content
        const answerIsFen = isFenString(responseData.answer)
        const finalContent = answerIsFen
          ? `${responseData.answer}\n\n${game.ascii()}`
          : responseData.answer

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
      setDisplayedContent('')
      setThoughtProcess([])
      finalResponseRef.current = null
      transcriptionRef.current = ''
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
        displayedContent,  // Expose gradually revealed content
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
