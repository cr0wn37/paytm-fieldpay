"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import type {
  AudioEvidence,
  AudioMimeType,
} from "../lib/types";

import {
  ACCEPTED_AUDIO_TYPES,
  MEDIA_CONFIG,
} from "../lib/constants";

// ============================================================
// Recording Types
// ============================================================

export type RecordingStatus =
  | "idle"
  | "requesting"
  | "recording"
  | "processing"
  | "completed"
  | "error";

export interface AudioRecorderOptions {
  maxDuration?: number;

  onComplete?: (audio: AudioEvidence) => void;
}

// ============================================================
// Supported Recording Formats
// ============================================================

function getSupportedMimeType(): string | null {
  if (typeof MediaRecorder === "undefined") {
    return null;
  }

  const formats = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];

  return (
    formats.find((format) =>
      MediaRecorder.isTypeSupported(format)
    ) ?? null
  );
}

// ============================================================
// Audio MIME Normalization
// ============================================================

function normalizeAudioMimeType(
  mimeType: string
): AudioMimeType {
  const normalized = mimeType
    .split(";")[0]
    .trim()
    .toLowerCase();

  if (
    normalized === "audio/x-wav" ||
    normalized === "audio/wave"
  ) {
    return "audio/wav";
  }

  if (normalized === "audio/x-m4a") {
    return "audio/mp4";
  }

  if (
    ACCEPTED_AUDIO_TYPES.some(
      (type) => type === normalized
    )
  ) {
    return normalized as AudioMimeType;
  }

  throw new Error(
    "Unsupported audio format. Use MP3, WAV, WebM or M4A."
  );
}

// ============================================================
// Convert Audio Blob to Base64
// ============================================================

function audioToDataUrl(
  blob: Blob
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(
          new Error("Unable to process audio.")
        );

        return;
      }

      resolve(reader.result);
    };

    reader.onerror = () => {
      reject(
        new Error("Unable to read audio file.")
      );
    };

    reader.readAsDataURL(blob);
  });
}

// ============================================================
// Read Uploaded Audio Duration
// ============================================================

function getAudioDuration(
  file: File
): Promise<number | null> {
  return new Promise((resolve) => {
    const audio = document.createElement("audio");

    const url = URL.createObjectURL(file);

    let finished = false;

    const finish = (duration: number | null) => {
      if (finished) {
        return;
      }

      finished = true;

      window.clearTimeout(timeout);

      audio.removeAttribute("src");

      URL.revokeObjectURL(url);

      resolve(duration);
    };

    const timeout = window.setTimeout(() => {
      finish(null);
    }, 5000);

    audio.preload = "metadata";

    audio.onloadedmetadata = () => {
      finish(
        Number.isFinite(audio.duration)
          ? audio.duration
          : null
      );
    };

    audio.onerror = () => {
      finish(null);
    };

    audio.src = url;
  });
}

// ============================================================
// Microphone Error Messages
// ============================================================

function getMicrophoneError(
  error: unknown
): string {
  if (error instanceof DOMException) {
    switch (error.name) {
      case "NotAllowedError":
        return "Microphone access denied. Allow microphone access or upload an audio file.";

      case "NotFoundError":
        return "No microphone detected. Upload an audio file or use text.";

      case "NotReadableError":
        return "Your microphone is currently unavailable.";

      case "SecurityError":
        return "Microphone access requires HTTPS or localhost.";

      default:
        return "Unable to access the microphone.";
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Unable to record audio.";
}

// ============================================================
// Audio Recorder Hook
// ============================================================

export function useAudioRecorder({
  maxDuration = MEDIA_CONFIG.DRIVER_RECORDING_SECONDS,
  onComplete,
}: AudioRecorderOptions = {}) {
  const [status, setStatus] =
    useState<RecordingStatus>("idle");

  const [audio, setAudio] =
    useState<AudioEvidence | null>(null);

  const [elapsedSeconds, setElapsedSeconds] =
    useState(0);

  const [error, setError] =
    useState<string | null>(null);

  const recorderRef =
    useRef<MediaRecorder | null>(null);

  const streamRef =
    useRef<MediaStream | null>(null);

  const chunksRef = useRef<Blob[]>([]);

  const timerRef =
    useRef<ReturnType<typeof setInterval> | null>(
      null
    );

  const timeoutRef =
    useRef<ReturnType<typeof setTimeout> | null>(
      null
    );

  const startTimeRef = useRef(0);

  const sessionRef = useRef(0);

  const busyRef = useRef(false);

  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // ==========================================================
  // Timer Cleanup
  // ==========================================================

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);

      timerRef.current = null;
    }

    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);

      timeoutRef.current = null;
    }
  }, []);

  // ==========================================================
  // Release Microphone
  // ==========================================================

  const releaseMicrophone = useCallback(() => {
    streamRef.current?.getTracks().forEach(
      (track) => track.stop()
    );

    streamRef.current = null;
  }, []);

  // ==========================================================
  // Cancel Active Recording
  // ==========================================================

  const cancelRecording = useCallback(() => {
    sessionRef.current += 1;

    clearTimers();

    const recorder = recorderRef.current;

    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;

      if (recorder.state !== "inactive") {
        recorder.stop();
      }
    }

    recorderRef.current = null;

    releaseMicrophone();

    chunksRef.current = [];

    busyRef.current = false;
  }, [clearTimers, releaseMicrophone]);

  // ==========================================================
  // Stop Recording
  // ==========================================================

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;

    if (
      !recorder ||
      recorder.state !== "recording"
    ) {
      return;
    }

    clearTimers();

    setStatus("processing");

    recorder.stop();
  }, [clearTimers]);

  // ==========================================================
  // Start Microphone Recording
  // ==========================================================

  const startRecording = useCallback(async () => {
    if (busyRef.current) {
      return;
    }

    busyRef.current = true;

    const session = ++sessionRef.current;

    setError(null);

    setAudio(null);

    setElapsedSeconds(0);

    setStatus("requesting");

    try {
      if (
        !navigator.mediaDevices?.getUserMedia
      ) {
        throw new Error(
          "Microphone recording is unavailable. Use audio upload or text."
        );
      }

      const mimeType = getSupportedMimeType();

      if (!mimeType) {
        throw new Error(
          "Recording is unsupported in this browser. Upload audio instead."
        );
      }

      const stream =
        await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

      if (session !== sessionRef.current) {
        stream.getTracks().forEach(
          (track) => track.stop()
        );

        return;
      }

      streamRef.current = stream;

      const recorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 64000,
      });

      recorderRef.current = recorder;

      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (
          session === sessionRef.current &&
          event.data.size > 0
        ) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        if (session !== sessionRef.current) {
          return;
        }

        cancelRecording();

        setStatus("error");

        setError(
          "Recording failed. Please try again."
        );
      };

      recorder.onstop = async () => {
        if (session !== sessionRef.current) {
          return;
        }

        clearTimers();

        releaseMicrophone();

        recorderRef.current = null;

        setStatus("processing");

        try {
          const duration = Math.min(
            maxDuration,
            Math.max(
              0,
              (Date.now() - startTimeRef.current) /
                1000
            )
          );

          const normalizedMimeType =
            normalizeAudioMimeType(
              recorder.mimeType || mimeType
            );

          const blob = new Blob(
            chunksRef.current,
            {
              type: normalizedMimeType,
            }
          );

          chunksRef.current = [];

          if (blob.size === 0) {
            throw new Error(
              "Recording is empty. Please try again."
            );
          }

          if (
            blob.size > MEDIA_CONFIG.MAX_AUDIO_BYTES
          ) {
            throw new Error(
              "Recording exceeds the 2 MB limit."
            );
          }

          const dataUrl =
            await audioToDataUrl(blob);

          if (session !== sessionRef.current) {
            return;
          }

          const evidence: AudioEvidence = {
            dataUrl,

            mimeType: normalizedMimeType,

            durationSeconds: Number(
              duration.toFixed(1)
            ),

            sizeBytes: blob.size,
          };

          setAudio(evidence);

          setElapsedSeconds(
            Math.ceil(duration)
          );

          setStatus("completed");

          onCompleteRef.current?.(evidence);
        } catch (recordingError) {
          if (session !== sessionRef.current) {
            return;
          }

          setStatus("error");

          setError(
            getMicrophoneError(recordingError)
          );
        } finally {
          if (session === sessionRef.current) {
            busyRef.current = false;
          }
        }
      };

      recorder.start();

      startTimeRef.current = Date.now();

      setStatus("recording");

      timerRef.current = setInterval(() => {
        const elapsed = Math.floor(
          (Date.now() - startTimeRef.current) /
            1000
        );

        setElapsedSeconds(
          Math.min(elapsed, maxDuration)
        );
      }, 200);

      timeoutRef.current = setTimeout(() => {
        stopRecording();
      }, maxDuration * 1000);
    } catch (recordingError) {
      if (session !== sessionRef.current) {
        return;
      }

      cancelRecording();

      setStatus("error");

      setError(
        getMicrophoneError(recordingError)
      );
    }
  }, [
    maxDuration,
    clearTimers,
    releaseMicrophone,
    stopRecording,
    cancelRecording,
  ]);

  // ==========================================================
  // Upload Existing Audio
  // ==========================================================

  const uploadAudio = useCallback(
    async (file: File) => {
      if (busyRef.current) {
        return;
      }

      busyRef.current = true;

      const session = ++sessionRef.current;

      setError(null);

      setAudio(null);

      setStatus("processing");

      try {
        if (
          file.size <= 0 ||
          file.size > MEDIA_CONFIG.MAX_AUDIO_BYTES
        ) {
          throw new Error(
            "Select an audio file smaller than 2 MB."
          );
        }

        const mimeType =
          normalizeAudioMimeType(file.type);

        const duration =
          await getAudioDuration(file);

        if (
          duration !== null &&
          duration > maxDuration + 0.5
        ) {
          throw new Error(
            `Audio must be ${maxDuration} seconds or shorter.`
          );
        }

        const normalizedBlob = new Blob(
          [file],
          { type: mimeType }
        );

        const dataUrl =
          await audioToDataUrl(normalizedBlob);

        if (session !== sessionRef.current) {
          return;
        }

        const evidence: AudioEvidence = {
          dataUrl,
          mimeType,

          durationSeconds:
            duration === null
              ? null
              : Number(duration.toFixed(1)),

          sizeBytes: file.size,
        };

        setAudio(evidence);

        setElapsedSeconds(
          Math.ceil(duration ?? 0)
        );

        setStatus("completed");

        onCompleteRef.current?.(evidence);
      } catch (uploadError) {
        if (session !== sessionRef.current) {
          return;
        }

        setStatus("error");

        setError(
          getMicrophoneError(uploadError)
        );
      } finally {
        if (session === sessionRef.current) {
          busyRef.current = false;
        }
      }
    },
    [maxDuration]
  );

  // ==========================================================
  // Clear Recording
  // ==========================================================

  const clearAudio = useCallback(() => {
    cancelRecording();

    setAudio(null);

    setElapsedSeconds(0);

    setError(null);

    setStatus("idle");
  }, [cancelRecording]);

  // ==========================================================
  // Component Unmount Cleanup
  // ==========================================================

  useEffect(() => {
    return () => {
      cancelRecording();
    };
  }, [cancelRecording]);

  return {
    audio,

    status,

    error,

    elapsedSeconds,

    remainingSeconds: Math.max(
      0,
      maxDuration - elapsedSeconds
    ),

    progress:
      maxDuration > 0
        ? Math.min(
            100,
            (elapsedSeconds / maxDuration) * 100
          )
        : 0,

    isRecording: status === "recording",

    isRequesting: status === "requesting",

    isProcessing: status === "processing",

    hasRecording: audio !== null,

    startRecording,

    stopRecording,

    uploadAudio,

    clearAudio,
  };
}