import {
  useRef,
  useEffect,
  KeyboardEvent as ReactKeyboardEvent,
  useState,
} from "react";
import { useChess } from "../../context/chess-context";
import { RenderMessage } from "./render-message";
import "./sidebar.css";
import micIconPng from "../../assets/icons/mic-fill.png";
import sendIconPng from "../../assets/icons/send-ins-fill.png";

function getAgentDisplayName(agent: string): string {
  switch (agent) {
    case "orchestrator_agent":
      return "Orchestrator";
    case "move_agent":
      return "Move Agent";
    case "tutor_agent":
      return "Tutor Agent";
    case "transcription":
      return "Transcription";
    default:
      return agent.replace(/_/g, " ");
  }
}

export function Sidebar() {
  const {
    messages,
    loading,
    displayedContent,
    streamingContent,
    thoughtProcess,
    isComputerMoveLoading,
    sendMessage,
    sendAudioMessage,
    sidebarOpen,
    setSidebarOpen,
  } = useChess();

  const [input, setInput] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const shouldSendRef = useRef(true);
  const recordingStartedBySpaceRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, thoughtProcess, displayedContent]);

  const handleSendMessage = async () => {
    if (!input.trim() || loading) return;
    await sendMessage(input);
    setInput("");
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      return (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      );
    };

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape" && isRecording) {
        e.preventDefault();
        cancelRecording();
        return;
      }

      if (
        e.code !== "Space" ||
        e.repeat ||
        loading ||
        isRecording ||
        isTyping(e.target)
      ) {
        return;
      }

      e.preventDefault();
      startRecording("hold");
    };

    const handleWindowKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space" || !recordingStartedBySpaceRef.current) return;
      e.preventDefault();
      if (isRecording) {
        stopRecording();
      }
      recordingStartedBySpaceRef.current = false;
    };

    window.addEventListener("keydown", handleWindowKeyDown);
    window.addEventListener("keyup", handleWindowKeyUp);

    return () => {
      window.removeEventListener("keydown", handleWindowKeyDown);
      window.removeEventListener("keyup", handleWindowKeyUp);
    };
  }, [isRecording, loading]);

  const startRecording = async (mode: "manual" | "hold" = "manual") => {
    if (loading || isRecording) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e: BlobEvent) => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      shouldSendRef.current = true;
      recordingStartedBySpaceRef.current = mode === "hold";

      mediaRecorder.onstop = async () => {
        if (shouldSendRef.current) {
          const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
          try {
            await sendAudioMessage(blob);
          } catch (err) {
            console.error("Error sending audio message", err);
          }
        }
        stream.getTracks().forEach((t) => t.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Microphone error", err);
      alert("Could not access microphone.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      shouldSendRef.current = true;
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      recordingStartedBySpaceRef.current = false;
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      shouldSendRef.current = false;
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      recordingStartedBySpaceRef.current = false;
    }
  };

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
                  <RenderMessage content={msg.content} />
                </div>
              </div>
            ))}

            {/* Show thought process during loading */}
            {loading && thoughtProcess.length > 0 && (
              <div className="message assistant">
                <div className="bubble thought-bubble">
                  <div className="thoughts">
                    {thoughtProcess.map((thought, idx) => (
                      <div
                        key={idx}
                        className={`thought thought-${thought.agent}`}
                      >
                        <span className="thought-agent">
                          {getAgentDisplayName(thought.agent)}:
                        </span>
                        <span className="thought-content">
                          {thought.content}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {displayedContent && (
              <div className="message assistant">
                <div className="bubble streaming-bubble">
                  {displayedContent}
                  <span className="cursor">▋</span>
                </div>
              </div>
            )}

            {/* Show simple loading indicator when no thoughts yet */}
            {loading && thoughtProcess.length === 0 && !streamingContent && (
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
              disabled={loading || isRecording || isComputerMoveLoading}
            />
            <button
              onClick={
                isRecording
                  ? recordingStartedBySpaceRef.current
                    ? cancelRecording
                    : stopRecording
                  : () => startRecording("manual")
              }
              disabled={loading || isComputerMoveLoading}
              className={isRecording ? "recording" : ""}
              title={
                isRecording
                  ? recordingStartedBySpaceRef.current
                    ? "Cancel recording"
                    : "Stop and send recording"
                  : "Record audio"
              }
            >
              {isRecording ? "⏹" : <img src={micIconPng} alt="" />}
            </button>
            {isRecording && (
              <button
                onClick={cancelRecording}
                disabled={loading || isComputerMoveLoading}
                className="cancel"
                title="Cancel recording"
              >
                ✖
              </button>
            )}
            <button
              onClick={handleSendMessage}
              disabled={loading || isComputerMoveLoading || !input.trim() || isRecording}
            >
              <img src={sendIconPng} alt="" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
