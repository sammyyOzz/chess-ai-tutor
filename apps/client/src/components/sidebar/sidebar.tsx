import { useRef, useEffect, KeyboardEvent, useState } from "react";
import { useChess } from "../../context/chess-context";
import "./sidebar.css";

export function Sidebar() {
  const { messages, loading, sendMessage, sendAudioMessage, sidebarOpen, setSidebarOpen } =
    useChess();
  const [input, setInput] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleSendMessage = async () => {
    if (!input.trim() || loading) return;
    await sendMessage(input);
    setInput("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mediaRecorder = new MediaRecorder(stream)
      mediaRecorderRef.current = mediaRecorder
      audioChunksRef.current = []

      mediaRecorder.ondataavailable = (e: BlobEvent) => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data)
      }

      mediaRecorder.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        try {
          await sendAudioMessage(blob)
        } catch (err) {
          console.error('Error sending audio message', err)
        }
        stream.getTracks().forEach((t) => t.stop())
      }

      mediaRecorder.start()
      setIsRecording(true)
    } catch (err) {
      console.error('Microphone error', err)
      alert('Could not access microphone.')
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
    }
  }

  return (
    <div className={`sidebar ${sidebarOpen ? "open" : "closed"}`}>
      <button
        className="sidebar-toggle"
        onClick={() => setSidebarOpen(!sidebarOpen)}
        aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
      >
        {sidebarOpen ? "→" : "←"}
      </button>

      {sidebarOpen && (
        <>
          <div className="chat-window">
            {messages.map((msg, idx) => (
              <div key={idx} className={`message ${msg.role}`}>
                <div className="bubble">
                  {msg.type === "fen" ? (
                    <pre style={{ fontFamily: "monospace", lineHeight: "1.4" }}>
                      {msg.content}
                    </pre>
                  ) : (
                    msg.content
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="message assistant">
                <div className="bubble typing">
                  <span />
                  <span />
                  <span />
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
              disabled={loading || isRecording}
            />
            <button
              onClick={isRecording ? stopRecording : startRecording}
              disabled={loading}
              className={isRecording ? 'recording' : ''}
              title={isRecording ? 'Stop recording' : 'Record audio'}
            >
              {isRecording ? '⏹' : '🎤'}
            </button>
            <button
              onClick={handleSendMessage}
              disabled={loading || !input.trim() || isRecording}
            >
              Send
            </button>
          </div>
        </>
      )}
    </div>
  );
}
