import { useCallback, useEffect, useRef, useState } from "react";

const SILENCE_RMS = 0.01;
const SILENCE_MS = 1500;
const NO_SPEECH_TIMEOUT_MS = 15000;

interface UseRecorderOptions {
  onComplete: (audioBlob: Blob) => void;
  onError?: (error: unknown) => void;
}

interface StartOptions {
  autoStopOnSilence?: boolean;
}

export interface Recorder {
  isRecording: boolean;
  start: (options?: StartOptions) => Promise<void>;
  stop: () => void;
  cancel: () => void;
}

export function useRecorder({ onComplete, onError }: UseRecorderOptions): Recorder {
  const [isRecording, setIsRecording] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const shouldSendRef = useRef(true);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const startingRef = useRef(false);

  const onCompleteRef = useRef(onComplete);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onCompleteRef.current = onComplete;
    onErrorRef.current = onError;
  });

  const teardownAnalyser = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  }, []);

  const finish = useCallback((shouldSend: boolean) => {
    const mediaRecorder = mediaRecorderRef.current;
    if (!mediaRecorder || mediaRecorder.state === "inactive") return;

    shouldSendRef.current = shouldSend;
    teardownAnalyser();
    mediaRecorder.stop();
    setIsRecording(false);
  }, [teardownAnalyser]);

  const stop = useCallback(() => finish(true), [finish]);
  const cancel = useCallback(() => finish(false), [finish]);

  // Watch mic level and end the turn once the speaker falls silent.
  const monitorSilence = useCallback((stream: MediaStream) => {
    const audioContext = new AudioContext();
    audioContextRef.current = audioContext;

    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    audioContext.createMediaStreamSource(stream).connect(analyser);

    const samples = new Float32Array(analyser.fftSize);
    const startedAt = performance.now();
    let speechDetected = false;
    let silenceStartedAt = 0;

    const tick = () => {
      analyser.getFloatTimeDomainData(samples);

      let sumOfSquares = 0;
      for (let i = 0; i < samples.length; i++) {
        sumOfSquares += samples[i] * samples[i];
      }
      const rms = Math.sqrt(sumOfSquares / samples.length);
      const now = performance.now();

      if (rms > SILENCE_RMS) {
        speechDetected = true;
        silenceStartedAt = 0;
      } else if (speechDetected) {
        if (!silenceStartedAt) {
          silenceStartedAt = now;
        } else if (now - silenceStartedAt >= SILENCE_MS) {
          stop();
          return;
        }
      } else if (now - startedAt >= NO_SPEECH_TIMEOUT_MS) {
        // Nobody spoke — drop the turn instead of sending silence to the transcriber.
        cancel();
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [stop, cancel]);

  const start = useCallback(async ({ autoStopOnSilence = false }: StartOptions = {}) => {
    if (startingRef.current || mediaRecorderRef.current?.state === "recording") return;
    startingRef.current = true;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      shouldSendRef.current = true;

      mediaRecorder.ondataavailable = (e: BlobEvent) => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const shouldSend = shouldSendRef.current;
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });

        stream.getTracks().forEach((t) => t.stop());
        if (mediaRecorderRef.current === mediaRecorder) mediaRecorderRef.current = null;
        // Covers stops we didn't initiate, e.g. the mic track ending underneath us.
        setIsRecording(false);

        if (shouldSend) onCompleteRef.current(blob);
      };

      mediaRecorder.start();
      setIsRecording(true);

      if (autoStopOnSilence) monitorSilence(stream);
    } catch (error) {
      onErrorRef.current?.(error);
    } finally {
      startingRef.current = false;
    }
  }, [monitorSilence]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      audioContextRef.current?.close().catch(() => {});

      const mediaRecorder = mediaRecorderRef.current;
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        shouldSendRef.current = false;
        mediaRecorder.stop();
      }
    };
  }, []);

  return { isRecording, start, stop, cancel };
}
