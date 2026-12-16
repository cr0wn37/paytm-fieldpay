"use client";

import {
  forwardRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";

import { Loader2 } from "lucide-react";

import { cn } from "../../lib/utils";

// ============================================================
// Button Types
// ============================================================

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger"
  | "success"
  | "soft";

export type ButtonSize =
  | "xs"
  | "sm"
  | "md"
  | "lg"
  | "icon";

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;

  size?: ButtonSize;

  loading?: boolean;

  loadingText?: string;

  leftIcon?: ReactNode;

  rightIcon?: ReactNode;

  fullWidth?: boolean;
}

// ============================================================
// Button Variants
// ============================================================

const variantStyles: Record<ButtonVariant, string> = {
  primary: [
    "bg-paytm-navy",
    "text-white",
    "border-paytm-navy",

    "hover:bg-paytm-hover",
    "hover:border-paytm-hover",

    "active:bg-[#001744]",
  ].join(" "),

  secondary: [
    "bg-[#EAF8FF]",
    "text-paytm-navy",
    "border-[#D7F0FC]",

    "hover:bg-[#DDF4FF]",
    "hover:border-[#BCE8FA]",

    "active:bg-[#CDEEFF]",
  ].join(" "),

  outline: [
    "bg-white",
    "text-ink",
    "border-line",

    "hover:bg-slate-50",
    "hover:border-line-strong",

    "active:bg-slate-100",
  ].join(" "),

  ghost: [
    "bg-transparent",
    "text-ink-secondary",
    "border-transparent",

    "hover:bg-slate-100",
    "hover:text-ink",

    "active:bg-slate-200",
  ].join(" "),

  danger: [
    "bg-white",
    "text-flagged",
    "border-flagged-border",

    "hover:bg-flagged-bg",
    "hover:border-rose-300",

    "active:bg-rose-100",
  ].join(" "),

  success: [
    "bg-emerald-700",
    "text-white",
    "border-emerald-700",

    "hover:bg-emerald-800",
    "hover:border-emerald-800",

    "active:bg-emerald-900",
  ].join(" "),

  soft: [
    "bg-slate-100",
    "text-ink-secondary",
    "border-transparent",

    "hover:bg-slate-200",
    "hover:text-ink",

    "active:bg-slate-300",
  ].join(" "),
};

// ============================================================
// Button Sizes
// ============================================================

const sizeStyles: Record<ButtonSize, string> = {
  xs: "min-h-8 gap-1.5 rounded-lg px-3 py-1.5 text-xs",

  sm: "min-h-9 gap-2 rounded-lg px-3.5 py-2 text-[13px]",

  md: "min-h-11 gap-2 rounded-[10px] px-4 py-2.5 text-sm",

  lg: "min-h-12 gap-2.5 rounded-xl px-5 py-3 text-[15px]",

  icon: "h-10 w-10 shrink-0 rounded-[10px] p-0",
};

// ============================================================
// Button Component
// ============================================================

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonProps
>(function Button(
  {
    children,

    variant = "primary",
    size = "md",

    type = "button",

    loading = false,
    loadingText,

    disabled = false,

    leftIcon,
    rightIcon,

    fullWidth = false,

    className,

    ...props
  },
  ref
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading}
      className={cn(
        "inline-flex items-center justify-center",

        "border font-medium",

        "whitespace-nowrap select-none",

        "transition-colors duration-150",

        "focus-visible:outline-2",
        "focus-visible:outline-offset-2",
        "focus-visible:outline-paytm-blue",

        "disabled:pointer-events-none",
        "disabled:opacity-50",

        "[&_svg]:shrink-0",

        variantStyles[variant],

        sizeStyles[size],

        fullWidth && "w-full",

        className
      )}
      {...props}
    >
      {loading ? (
        <>
          <Loader2
            size={size === "xs" ? 14 : 17}
            strokeWidth={2}
            className="animate-spin"
            aria-hidden="true"
          />

          {size !== "icon" && (
            <span>
              {loadingText ?? children}
            </span>
          )}
        </>
      ) : (
        <>
          {leftIcon && (
            <span
              className="inline-flex shrink-0 items-center"
              aria-hidden="true"
            >
              {leftIcon}
            </span>
          )}

          {children}

          {rightIcon && (
            <span
              className="inline-flex shrink-0 items-center"
              aria-hidden="true"
            >
              {rightIcon}
            </span>
          )}
        </>
      )}
    </button>
  );
});

Button.displayName = "Button";

export default Button;