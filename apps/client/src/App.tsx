import { useState, useRef, useEffect, KeyboardEvent } from 'react'
import type { Message } from './types'
import { sendChat } from './api'
import "./App.css"
import { Chessboard } from './components/chessboard/'

const INITIAL_MESSAGE: Message = {
  role: 'assistant',
  content:
    "Hello! I'm your chess tutor. Ask me anything — openings, tactics, endgames, or strategy. How can I help you improve your game today?",
}

function App() {
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  const sendMessage = async () => {
    const text = input.trim()
    if (!text || loading) return

    const userMessage: Message = { role: 'user', content: text }
    const updatedMessages = [...messages, userMessage]
    setMessages(updatedMessages)
    setInput('')
    setLoading(true)

    try {
      const response = await sendChat(updatedMessages)
      setMessages([...updatedMessages, { role: 'assistant', content: response }])
    } catch {
      setMessages([
        ...updatedMessages,
        { role: 'assistant', content: '⚠️ Something went wrong. Please try again.' },
      ])
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  return (
    <div className="app">
      <header className="header">
        <span className="header-icon">♟</span>
        <h1>Chess Tutor</h1>
      </header>

      <div className="main-content">
        <div className="board-section">
          <Chessboard />
        </div>

        <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
          <button 
            className="sidebar-toggle" 
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
          >
            {sidebarOpen ? '→' : '←'}
          </button>

          {sidebarOpen && (
            <>
              <div className="chat-window">
                {messages.map((msg, idx) => (
                  <div key={idx} className={`message ${msg.role}`}>
                    <div className="bubble">{msg.content}</div>
                  </div>
                ))}

                {loading && (
                  <div className="message assistant">
                    <div className="bubble typing">
                      <span /><span /><span />
                    </div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              <div className="input-row">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask your chess tutor…"
                  rows={1}
                  disabled={loading}
                />
                <button onClick={sendMessage} disabled={loading || !input.trim()}>
                  Send
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default App
