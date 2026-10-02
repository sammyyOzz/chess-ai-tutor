import { createContext, useContext, useRef, useState, ReactNode, useEffect, useCallback } from 'react'
import { Chess } from 'chess.js'
import { toast } from 'sonner'
import type { Square } from 'react-chessboard/dist/chessboard/types'
import type { ChatResponse, GameResult, Message, SavedGame } from '../types'
import { sendChatStream, sendAudioChatStream } from '@/api/chat'
import { analyzeMove } from '@/api/analysis'
import { describeOutcome, formatVerboseHistory, getTurnFromFen } from '../utils'
import {
  computerMove,
  endGame,
  fetchGame,
  postMove,
  redoMove as redoMoveRequest,
  undoMove as undoMoveRequest,
} from '@/api/game'
import type { MovePayload } from '@/api/game'
import { PlanLimitError, UnauthorizedError } from '@/api/http'
import { useSubscription } from '@/context/subscription-context'
import { DEFAULT_DIFFICULTY } from '@/lib/difficulty'
import type { Difficulty } from '@/types'


interface ChessContextType {
  // Game state
  chessPosition: string;
  game: Chess;
  gameId: string;
  handleGameIdChange: (id: string) => void;
  onPieceDrop: (fromSquare: Square, toSquare: Square) => boolean;
  canPlay: boolean;
  /** Position to draw: the reviewed ply, or the live game. */
  displayPosition: string;
  reviewPly: number | null;
  isReviewing: boolean;
  goToPly: (ply: number) => void;
  returnToLive: () => void;
  makeMove: (from: string, to: string, promotion?: string) => boolean;
  resetGame: () => void;
  isComputerMoveLoading: boolean;
  restoreGame: (savedGame: SavedGame) => void;
  restoreMessages: (savedMessages: Message[]) => void;
  undoLastMove: () => Promise<void>;
  redoLastMove: () => Promise<void>;
  canUndo: boolean;
  canRedo: boolean;
  isUndoing: boolean;
  isRedoing: boolean;
  gameResult: GameResult | null;
  difficulty: Difficulty;

  // Chat state
  messages: Message[];
  loading: boolean;
  streamingContent: string;
  displayedContent: string;
  thoughtProcess: ThoughtEntry[];
  sendMessage: (content: string) => Promise<void>;
  sendAudioMessage: (audioBlob: Blob) => Promise<void>;
  /** Set when the month's tutor or voice allowance runs out, so the sidebar
   *  can offer an upgrade instead of a generic failure. */
  planLimit: PlanLimitError | null;
  dismissPlanLimit: () => void;

  // UI state
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
}

interface UndoneMove {
  from: string;
  to: string;
  promotion?: string;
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

/* Two attempts, then stop: a resync puts the board back on the engine's turn,
   so an unsaveable AI move would otherwise retry forever. */
const MAX_ENGINE_SAVE_FAILURES = 2

/* How long a piece takes to slide to its new square. react-chessboard defaults
   to this; the board passes it back in so both sides agree on the number. */
export const MOVE_ANIMATION_MS = 300

/* Holds the engine's reply until the player's move has finished animating. */
const settleAfter = (playerMoveAt: number) => {
  const remaining = MOVE_ANIMATION_MS - (Date.now() - playerMoveAt)
  if (remaining <= 0) return Promise.resolve()
  return new Promise((resolve) => setTimeout(resolve, remaining))
}

const STREAMING_CONFIG = {
  baseDelay: 15,
  randomVariance: 10,
  chunkSize: 3,
}

export function ChessProvider({ children }: { children: ReactNode }) {
  const chessGameRef = useRef(new Chess())
  const game = chessGameRef.current

  const { refresh: refreshSubscription } = useSubscription()

  const [chessPosition, setChessPosition] = useState(game.fen())
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(false)
  const [planLimit, setPlanLimit] = useState<PlanLimitError | null>(null)
  // Below lg the chat is a drawer over the board, so it must not open on top
  // of the game by default.
  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 1024
  )
  const [streamingContent, setStreamingContent] = useState('')
  const [displayedContent, setDisplayedContent] = useState('')
  const [thoughtProcess, setThoughtProcess] = useState<ThoughtEntry[]>([])
  const [isInitialMessageAnimating, setIsInitialMessageAnimating] = useState(true)
  const [isComputerMoveLoading, setIsComputerMoveLoading] = useState(false)
  const [gameId, setGameId] = useState("")
  const [gameResult, setGameResult] = useState<GameResult | null>(null)
  const [isUndoing, setIsUndoing] = useState(false)
  const [isRedoing, setIsRedoing] = useState(false)
  // Moves taken back, in play order, waiting to be replayed.
  const [redoStack, setRedoStack] = useState<UndoneMove[]>([])
  // Ply being viewed while scrubbing the move list; null means the live game.
  const [reviewPly, setReviewPly] = useState<number | null>(null)
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY)

  // Guards the one-off PATCH that closes the game out server-side.
  const endedGameRef = useRef("")

  /* A failed save resyncs the board, which puts it back on the engine's turn
     and asks for a reply again. That is the right retry, but it must not spin
     forever if the server keeps refusing the move. */
  const engineSaveFailuresRef = useRef(0)

  const finalResponseRef = useRef<ChatResponse | null>(null)
  const transcriptionRef = useRef<string>('')
  const initialMessageAnimatedRef = useRef(false)

  /* Read from the published position, not the mutable Chess instance: the
     effect below sends `chessPosition` to the engine, so deriving the turn
     from anywhere else lets the two disagree. While a take-back or a replay is
     partway through, `game` is already several plies ahead of what has been
     published, and a turn read from it would fire the engine against a stale
     FEN — which is how a replay ended up with Stockfish supplying a move for
     the wrong side. */
  const turn = getTurnFromFen(chessPosition);

  const isBusy = () => loading || isComputerMoveLoading || isUndoing || isRedoing

  const isReviewing = reviewPly !== null

  /* Each verbose move carries the FEN it produced, so scrubbing is a lookup
     rather than a replay. Falls back to live if the ply has since gone away. */
  const displayPosition = isReviewing
    ? (game.history({ verbose: true })[reviewPly]?.after ?? chessPosition)
    : chessPosition

  /* The single rule for "can the player move right now". The board asks it
     before offering a selection or a drag, and onPieceDrop enforces it — which
     also closes the gap where it is black's turn but the engine effect has not
     started yet, and a black piece could still be dragged. */
  const canPlay = !!gameId && !gameResult && turn === 'w' && !isBusy() && !isReviewing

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

    /* The player's piece is sliding to its square as this runs. react-chessboard
       cancels an animation in flight when a new position arrives, so an engine
       that answers quickly would snap both pieces into place instead. */
    const playerMoveAt = Date.now()

    const makeComputerMove = async () => {
      if (game.isGameOver()) {
        return
      }

      if (engineSaveFailuresRef.current >= MAX_ENGINE_SAVE_FAILURES) {
        toast.error("The AI's move could not be saved. Reload to continue.")
        return
      }

      setIsComputerMoveLoading(true);

      try {
        const res = await computerMove({
          game_state_fen: chessPosition,
          difficulty,
        });

        const fromSquare = `${res.best_move[0]}${res.best_move[1]}`;
        const toSquare = `${res.best_move[2]}${res.best_move[3]}`;

        await settleAfter(playerMoveAt)

        const isMoveSuccess = makeMove(fromSquare, toSquare);

        if (isMoveSuccess) {
          const saved = await persistAndAnalyze({
            from_square: fromSquare,
            to_square: toSquare,
            promotion: res.best_move.length === 5 ? res.best_move[4] : undefined, // TODO: handle promotion properly
            fen_after: game.fen(),
          })
          engineSaveFailuresRef.current = saved ? 0 : engineSaveFailuresRef.current + 1
        }
      } catch (error) {
        // Without this the spinner would never clear and the board would sit
        // frozen on the engine's turn.
        console.error('Failed to get the AI move:', error)
        toast.error('The AI could not reply. Try taking the move back.')
      } finally {
        setIsComputerMoveLoading(false);
      }
    }

    makeComputerMove()
  }, [turn])


  /* Called after every applied move. chess.js is mutable, so the result has to
     be re-derived from the live instance rather than from state. */
  const syncGameResult = useCallback(() => {
    const result = describeOutcome(game)
    setGameResult(result)

    if (result && gameId && endedGameRef.current !== gameId) {
      endedGameRef.current = gameId
      endGame(gameId, 'completed').catch((error) => {
        console.error('Failed to mark game complete:', error)
      })
    }

    return result
  }, [game, gameId])

  /* Pulls the board back to whatever the server actually holds. Used when a
     save is refused: the server validates against its own position, so a
     rejection means the two have diverged and the local one is the wrong copy. */
  const resyncFromServer = async () => {
    try {
      const { game: saved } = await fetchGame(gameId)
      restoreGame(saved)
    } catch (error) {
      if (error instanceof UnauthorizedError) return
      console.error('Failed to resync with the server:', error)
      toast.error('Lost contact with the server. Reload to continue.')
    }
  }

  /* The board applies a move straight away so play stays responsive, then this
     confirms it landed. Moves used to be fired off and forgotten, so a refused
     one left the player on a position the database had never heard of. */
  const persistMove = async (move: MovePayload): Promise<boolean> => {
    try {
      await postMove(gameId, move)
      return true
    } catch (error) {
      // A 401 already cleared the session and is redirecting to the login page.
      if (error instanceof UnauthorizedError) return false

      console.error('Failed to save move:', error)
      toast.error('That move could not be saved — putting the board back in step with the server.')
      await resyncFromServer()
      return false
    }
  }

  /* Analysis describes the saved game, so it is only worth asking for once the
     move is actually in it. */
  const persistAndAnalyze = async (move: MovePayload): Promise<boolean> => {
    const saved = await persistMove(move)
    if (saved) {
      analyzeMove(gameId, formatVerboseHistory(game.history({ verbose: true })))
    }
    return saved
  }

  const makeMove = (from: string, to: string, promotion = 'q'): boolean => {
    try {
      game.move({ from, to, promotion })
      setChessPosition(game.fen())
      syncGameResult()
      // Branching off the line that was taken back discards the redo path, the
      // same way an editor drops its redo stack once you type. Redo replays
      // moves itself rather than going through here, so it keeps its stack.
      setRedoStack([])
      return true
    } catch {
      return false
    }
  }

  const onPieceDrop = (fromSquare: Square, toSquare: Square): boolean => {
    if (!canPlay) return false
    if (!toSquare) return false

    try {
      const isMoveSuccess = makeMove(fromSquare, toSquare)
      if (isMoveSuccess) {
        // react-chessboard needs the answer synchronously, so the save is left
        // running; persistMove reports its own failure.
        void persistAndAnalyze({
          from_square: fromSquare,
          to_square: toSquare,
          // promotion: res.best_move.length === 5 ? res.best_move[4] : undefined, // TODO: handle promotion properly
          fen_after: game.fen(),
        })
      }
      return isMoveSuccess
    } catch {
      return false
    }
  }

  /* The provider spans every game — it wraps both routes and never unmounts on
     a navigation — so the chat has to be cleared by hand when the player moves
     to a different game, or the last game's conversation carries over into it.
     Back to the greeting rather than to nothing, since the opening animation
     only ever runs once per mount. */
  const resetConversation = () => {
    setMessages([INITIAL_MESSAGE])
    setStreamingContent('')
    setDisplayedContent('')
    setThoughtProcess([])
    setPlanLimit(null)
    setIsInitialMessageAnimating(false)
    finalResponseRef.current = null
    transcriptionRef.current = ''
  }

  const resetGame = () => {
    game.reset()
    setChessPosition(game.fen())
    setGameResult(null)
    endedGameRef.current = ''
    engineSaveFailuresRef.current = 0
    setRedoStack([])
    setReviewPly(null)
  }

  /* Takes back a full turn — the AI's reply and the move that prompted it — so
     the player lands back on the position they were thinking about. The server
     goes first: if it rejects, the two boards stay in step. */
  const undoLastMove = async () => {
    const verbose = game.history({ verbose: true })
    if (!gameId || verbose.length === 0 || isBusy()) return

    const plies = Math.min(getTurnFromFen(game.fen()) === 'w' ? 2 : 1, verbose.length)
    const undone: UndoneMove[] = verbose.slice(-plies).map((move) => ({
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    }))

    setIsUndoing(true)

    try {
      for (let i = 0; i < plies; i++) {
        await undoMoveRequest(gameId)
      }

      for (let i = 0; i < plies; i++) {
        game.undo()
      }

      setChessPosition(game.fen())
      setGameResult(null)
      endedGameRef.current = ''
      setRedoStack((prev) => [...undone, ...prev])
      setReviewPly(null)
      analyzeMove(gameId, formatVerboseHistory(game.history({ verbose: true })))
    } catch (error) {
      console.error('Failed to undo move:', error)
      throw error
    } finally {
      setIsUndoing(false)
    }
  }

  /* Replays a whole turn back onto the board. The moves are pushed to the
     mutable Chess instance first and the position published once at the end:
     setting it per ply would flip `turn` to black mid-replay and let the
     computer-move effect fire a fresh reply on top of the one being redone. */
  const redoLastMove = async () => {
    if (!gameId || redoStack.length === 0 || isBusy()) return

    const plies = Math.min(2, redoStack.length)
    const replaying = redoStack.slice(0, plies)

    setIsRedoing(true)

    try {
      for (const move of replaying) {
        // The server holds the stack and replays from it, so it goes first —
        // if it rejects, the local board has not moved either.
        await redoMoveRequest(gameId)
        game.move({ from: move.from, to: move.to, promotion: move.promotion ?? 'q' })
      }

      setRedoStack((prev) => prev.slice(plies))
      setReviewPly(null)
      setChessPosition(game.fen())
      syncGameResult()
      analyzeMove(gameId, formatVerboseHistory(game.history({ verbose: true })))
    } catch (error) {
      // The board and the server may now disagree, so reload rather than guess.
      console.error('Failed to redo move:', error)
      throw error
    } finally {
      setIsRedoing(false)
    }
  }

  /* Clicking the newest move is the same as being live, so it exits review
     rather than pinning the cursor to a ply that keeps moving. */
  const goToPly = (ply: number) => {
    const lastPly = game.history().length - 1
    setReviewPly(ply >= lastPly ? null : ply)
  }

  const returnToLive = () => setReviewPly(null)

  const handleResponse = (response: ChatResponse, updatedMessages: Message[]) => {
    const fromSquare = response.from_square
    const toSquare = response.to_square
    const aiContentMessage = response.main_answer || response.move_error || response.tutor_answer

    if (fromSquare && toSquare) {
      const isMoveSuccess = makeMove(fromSquare, toSquare)

      if (isMoveSuccess) {
        void persistAndAnalyze({
          from_square: fromSquare,
          to_square: toSquare,
          fen_after: game.fen(),
        })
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
      const messagesToSend = [userMessage]
      // const messagesToSend = updatedMessages.filter(msg => msg.content !== INITIAL_MESSAGE.content)
      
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
            /* Straight to the visible text: these arrive as the model writes
               them, so re-pacing them through the typewriter would only put
               the reply behind an animation it no longer needs. That effect
               stays for the opening greeting, which has no stream of its own. */
            setDisplayedContent(prev => prev + chunk)
          },
          onFinal: (response: ChatResponse) => {
            finalResponseRef.current = response
          },
          onError: (errorMsg: string) => {
            console.error('Stream error:', errorMsg)
          },
        }
      )

      const responseData: ChatResponse | null = finalResponseRef.current
      if (responseData) {
        handleResponse(responseData, updatedMessages)
      }
    } catch (error) {
      if (error instanceof PlanLimitError) {
        setPlanLimit(error)
        setMessages(updatedMessages)
      } else {
        console.error('Error in sendMessage:', error)
        const errMsg: Message = { role: 'assistant', content: '⚠️ Something went wrong. Please try again.' }
        setMessages([...updatedMessages, errMsg])
      }
    } finally {
      // The reply just spent an allowance; the counter in the sidebar should
      // say so.
      refreshSubscription()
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
      const messagesToSend: Message[] = []
      // const messagesToSend = messages.filter(msg => msg.content !== INITIAL_MESSAGE.content)
      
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
            /* Straight to the visible text: these arrive as the model writes
               them, so re-pacing them through the typewriter would only put
               the reply behind an animation it no longer needs. That effect
               stays for the opening greeting, which has no stream of its own. */
            setDisplayedContent(prev => prev + chunk)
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

      const responseData: ChatResponse | null = finalResponseRef.current
      if (responseData) {
        handleResponse(responseData, updatedMessages)
      }
    } catch (error) {
      if (error instanceof PlanLimitError) {
        setPlanLimit(error)
      } else {
        console.error('Error in sendAudioMessage:', error)
        const errMsg: Message = { role: 'assistant', content: '⚠️ Audio processing failed. Please try again.' }
        setMessages([...messages, errMsg])
      }
    } finally {
      refreshSubscription()
      setLoading(false)
      setStreamingContent('')
      setDisplayedContent('')
      setThoughtProcess([])
      finalResponseRef.current = null
      transcriptionRef.current = ''
    }
  }

  const handleGameIdChange = (id: string) => {
    // Only a different game starts the engine's failure count over, and only a
    // different game gets a fresh conversation. A resync restores the same
    // game: it must not clear the count that triggered it, nor throw away the
    // chat the player is in the middle of.
    if (id !== gameId) {
      engineSaveFailuresRef.current = 0
      // Skipped for the first game of the session, which has no conversation to
      // carry over and whose greeting is still being typed out.
      if (gameId) resetConversation()
    }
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
    setDifficulty(savedGame.difficulty ?? DEFAULT_DIFFICULTY)
    // The redo stack lives on the row now, so a take-back survives a reload.
    setRedoStack(
      (savedGame.undone_moves ?? []).map((move) => ({
        from: move.from_square,
        to: move.to_square,
        promotion: move.promotion ?? undefined,
      }))
    )
    setReviewPly(null)

    // A game that was already finished should reopen showing its result, but
    // must not re-issue the PATCH that closed it.
    const result = describeOutcome(game)
    setGameResult(result)
    endedGameRef.current = result ? savedGame.id : ''
  }

  const restoreMessages = (savedMessages: Message[]) => {
    setMessages([INITIAL_MESSAGE, ...savedMessages])
    setStreamingContent('')
    setDisplayedContent('')
    setIsInitialMessageAnimating(false)
  }

  /* Re-derived every render; the Chess instance is mutable, and chessPosition
     changing is what triggers that render. Allowed after game over too, so a
     player can take back the move that lost it. */
  const canUndo = !!gameId && game.history().length > 0 && !isBusy()
  const canRedo = !!gameId && redoStack.length > 0 && !isBusy()

  return (
    <ChessContext.Provider
      value={{
        chessPosition,
        game,
        gameId,
        handleGameIdChange,
        onPieceDrop,
        canPlay,
        displayPosition,
        reviewPly,
        isReviewing,
        goToPly,
        returnToLive,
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
        planLimit,
        dismissPlanLimit: () => setPlanLimit(null),
        sidebarOpen,
        setSidebarOpen,
        restoreGame,
        restoreMessages,
        undoLastMove,
        redoLastMove,
        canUndo,
        canRedo,
        isUndoing,
        isRedoing,
        gameResult,
        difficulty,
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
