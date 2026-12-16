"use client";

import {
  useRef,
  type ChangeEvent,
} from "react";

import {
  Mic,
  Square,
  Upload,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
} from "lucide-react";

import {
  useAudioRecorder,
} from "../../hooks/useAudioRecorder";

import type {
  AudioEvidence,
} from "../../lib/types";

import {
  MEDIA_CONFIG,
} from "../../lib/constants";

import { cn } from "../../lib/utils";

import { Button } from "./Button";

import { ProgressBar } from "./ProgressBar";

// ============================================================
// Component Types
// ============================================================

export interface AudioRecorderProps {
  mode?: "driver" | "owner";

  onChange: (
    audio: AudioEvidence | null
  ) => void;

  disabled?: boolean;

  compact?: boolean;

  showUpload?: boolean;

  className?: string;
}

// ============================================================
// Time Formatting
// ============================================================

function formatRecordingTime(
  seconds: number
): string {
  const minutes = Math.floor(seconds / 60);

  const remaining = Math.floor(seconds % 60);

  return `${String(minutes).padStart(
    2,
    "0"
  )}:${String(remaining).padStart(2, "0")}`;
}

// ============================================================
// Audio Recorder
// ============================================================

export function AudioRecorder({
  mode = "driver",

  onChange,

  disabled = false,

  compact = false,

  showUpload = true,

  className,
}: AudioRecorderProps) {
  const fileInputRef =
    useRef<HTMLInputElement>(null);

  const maxDuration =
    mode === "driver"
      ? MEDIA_CONFIG.DRIVER_RECORDING_SECONDS
      : MEDIA_CONFIG.OWNER_RECORDING_SECONDS;

  const {
    audio,
    error,

    elapsedSeconds,

    isRecording,
    isProcessing,
    isRequesting,

    startRecording,
    stopRecording,
    uploadAudio,
    clearAudio,
  } = useAudioRecorder({
    maxDuration,

    onComplete: onChange,
  });

  const busy =
    isProcessing || isRequesting;

  // ==========================================================
  // Event Handlers
  // ==========================================================

  function handleStartRecording() {
    if (disabled || busy) {
      return;
    }

    onChange(null);

    void startRecording();
  }

  function handleRemoveAudio() {
    clearAudio();

    onChange(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleFileChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    onChange(null);

    void uploadAudio(file);

    event.target.value = "";
  }

  // ==========================================================
  // Render
  // ==========================================================

  return (
    <div
      className={cn(
        "w-full space-y-3",
        className
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/webm,audio/mp4,audio/mpeg,audio/wav,audio/ogg,audio/aac,.m4a"
        onChange={handleFileChange}
        disabled={disabled || busy || isRecording}
        className="hidden"
        aria-label="Upload audio recording"
      />

      {/* Idle State */}

      {!audio && !isRecording && !busy && (
        <div
          className={cn(
            "flex items-center gap-2",

            !compact && "flex-wrap"
          )}
        >
          <Button
            variant={compact ? "secondary" : "outline"}
            size={compact ? "icon" : "md"}
            disabled={disabled}
            onClick={handleStartRecording}
            aria-label={
              mode === "driver"
                ? "Record voice note"
                : "Record voice command"
            }
            leftIcon={
              <Mic
                size={18}
                strokeWidth={1.8}
              />
            }
            className={cn(
              !compact && "flex-1"
            )}
          >
            {!compact &&
              (
                mode === "driver"
                  ? "Record 5-sec note"
                  : "Record command"
              )}
          </Button>

          {showUpload && (
            <Button
              variant="outline"
              size={compact ? "icon" : "md"}
              disabled={disabled}
              onClick={() =>
                fileInputRef.current?.click()
              }
              aria-label="Upload audio file"
              leftIcon={
                <Upload
                  size={17}
                  strokeWidth={1.8}
                />
              }
            >
              {!compact && "Upload"}
            </Button>
          )}
        </div>
      )}

      {/* Requesting Permission / Processing */}

      {busy && (
        <div
          role="status"
          className={cn(
            "flex items-center gap-2.5",

            "rounded-xl border border-line",

            "bg-slate-50 px-4 py-3"
          )}
        >
          <Loader2
            size={17}
            strokeWidth={2}
            className="animate-spin text-paytm-navy"
          />

          <span className="text-[13px] text-ink-secondary">
            {isRequesting
              ? "Allow microphone access…"
              : "Preparing audio…"}
          </span>
        </div>
      )}

      {/* Active Recording */}

      {isRecording && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="h-2 w-2 animate-pulse rounded-full bg-rose-500"
                aria-hidden="true"
              />

              <span className="text-[13px] font-medium text-rose-700">
                Recording
              </span>

              <span className="data-number text-xs text-rose-600">
                {formatRecordingTime(elapsedSeconds)}
                {" / "}
                {formatRecordingTime(maxDuration)}
              </span>
            </div>

            <button
              type="button"
              onClick={stopRecording}
              aria-label="Stop recording"
              className={cn(
                "flex h-9 w-9 shrink-0",

                "items-center justify-center",

                "rounded-full bg-rose-600",

                "text-white transition-colors",

                "hover:bg-rose-700"
              )}
            >
              <Square
                size={13}
                fill="currentColor"
                strokeWidth={1.5}
              />
            </button>
          </div>

          <ProgressBar
            value={elapsedSeconds}
            max={maxDuration}
            variant="danger"
            size="xs"
            showLabels={false}
            ariaLabel="Recording duration"
            className="mt-3"
            trackClassName="bg-rose-100"
          />
        </div>
      )}

      {/* Completed Recording */}

      {audio && !isRecording && !busy && (
        <div className="rounded-xl border border-line bg-slate-50 p-3.5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2
                size={16}
                strokeWidth={2}
                className="text-verified"
              />

              <span className="text-[13px] font-medium text-ink">
                {mode === "driver"
                  ? "Voice note ready"
                  : "Voice command ready"}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={disabled}
                onClick={handleStartRecording}
                aria-label="Record again"
                title="Record again"
                className={cn(
                  "flex h-8 w-8 items-center justify-center",

                  "rounded-lg text-ink-muted",

                  "transition-colors",

                  "hover:bg-white hover:text-paytm-navy",

                  "disabled:opacity-50"
                )}
              >
                <RotateCcw
                  size={15}
                  strokeWidth={1.8}
                />
              </button>

              <button
                type="button"
                disabled={disabled}
                onClick={handleRemoveAudio}
                aria-label="Remove recording"
                title="Remove recording"
                className={cn(
                  "flex h-8 w-8 items-center justify-center",

                  "rounded-lg text-ink-muted",

                  "transition-colors",

                  "hover:bg-rose-50 hover:text-rose-600",

                  "disabled:opacity-50"
                )}
              >
                <Trash2
                  size={15}
                  strokeWidth={1.8}
                />
              </button>
            </div>
          </div>

          <audio
            controls
            preload="metadata"
            src={audio.dataUrl}
            className="h-10 w-full"
            aria-label="Recorded audio preview"
          >
            Your browser does not support audio playback.
          </audio>

          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] text-ink-muted">
              {audio.durationSeconds !== null
                ? `${audio.durationSeconds.toFixed(1)} seconds`
                : "Audio attached"}
            </span>

            <span className="data-number text-[11px] text-ink-muted">
              {(audio.sizeBytes / 1024).toFixed(1)} KB
            </span>
          </div>
        </div>
      )}

      {/* Error Message */}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5"
        >
          <AlertCircle
            size={15}
            strokeWidth={2}
            className="mt-0.5 shrink-0 text-flagged"
          />

          <p className="text-xs leading-5 text-flagged">
            {error}
          </p>
        </div>
      )}

      {/* Helper Text */}

      {!compact &&
        !audio &&
        !isRecording &&
        !busy &&
        !error && (
          <p className="text-xs leading-5 text-ink-muted">
            {mode === "driver"
              ? "Explain the expense in Hindi, Marathi or English."
              : "Speak naturally in Hindi, Hinglish or English."}
          </p>
        )}
    </div>
  );
}

export default AudioRecorder;