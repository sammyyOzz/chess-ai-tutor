import { X } from "lucide-react";
import type { VoiceModeState } from "./use-voice-mode";

// Varied peaks so the waveform reads as speech rather than an even oscillation.
const BAR_PEAKS = [0.35, 0.62, 0.9, 0.55, 1, 0.72, 0.45, 0.88, 0.6, 0.98, 0.5, 0.75, 0.4];

const STATUS_LABEL: Record<VoiceModeState, string> = {
  idle: "",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
};

const STATUS_HINT: Record<VoiceModeState, string> = {
  idle: "",
  listening: "Speak naturally — I'll reply when you pause",
  thinking: "Reading the position",
  speaking: "Answering out loud",
};

interface VoicePanelProps {
  state: VoiceModeState;
  onExit: () => void;
}

export function VoicePanel({ state, onExit }: VoicePanelProps) {
  return (
    <div className={`voice-panel voice-panel--${state}`}>
      <div className="voice-panel-aura" aria-hidden />
      <div className="voice-panel-grid" aria-hidden />

      <div className="voice-wave" aria-hidden>
        {BAR_PEAKS.map((peak, index) => (
          <span
            key={index}
            className="voice-wave-bar"
            style={{
              ["--peak" as string]: peak,
              ["--delay" as string]: `${index * 150}ms`,
            }}
          />
        ))}
      </div>

      <div className="voice-panel-status" aria-live="polite">
        <span className="voice-panel-dot" />
        {STATUS_LABEL[state]}
      </div>

      <p className="voice-panel-hint">{STATUS_HINT[state]}</p>

      <button className="voice-panel-exit" onClick={onExit} title="Exit voice mode">
        <X size={13} />
        Exit voice mode
        <kbd>Esc</kbd>
      </button>
    </div>
  );
}
