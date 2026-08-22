import { createContext, useContext, useRef, useState, ReactNode, useEffect, useCallback } from 'react'
import { Chess } from 'chess.js'
import type { Square, Piece } from 'react-chessboard/dist/chessboard/types'
import type { ChatResponse, Message, SavedGame } from '../types'
import { sendChatStream, sendAudioChatStream, computerMove, analyzeMove } from '../api'
import { formatVerboseHistory, getTurnFromFen } from '../utils'
import { saveMove } from '@/api/game'


interface ChessContextType {
  // Game state
  chessPosition: string;
  game: Chess;
  gameId: string;
  handleGameIdChange: (id: string) => void;
  onPieceDrop: (fromSquare: Square, toSquare: Square, _piece: Piece) => boolean;
  makeMove: (from: string, to: string, promotion?: string) => boolean;
  resetGame: () => void;
  isComputerMoveLoading: boolean;
  restoreGame: (savedGame: SavedGame) => void;

  // Chat state
  messages: Message[];
  loading: boolean;
  streamingContent: string;
  displayedContent: string;
  thoughtProcess: ThoughtEntry[];
  sendMessage: (content: string) => Promise<void>;
  sendAudioMessage: (audioBlob: Blob) => Promise<void>;

  // UI state
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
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

const STREAMING_CONFIG = {
  baseDelay: 15,
  randomVariance: 10,
  chunkSize: 3,
}

export function ChessProvider({ children }: { children: ReactNode }) {
  const chessGameRef = useRef(new Chess())
  const game = chessGameRef.current

  const [chessPosition, setChessPosition] = useState(game.fen())
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [streamingContent, setStreamingContent] = useState('')
  const [displayedContent, setDisplayedContent] = useState('')
  const [thoughtProcess, setThoughtProcess] = useState<ThoughtEntry[]>([])
  const [isInitialMessageAnimating, setIsInitialMessageAnimating] = useState(true)
  const [isComputerMoveLoading, setIsComputerMoveLoading] = useState(false)
  const [gameId, setGameId] = useState("")

  const finalResponseRef = useRef<ChatResponse | null>(null)
  const transcriptionRef = useRef<string>('')
  const initialMessageAnimatedRef = useRef(false)

  const turn = getTurnFromFen(game.fen());

  useEffect(() => {
    if (!streamingContent || displayedContent.length >= streamingContent.length) {
      return
    }

    const remaining = streamingContent.length - displayedContent.length
    const charsToAdd = Math.min(STREAMING_CONFIG.chunkSize, remaining)
    const nextChunk = streamingContent.slice(displayedContent.length, displayedContent.length + charsToAdd)

    const delay = STREAMING_CONFIG.baseDelay + Math.random() * STREAMING_CONFIG.randomVariance

    const timer = setTimeout(() => {
      setDisplayedContent(prev => prev + nextChunk)
    }, delay)

    return () => clearTimeout(timer)
  }, [streamingContent, displayedContent])

  useEffect(() => {
    if (!initialMessageAnimatedRef.current) {
      initialMessageAnimatedRef.current = true
      setStreamingContent(INITIAL_MESSAGE.content)
    }
  }, [])

  // Add initial message to messages list once animation completes
  useEffect(() => {
    if (isInitialMessageAnimating && displayedContent.length >= INITIAL_MESSAGE.content.length && displayedContent.length > 0) {
      setMessages([INITIAL_MESSAGE])
      setDisplayedContent('')
      setStreamingContent('')
      setIsInitialMessageAnimating(false)
    }
  }, [displayedContent, isInitialMessageAnimating])

  useEffect(() => {
    if (turn === "w") return;

    const makeComputerMove = async () => {
      if (game.isGameOver()) {
        return
      }

      setIsComputerMoveLoading(true);

      const res = await computerMove({ game_state_fen: chessPosition });

      const fromSquare = `${res.best_move[0]}${res.best_move[1]}`;
      const toSquare = `${res.best_move[2]}${res.best_move[3]}`;

      const isMoveSuccess = makeMove(fromSquare, toSquare);

      if (isMoveSuccess) {
        saveMove(gameId, {
          from_square: fromSquare,
          to_square: toSquare,
          promotion: res.best_move.length === 5 ? res.best_move[4] : undefined, // TODO: handle promotion properly
          fen_after: game.fen(),
        })
        analyzeMove(gameId, formatVerboseHistory(game.history({ verbose: true })))
      }

      setIsComputerMoveLoading(false);
    }

    makeComputerMove()
  }, [turn])


  const makeMove = (from: string, to: string, promotion = 'q'): boolean => {
    try {
      game.move({ from, to, promotion })
      setChessPosition(game.fen())
      return true
    } catch {
      return false
    }
  }

  const onPieceDrop = (fromSquare: Square, toSquare: Square, _piece: Piece): boolean => {
    if (isComputerMoveLoading) return false
    if (!toSquare) return false

    try {
      const isMoveSuccess = makeMove(fromSquare, toSquare)
      if (isMoveSuccess) {
        saveMove(gameId, {
          from_square: fromSquare,
          to_square: toSquare,
          // promotion: res.best_move.length === 5 ? res.best_move[4] : undefined, // TODO: handle promotion properly
          fen_after: game.fen(),
        })
        analyzeMove(gameId, formatVerboseHistory(game.history({ verbose: true })))
      }
      return isMoveSuccess
    } catch {
      return false
    }
  }

  const resetGame = () => {
    game.reset()
    setChessPosition(game.fen())
  }

  const handleResponse = (response: ChatResponse, updatedMessages: Message[]) => {
    const fromSquare = response.from_square
    const toSquare = response.to_square
    const aiContentMessage = response.main_answer || response.move_error || response.tutor_answer

    if (fromSquare && toSquare) {
      const isMoveSuccess = makeMove(fromSquare, toSquare)

      if (isMoveSuccess) {
        saveMove(gameId, {
          from_square: fromSquare,
          to_square: toSquare,
          fen_after: game.fen(),
        })
        analyzeMove(gameId, formatVerboseHistory(game.history({ verbose: true })))
      }

      if (!isMoveSuccess) {
        // TODO: display error message if makeMove fails
      }
    }

    const assistantMessage: Message = { role: 'assistant', content: aiContentMessage }
    setMessages([...updatedMessages, assistantMessage])

    if (!aiContentMessage) {
      throw new Error('Response is missing an answer field')
    }
  }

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
      const messagesToSend = updatedMessages.filter(msg => msg.content !== INITIAL_MESSAGE.content)
      
      await sendChatStream(
        {
          game_id: gameId,
          query: text,
          game_state_fen: chessPosition,
          game_history: formatVerboseHistory(game.history({ verbose: true })),
          messages: messagesToSend,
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
        handleResponse(responseData, updatedMessages)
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
      const messagesToSend = messages.filter(msg => msg.content !== INITIAL_MESSAGE.content)
      
      await sendAudioChatStream(
        audioBlob,
        gameId,
        chessPosition,
        formatVerboseHistory(game.history({ verbose: true })),
        messagesToSend,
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

      const updatedMessages = transcriptionText
        ? [...messages, { role: 'user', content: transcriptionText } as Message]
        : [...messages]
      setMessages(updatedMessages)

      await waitForAnimation()

      const responseData: ChatResponse | null = finalResponseRef.current
      if (responseData) {
        handleResponse(responseData, updatedMessages)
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

  const handleGameIdChange = (id: string) => {
    setGameId(id)
  }

  const restoreGame = (savedGame: SavedGame) => {
    game.reset()

    // replay all moves to restore full history for undo support
    for (const move of savedGame.move_history) {
      try {
        game.move({ from: move.from_square, to: move.to_square, promotion: move.promotion ?? "q" })
      } catch {
        break
      }
    }

    handleGameIdChange(savedGame.id)
    setChessPosition(game.fen())
  }

  return (
    <ChessContext.Provider
      value={{
        chessPosition,
        game,
        gameId,
        handleGameIdChange,
        onPieceDrop,
        makeMove,
        resetGame,
        isComputerMoveLoading,
        messages,
        loading,
        streamingContent,
        displayedContent,
        thoughtProcess,
        sendMessage,
        sendAudioMessage,
        sidebarOpen,
        setSidebarOpen,
        restoreGame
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
