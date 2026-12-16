"use client";

import type { ReactNode } from "react";

import {
  Modal,
  type ModalSize,
} from "./Modal";

import { cn } from "../../lib/utils";

// ============================================================
// Drawer Types
// ============================================================

export interface DrawerProps {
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
}

// ============================================================
// Drawer Component
// ============================================================

export function Drawer({
  open,
  onClose,

  title,
  description,

  children,
  footer,
  icon,

  size = "lg",

  closeOnBackdrop = true,
  closeOnEscape = true,
  showCloseButton = true,

  className,
  contentClassName,
}: DrawerProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={footer}
      icon={icon}
      size={size}
      placement="right"
      closeOnBackdrop={closeOnBackdrop}
      closeOnEscape={closeOnEscape}
      showCloseButton={showCloseButton}
      className={cn(
        "border-l border-line",
        className
      )}
      contentClassName={contentClassName}
    >
      {children}
    </Modal>
  );
}

// ============================================================
// Drawer Section
// ============================================================

export interface DrawerSectionProps {
  title?: string;

  description?: string;

  children: ReactNode;

  action?: ReactNode;

  icon?: ReactNode;

  className?: string;

  showDivider?: boolean;
}

export function DrawerSection({
  title,
  description,
  children,
  action,
  icon,
  className,
  showDivider = true,
}: DrawerSectionProps) {
  return (
    <section
      className={cn(
        "py-5 first:pt-0 last:pb-0",

        showDivider &&
          "border-b border-line last:border-b-0",

        className
      )}
    >
      {(title || description || action) && (
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            {title && (
              <div className="flex items-center gap-2">
                {icon && (
                  <span className="inline-flex shrink-0 items-center text-ink-muted">
                    {icon}
                  </span>
                )}

                <h3 className="text-sm font-semibold tracking-[-0.015em] text-ink">
                  {title}
                </h3>
              </div>
            )}

            {description && (
              <p className="mt-1 text-[13px] leading-5 text-ink-muted">
                {description}
              </p>
            )}
          </div>

          {action && (
            <div className="shrink-0">
              {action}
            </div>
          )}
        </div>
      )}

      {children}
    </section>
  );
}

// ============================================================
// Drawer Detail Row
// ============================================================

export interface DrawerDetailRowProps {
  label: string;

  value: ReactNode;

  icon?: ReactNode;

  emphasized?: boolean;

  className?: string;
}

export function DrawerDetailRow({
  label,
  value,
  icon,
  emphasized = false,
  className,
}: DrawerDetailRowProps) {
  return (
    <div
      className={cn(
        "flex items-start justify-between",
        "gap-5 py-2.5",
        className
      )}
    >
      <div className="flex shrink-0 items-center gap-2">
        {icon && (
          <span className="inline-flex text-ink-muted">
            {icon}
          </span>
        )}

        <span className="text-[13px] text-ink-muted">
          {label}
        </span>
      </div>

      <div
        className={cn(
          "min-w-0 break-words text-right",
          "text-[13px] text-ink",

          emphasized
            ? "font-semibold"
            : "font-medium"
        )}
      >
        {value}
      </div>
    </div>
  );
}

// ============================================================
// Drawer Information Panel
// ============================================================

export type DrawerPanelVariant =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger";

export interface DrawerPanelProps {
  children: ReactNode;

  variant?: DrawerPanelVariant;

  icon?: ReactNode;

  title?: string;

  className?: string;
}

const panelStyles: Record<
  DrawerPanelVariant,
  string
> = {
  neutral:
    "border-line bg-slate-50 text-ink-secondary",

  info:
    "border-info-border bg-info-bg text-info",

  success:
    "border-verified-border bg-verified-bg text-verified",

  warning:
    "border-review-border bg-review-bg text-review",

  danger:
    "border-flagged-border bg-flagged-bg text-flagged",
};

export function DrawerPanel({
  children,
  variant = "neutral",
  icon,
  title,
  className,
}: DrawerPanelProps) {
  return (
    <div
      className={cn(
        "flex items-start gap-3",
        "rounded-xl border p-4",

        panelStyles[variant],

        className
      )}
    >
      {icon && (
        <div className="mt-0.5 shrink-0">
          {icon}
        </div>
      )}

      <div className="min-w-0 flex-1">
        {title && (
          <h4 className="mb-1 text-[13px] font-semibold">
            {title}
          </h4>
        )}

        <div className="text-[13px] leading-5">
          {children}
        </div>
      </div>
    </div>
  );
}

export default Drawer;