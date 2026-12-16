"use client";

import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from "react";

import { X } from "lucide-react";

import { cn } from "../../lib/utils";

// ============================================================
// Modal Types
// ============================================================

export type ModalSize =
  | "sm"
  | "md"
  | "lg"
  | "xl"
  | "2xl";

export interface ModalProps {
  open: boolean;

  onClose: () => void;

  title: string;

  description?: string;

  children: ReactNode;

  footer?: ReactNode;

  icon?: ReactNode;

  size?: ModalSize;

  closeOnBackdrop?: boolean;

  closeOnEscape?: boolean;

  showCloseButton?: boolean;

  className?: string;

  contentClassName?: string;

  placement?: "center" | "right";
}

// ============================================================
// Modal Sizes
// ============================================================

const modalSizes: Record<ModalSize, string> = {
  sm: "max-w-[400px]",
  md: "max-w-[480px]",
  lg: "max-w-[600px]",
  xl: "max-w-[720px]",
  "2xl": "max-w-[860px]",
};

// ============================================================
// Shared Body Scroll Lock
// ============================================================

let scrollLockCount = 0;

let originalOverflow = "";
let originalPaddingRight = "";

function lockBodyScroll(): void {
  if (scrollLockCount === 0) {
    originalOverflow =
      document.body.style.overflow;

    originalPaddingRight =
      document.body.style.paddingRight;

    const scrollbarWidth =
      window.innerWidth -
      document.documentElement.clientWidth;

    const currentPadding = Number.parseFloat(
      window.getComputedStyle(document.body)
        .paddingRight
    );

    document.body.style.overflow = "hidden";

    if (scrollbarWidth > 0) {
      document.body.style.paddingRight =
        `${currentPadding + scrollbarWidth}px`;
    }
  }

  scrollLockCount += 1;
}

function unlockBodyScroll(): void {
  scrollLockCount = Math.max(
    0,
    scrollLockCount - 1
  );

  if (scrollLockCount === 0) {
    document.body.style.overflow =
      originalOverflow;

    document.body.style.paddingRight =
      originalPaddingRight;
  }
}

// ============================================================
// Modal Component
// ============================================================

export function Modal({
  open,
  onClose,

  title,
  description,

  children,
  footer,
  icon,

  size = "md",

  closeOnBackdrop = true,
  closeOnEscape = true,
  showCloseButton = true,

  className,
  contentClassName,

  placement = "center",
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const titleId = useId();

  const descriptionId = useId();

  const isDrawer = placement === "right";

  // ==========================================================
  // Native Dialog & Focus Management
  // ==========================================================

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog || !open) {
      return;
    }

    const previousElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    if (!dialog.open) {
      dialog.showModal();
    }

    lockBodyScroll();

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      unlockBodyScroll();

      if (
        previousElement &&
        previousElement.isConnected
      ) {
        previousElement.focus({
          preventScroll: true,
        });
      }
    };
  }, [open]);

  // ==========================================================
  // Render
  // ==========================================================

  if (!open) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={
        description ? descriptionId : undefined
      }
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();

        if (closeOnEscape) {
          onClose();
        }
      }}
      onClick={(event) => {
        if (
          event.target !== event.currentTarget ||
          !closeOnBackdrop
        ) {
          return;
        }

        const bounds =
          event.currentTarget.getBoundingClientRect();

        const outside =
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom;

        if (outside) {
          onClose();
        }
      }}
      className={cn(
        "fixed border-0 bg-white p-0 text-ink",

        "overflow-hidden",

        "backdrop:bg-slate-950/30",

        "focus:outline-none",

        modalSizes[size],

        isDrawer
          ? [
              "inset-y-0 right-0 left-auto",
              "m-0 ml-auto",
              "h-dvh max-h-dvh w-full",
              "rounded-none",
              "shadow-drawer",
              "animate-fieldpay-drawer",
            ].join(" ")
          : [
              "inset-0 m-auto",
              "max-h-[90dvh]",
              "w-[calc(100%-2rem)]",
              "rounded-2xl",
              "shadow-popover",
              "animate-fieldpay-up",
            ].join(" "),

        className
      )}
    >
      <div
        className={cn(
          "flex min-h-0 flex-col",

          isDrawer
            ? "h-full"
            : "max-h-[90dvh]"
        )}
      >
        {/* Header */}

        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-5 sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            {icon && (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-paytm-light text-paytm-navy">
                {icon}
              </div>
            )}

            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-[17px] font-semibold tracking-[-0.025em] text-ink"
              >
                {title}
              </h2>

              {description && (
                <p
                  id={descriptionId}
                  className="mt-1 text-[13px] leading-5 text-ink-muted"
                >
                  {description}
                </p>
              )}
            </div>
          </div>

          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className={cn(
                "flex h-9 w-9 shrink-0",
                "items-center justify-center",
                "rounded-lg text-ink-muted",
                "transition-colors duration-150",
                "hover:bg-slate-100",
                "hover:text-ink"
              )}
            >
              <X
                size={19}
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        {/* Scrollable Content */}

        <div
          className={cn(
            "fieldpay-scroll",
            "min-h-0 flex-1 overflow-y-auto",
            "overscroll-contain",
            "px-5 py-5 sm:px-6 sm:py-6",
            contentClassName
          )}
        >
          {children}
        </div>

        {/* Footer */}

        {footer && (
          <div
            className={cn(
              "shrink-0 border-t border-line",
              "bg-white px-5 py-4 sm:px-6"
            )}
          >
            <div className="flex flex-wrap items-center justify-end gap-3">
              {footer}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}

export default Modal;