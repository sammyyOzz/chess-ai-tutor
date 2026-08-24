import { useEffect, useRef, useState } from "react";
import type { Message } from "@/types";
import type { Recorder } from "@/hooks/use-recorder";
import { stripMessageMarkup } from "@/utils";

const THINKING_TIMEOUT_MS = 20000;

export type VoiceModeState = "idle" | "listening" | "thinking" | "speaking";

interface UseVoiceModeOptions {
  enabled: boolean;
  recorder: Recorder;
  messages: Message[];
  loading: boolean;
}

export const isVoiceModeSupported = () =>
  typeof window !== "undefined" &&
  "speechSynthesis" in window &&
  typeof window.SpeechSynthesisUtterance !== "undefined" &&
  !!navigator.mediaDevices?.getUserMedia;

/**
 * Hands-free conversation loop: listen -> send -> speak the reply -> listen again.
 * The mic is never open while the tutor is speaking, so the synthesised voice
 * can't feed back into the transcriber.
 */
export function useVoiceMode({ enabled, recorder, messages, loading }: UseVoiceModeOptions) {
  const [speaking, setSpeaking] = useState(false);

  const enabledRef = useRef(enabled);
  const messagesRef = useRef(messages);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  // Index of the last message we've already handled; anything past it is new.
  const lastSpokenIndexRef = useRef(-1);

  const { start, cancel } = recorder;

  useEffect(() => {
    enabledRef.current = enabled;
    messagesRef.current = messages;
  });

  useEffect(() => {
    if (enabled) {
      // Everything already on screen predates the mode — don't read it back.
      lastSpokenIndexRef.current = messagesRef.current.length - 1;
      start({ autoStopOnSilence: true });
      return;
    }

    cancel();
    utteranceRef.current = null;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [enabled, start, cancel]);

  useEffect(() => {
    if (!enabled || loading) return;

    const lastIndex = messages.length - 1;
    if (lastIndex <= lastSpokenIndexRef.current) return;

    lastSpokenIndexRef.current = lastIndex;

    const rearm = () => {
      setSpeaking(false);
      if (enabledRef.current) start({ autoStopOnSilence: true });
    };

    const lastMessage = messages[lastIndex];
    const text =
      lastMessage?.role === "assistant" ? stripMessageMarkup(lastMessage.content) : "";

    // Nothing to read out (e.g. the turn only appended the user's transcription) —
    // hand the mic straight back rather than stalling.
    if (!text) {
      rearm();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    const finishSpeaking = () => {
      // Ignore callbacks from an utterance we've already moved on from.
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      rearm();
    };

    utterance.onend = finishSpeaking;
    utterance.onerror = finishSpeaking;

    utteranceRef.current = utterance;
    setSpeaking(true);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, [enabled, loading, messages, start]);

  // Safety net: a turn that never produces a reply would otherwise leave the
  // mode stuck in `thinking` with the mic closed and no way back.
  useEffect(() => {
    if (!enabled || loading || speaking || recorder.isRecording) return;

    const timer = setTimeout(() => {
      if (enabledRef.current) start({ autoStopOnSilence: true });
    }, THINKING_TIMEOUT_MS);

    return () => clearTimeout(timer);
  }, [enabled, loading, speaking, recorder.isRecording, start]);

  useEffect(() => {
    return () => {
      window.speechSynthesis.cancel();
    };
  }, []);

  const state: VoiceModeState = !enabled
    ? "idle"
    : speaking
      ? "speaking"
      : recorder.isRecording
        ? "listening"
        : "thinking";

  return { state };
}
