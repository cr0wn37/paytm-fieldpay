import {
  cn,
  formatCurrency,
  getProgressPercentage,
  calculatePercentage,
} from "../../lib/utils";

import type { Money } from "../../lib/types";

// ============================================================
// Progress Bar Types
// ============================================================

export type ProgressVariant =
  | "brand"
  | "navy"
  | "success"
  | "warning"
  | "danger"
  | "neutral"
  | "automatic";

export type ProgressSize =
  | "xs"
  | "sm"
  | "md"
  | "lg";

export interface ProgressBarProps {
  value: number;

  max: number;

  label?: string;

  valueLabel?: string;

  variant?: ProgressVariant;

  size?: ProgressSize;

  showPercentage?: boolean;

  showLabels?: boolean;

  className?: string;

  trackClassName?: string;

  ariaLabel?: string;
}

// ============================================================
// Progress Bar Styles
// ============================================================

const colorStyles: Record<
  Exclude<ProgressVariant, "automatic">,
  string
> = {
  brand: "bg-paytm-cyan",

  navy: "bg-paytm-navy",

  success: "bg-emerald-500",

  warning: "bg-amber-500",

  danger: "bg-rose-500",

  neutral: "bg-slate-400",
};

const sizeStyles: Record<ProgressSize, string> = {
  xs: "h-1",

  sm: "h-1.5",

  md: "h-2",

  lg: "h-2.5",
};

// ============================================================
// Automatic Threshold Colors
// ============================================================

function resolveProgressVariant(
  percentage: number
): Exclude<ProgressVariant, "automatic"> {
  if (percentage >= 90) {
    return "danger";
  }

  if (percentage >= 75) {
    return "warning";
  }

  return "brand";
}

// ============================================================
// Base Progress Bar
// ============================================================

export function ProgressBar({
  value,
  max,

  label,
  valueLabel,

  variant = "brand",

  size = "sm",

  showPercentage = false,

  showLabels = true,

  className,
  trackClassName,

  ariaLabel,
}: ProgressBarProps) {
  const percentage = getProgressPercentage(
    value,
    max
  );

  const actualPercentage = calculatePercentage(
    value,
    max
  );

  const resolvedVariant =
    variant === "automatic"
      ? resolveProgressVariant(percentage)
      : variant;

  const displayValue =
    valueLabel ??
    (
      showPercentage
        ? `${Math.round(actualPercentage)}%`
        : undefined
    );

  return (
    <div className={cn("w-full", className)}>
      {showLabels && (label || displayValue) && (
        <div className="mb-2 flex items-center justify-between gap-3">
          {label && (
            <span className="text-xs font-medium text-ink-muted">
              {label}
            </span>
          )}

          {displayValue && (
            <span className="data-number ml-auto text-xs font-medium text-ink-secondary">
              {displayValue}
            </span>
          )}
        </div>
      )}

      <div
        role="progressbar"
        aria-label={
          ariaLabel ?? label ?? "Progress"
        }
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percentage)}
        aria-valuetext={displayValue}
        className={cn(
          "w-full overflow-hidden rounded-full",

          "bg-slate-100",

          sizeStyles[size],

          trackClassName
        )}
      >
        <div
          className={cn(
            "h-full rounded-full",

            "transition-[width] duration-500 ease-out",

            colorStyles[resolvedVariant]
          )}
          style={{
            width: `${percentage}%`,
          }}
        />
      </div>
    </div>
  );
}

// ============================================================
// Financial Progress Bar
// ============================================================

export interface FinancialProgressBarProps {
  label: string;

  amount: Money;

  limit: Money;

  variant?: ProgressVariant;

  size?: ProgressSize;

  showRemaining?: boolean;

  showPercentage?: boolean;

  className?: string;
}

export function FinancialProgressBar({
  label,
  amount,
  limit,

  variant = "automatic",

  size = "sm",

  showRemaining = false,

  showPercentage = false,

  className,
}: FinancialProgressBarProps) {
  const remaining = Math.max(
    0,
    limit - amount
  );

  const percentage = calculatePercentage(
    amount,
    limit
  );

  const exceeded = amount > limit;

  return (
    <div className={cn("w-full", className)}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-ink-muted">
          {label}
        </span>

        <div className="data-number flex items-center gap-1 text-xs">
          <span
            className={cn(
              "font-semibold",

              exceeded
                ? "text-flagged"
                : "text-ink"
            )}
          >
            {formatCurrency(amount)}
          </span>

          <span className="text-ink-subtle">
            /
          </span>

          <span className="text-ink-muted">
            {formatCurrency(limit)}
          </span>
        </div>
      </div>

      <ProgressBar
        value={amount}
        max={limit}
        variant={variant}
        size={size}
        showLabels={false}
        ariaLabel={label}
        valueLabel={`${formatCurrency(
          amount
        )} of ${formatCurrency(limit)}`}
      />

      {(showRemaining || showPercentage) && (
        <div className="mt-1.5 flex items-center justify-between gap-3">
          {showRemaining && (
            <span
              className={cn(
                "text-[11px]",

                exceeded
                  ? "text-flagged"
                  : "text-ink-muted"
              )}
            >
              {exceeded
                ? `${formatCurrency(
                    amount - limit
                  )} above limit`
                : `${formatCurrency(
                    remaining
                  )} remaining`}
            </span>
          )}

          {showPercentage && (
            <span className="data-number ml-auto text-[11px] text-ink-muted">
              {percentage.toFixed(1)}%
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export default ProgressBar;