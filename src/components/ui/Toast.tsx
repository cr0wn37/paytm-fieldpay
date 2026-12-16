"use client";

import {
  CheckCircle2,
  AlertCircle,
  CircleAlert,
  Info,
  X,
  type LucideIcon,
} from "lucide-react";

import type {
  ToastNotification,
  ToastType,
} from "../../lib/types";

import { cn } from "../../lib/utils";

import {
  useFieldPay,
} from "../../hooks/useFieldPay";

// ============================================================
// Toast Configuration
// ============================================================

interface ToastConfiguration {
  icon: LucideIcon;

  iconColor: string;

  iconBackground: string;
}

const toastConfiguration: Record<
  ToastType,
  ToastConfiguration
> = {
  SUCCESS: {
    icon: CheckCircle2,

    iconColor: "text-emerald-600",

    iconBackground: "bg-emerald-50",
  },

  ERROR: {
    icon: CircleAlert,

    iconColor: "text-rose-600",

    iconBackground: "bg-rose-50",
  },

  WARNING: {
    icon: AlertCircle,

    iconColor: "text-amber-600",

    iconBackground: "bg-amber-50",
  },

  INFO: {
    icon: Info,

    iconColor: "text-paytm-blue",

    iconBackground: "bg-paytm-light",
  },
};

// ============================================================
// Individual Toast
// ============================================================

interface ToastProps {
  toast: ToastNotification;

  onDismiss: (id: string) => void;
}

export function Toast({
  toast,
  onDismiss,
}: ToastProps) {
  const config =
    toastConfiguration[toast.type];

  const Icon = config.icon;

  return (
    <div
      role={
        toast.type === "ERROR"
          ? "alert"
          : "status"
      }
      aria-atomic="true"
      className={cn(
        "pointer-events-auto",

        "animate-fieldpay-up",

        "flex w-full items-start gap-3",

        "rounded-xl border border-line",

        "bg-white p-4",

        "shadow-popover"
      )}
    >
      {/* Status Icon */}

      <div
        className={cn(
          "flex h-9 w-9 shrink-0",

          "items-center justify-center",

          "rounded-full",

          config.iconBackground,

          config.iconColor
        )}
      >
        <Icon
          size={19}
          strokeWidth={2}
          aria-hidden="true"
        />
      </div>

      {/* Notification Content */}

      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-[13px] font-semibold leading-5 text-ink">
          {toast.title}
        </p>

        {toast.description && (
          <p className="mt-0.5 text-xs leading-5 break-words text-ink-muted">
            {toast.description}
          </p>
        )}
      </div>

      {/* Dismiss Button */}

      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => onDismiss(toast.id)}
        className={cn(
          "flex h-7 w-7 shrink-0",

          "items-center justify-center",

          "rounded-lg text-ink-subtle",

          "transition-colors duration-150",

          "hover:bg-slate-100",

          "hover:text-ink"
        )}
      >
        <X
          size={16}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

// ============================================================
// Global Toast Container
// ============================================================

export function ToastContainer() {
  const {
    toasts,
    dismissToast,
  } = useFieldPay();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-label="Notifications"
      className={cn(
        "pointer-events-none fixed",

        "z-[100]",

        "bottom-4 left-4 right-4",

        "sm:bottom-6 sm:right-6 sm:left-auto",

        "flex flex-col gap-3",

        "sm:w-[370px]",

        "max-w-[calc(100vw-2rem)]"
      )}
    >
      {toasts.map((toast) => (
        <Toast
          key={toast.id}
          toast={toast}
          onDismiss={dismissToast}
        />
      ))}
    </div>
  );
}

export default ToastContainer;