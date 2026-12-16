"use client";

import Image from "next/image";

import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";

import {
  Camera,
  Upload,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ImageIcon,
} from "lucide-react";

import type {
  ImageEvidence,
} from "../../lib/types";

import {
  processImageFile,
  formatFileSize,
} from "../../lib/mediaUtils";

import {
  cn,
  getErrorMessage,
} from "../../lib/utils";

import { Button } from "./Button";

interface FileUploadProps {
  value: ImageEvidence | null;

  onChange: (
    image: ImageEvidence | null
  ) => void;

  label?: string;

  description?: string;

  required?: boolean;

  disabled?: boolean;

  allowCamera?: boolean;

  className?: string;
}

export function FileUpload({
  value,
  onChange,

  label = "Receipt photo",

  description = "JPG, PNG or WebP · Up to 5 MB",

  required = false,

  disabled = false,

  allowCamera = true,

  className,
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const cameraRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(false);

  const [dragging, setDragging] = useState(false);

  const [error, setError] =
    useState<string | null>(null);

  async function handleFile(file: File) {
    if (disabled || loading) {
      return;
    }

    setLoading(true);

    setError(null);

    try {
      const image = await processImageFile(file);

      onChange(image);
    } catch (uploadError) {
      setError(
        getErrorMessage(
          uploadError,
          "Unable to upload image."
        )
      );
    } finally {
      setLoading(false);
    }
  }

  function handleChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (file) {
      void handleFile(file);
    }

    event.target.value = "";
  }

  function handleDrop(
    event: DragEvent<HTMLDivElement>
  ) {
    event.preventDefault();

    setDragging(false);

    const file = event.dataTransfer.files?.[0];

    if (file) {
      void handleFile(file);
    }
  }

  function handleRemove() {
    onChange(null);

    setError(null);
  }

  return (
    <div className={cn("w-full space-y-2", className)}>
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-ink">
          {label}

          {required && (
            <span className="ml-1 text-rose-500">
              *
            </span>
          )}
        </span>

        {!required && (
          <span className="text-xs text-ink-muted">
            Optional
          </span>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleChange}
        disabled={disabled || loading}
        className="hidden"
        aria-label={`Upload ${label}`}
      />

      <input
        ref={cameraRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={handleChange}
        disabled={disabled || loading}
        className="hidden"
        aria-label={`Capture ${label}`}
      />

      {loading ? (
        <div className="flex min-h-36 flex-col items-center justify-center gap-3 rounded-xl border border-line bg-slate-50">
          <Loader2
            size={22}
            className="animate-spin text-paytm-navy"
          />

          <p className="text-xs text-ink-muted">
            Preparing image…
          </p>
        </div>
      ) : value ? (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="relative h-48 w-full bg-slate-50">
            <Image
              src={value.dataUrl}
              alt={`${label} preview`}
              fill
              unoptimized
              className="object-contain p-2"
            />

            <button
              type="button"
              onClick={handleRemove}
              disabled={disabled}
              aria-label="Remove image"
              className={cn(
                "absolute top-2 right-2",

                "flex h-8 w-8 items-center justify-center",

                "rounded-full border border-line",

                "bg-white text-ink-secondary shadow-sm",

                "transition-colors",

                "hover:bg-rose-50 hover:text-rose-600"
              )}
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex items-center gap-3 border-t border-line px-3 py-3">
            <CheckCircle2
              size={17}
              className="shrink-0 text-verified"
            />

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-ink">
                {value.fileName}
              </p>

              <p className="mt-0.5 text-[11px] text-ink-muted">
                {formatFileSize(value.sizeBytes)}
              </p>
            </div>

            <button
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              className="text-xs font-medium text-paytm-blue hover:underline"
            >
              Replace
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(event) => {
            event.preventDefault();

            if (!disabled) {
              setDragging(true);
            }
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={cn(
            "flex flex-col items-center",

            "rounded-xl border border-dashed",

            "px-4 py-5 text-center",

            "transition-colors duration-150",

            dragging
              ? "border-paytm-cyan bg-paytm-light"
              : "border-slate-300 bg-slate-50/70",

            disabled && "opacity-50"
          )}
        >
          <ImageIcon
            size={24}
            strokeWidth={1.6}
            className="mb-2 text-slate-400"
          />

          <p className="text-[13px] font-medium text-ink-secondary">
            Add a clear photo
          </p>

          <p className="mt-1 text-[11px] text-ink-muted">
            {description}
          </p>

          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {allowCamera && (
              <Button
                size="sm"
                variant="secondary"
                disabled={disabled}
                onClick={() =>
                  cameraRef.current?.click()
                }
                leftIcon={
                  <Camera size={16} />
                }
              >
                Camera
              </Button>
            )}

            <Button
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() =>
                inputRef.current?.click()
              }
              leftIcon={
                <Upload size={15} />
              }
            >
              Upload
            </Button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5"
        >
          <AlertCircle
            size={15}
            className="mt-0.5 shrink-0 text-flagged"
          />

          <p className="text-xs leading-5 text-flagged">
            {error}
          </p>
        </div>
      )}
    </div>
  );
}

export default FileUpload;