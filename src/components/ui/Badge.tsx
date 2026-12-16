import type {
  HTMLAttributes,
  ReactNode,
} from "react";

import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock3,
  CloudOff,
  Loader2,
  ShieldCheck,
  CreditCard,
  QrCode,
  Banknote,
  Smartphone,
  FileCheck2,
  FileMinus2,
  FileQuestion,
  Camera,
} from "lucide-react";

import type {
  VerificationBucket,
  TransactionStatus,
  TaxClassification,
  HistoricalPaymentRail,
  KycStatus,
} from "../../lib/types";

import { cn } from "../../lib/utils";

// ============================================================
// Badge Types
// ============================================================

export type BadgeVariant =
  | "neutral"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "brand"
  | "outline";

export type BadgeSize = "sm" | "md";

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;

  size?: BadgeSize;

  icon?: ReactNode;

  dot?: boolean;
}

// ============================================================
// Badge Styles
// ============================================================

const variantStyles: Record<BadgeVariant, string> = {
  neutral:
    "bg-slate-100 text-slate-600 border-transparent",

  success:
    "bg-verified-bg text-verified border-transparent",

  warning:
    "bg-review-bg text-review border-transparent",

  danger:
    "bg-flagged-bg text-flagged border-transparent",

  info:
    "bg-info-bg text-info border-transparent",

  brand:
    "bg-paytm-light text-paytm-navy border-transparent",

  outline:
    "bg-white text-ink-secondary border-line",
};

const sizeStyles: Record<BadgeSize, string> = {
  sm: "gap-1 px-2 py-0.5 text-[11px]",

  md: "gap-1.5 px-2.5 py-1 text-xs",
};

const dotStyles: Record<BadgeVariant, string> = {
  neutral: "bg-slate-400",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  info: "bg-blue-500",
  brand: "bg-paytm-cyan",
  outline: "bg-slate-400",
};

// ============================================================
// Base Badge
// ============================================================

export function Badge({
  children,

  variant = "neutral",

  size = "md",

  icon,

  dot = false,

  className,

  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center",

        "whitespace-nowrap rounded-full border",

        "font-medium leading-4",

        "[&_svg]:shrink-0",

        variantStyles[variant],

        sizeStyles[size],

        className
      )}
      {...props}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cn(
            "h-1.5 w-1.5 shrink-0 rounded-full",
            dotStyles[variant]
          )}
        />
      )}

      {icon && (
        <span
          className="inline-flex items-center"
          aria-hidden="true"
        >
          {icon}
        </span>
      )}

      {children}
    </span>
  );
}

// ============================================================
// AI Verification Badge
// ============================================================

interface VerificationBadgeProps {
  bucket: VerificationBucket;

  size?: BadgeSize;

  compact?: boolean;

  className?: string;
}

export function VerificationBadge({
  bucket,
  size = "md",
  compact = false,
  className,
}: VerificationBadgeProps) {
  const configuration = {
    GREEN: {
      variant: "success" as const,

      label: "Auto-cleared",

      compactLabel: "Green",

      icon: (
        <CheckCircle2
          size={13}
          strokeWidth={2}
        />
      ),
    },

    YELLOW: {
      variant: "warning" as const,

      label: "Quick check",

      compactLabel: "Yellow",

      icon: (
        <AlertCircle
          size={13}
          strokeWidth={2}
        />
      ),
    },

    RED: {
      variant: "danger" as const,

      label: "Flagged",

      compactLabel: "Red",

      icon: (
        <AlertTriangle
          size={13}
          strokeWidth={2}
        />
      ),
    },
  };

  const config = configuration[bucket];

  return (
    <Badge
      variant={config.variant}
      size={size}
      icon={config.icon}
      className={className}
    >
      {compact
        ? config.compactLabel
        : config.label}
    </Badge>
  );
}

// ============================================================
// Driver Proof Status Badge
// ============================================================

interface ProofStatusBadgeProps {
  status: TransactionStatus;

  size?: BadgeSize;

  className?: string;
}

export function ProofStatusBadge({
  status,
  size = "md",
  className,
}: ProofStatusBadgeProps) {
  const configuration: Record<
    TransactionStatus,
    {
      variant: BadgeVariant;
      label: string;
      icon: ReactNode;
    }
  > = {
    PROOF_PENDING: {
      variant: "warning",
      label: "Proof pending",
      icon: <Clock3 size={13} />,
    },

    QUEUED_OFFLINE: {
      variant: "info",
      label: "Queued offline",
      icon: <CloudOff size={13} />,
    },

    VERIFYING: {
      variant: "brand",
      label: "Verifying",

      icon: (
        <Loader2
          size={13}
          className="animate-spin"
        />
      ),
    },

    VERIFIED: {
      variant: "success",
      label: "Proof processed",
      icon: <CheckCircle2 size={13} />,
    },

    VERIFICATION_FAILED: {
      variant: "danger",
      label: "Retry required",
      icon: <AlertCircle size={13} />,
    },

    PROOF_REQUESTED: {
      variant: "warning",
      label: "Clearer photo requested",
      icon: <Camera size={13} />,
    },

    OVERDUE: {
      variant: "danger",
      label: "Proof overdue",
      icon: <AlertTriangle size={13} />,
    },
  };

  const config = configuration[status];

  return (
    <Badge
      variant={config.variant}
      size={size}
      icon={config.icon}
      className={className}
    >
      {config.label}
    </Badge>
  );
}

// ============================================================
// GST Classification Badge
// ============================================================

interface TaxBadgeProps {
  classification: TaxClassification;

  size?: BadgeSize;

  className?: string;
}

export function TaxBadge({
  classification,
  size = "sm",
  className,
}: TaxBadgeProps) {
  const configuration: Record<
    TaxClassification,
    {
      variant: BadgeVariant;
      label: string;
      icon: ReactNode;
    }
  > = {
    NON_GST: {
      variant: "neutral",
      label: "Non-GST",
      icon: <FileMinus2 size={12} />,
    },

    GST_ELIGIBLE: {
      variant: "info",
      label: "GST ITC",
      icon: <FileCheck2 size={12} />,
    },

    GST_REVIEW: {
      variant: "warning",
      label: "GST review",
      icon: <FileQuestion size={12} />,
    },
  };

  const config = configuration[classification];

  return (
    <Badge
      variant={config.variant}
      size={size}
      icon={config.icon}
      className={className}
    >
      {config.label}
    </Badge>
  );
}

// ============================================================
// Payment Rail Badge
// ============================================================

interface PaymentRailBadgeProps {
  rail: HistoricalPaymentRail;

  size?: BadgeSize;

  className?: string;
}

export function PaymentRailBadge({
  rail,
  size = "sm",
  className,
}: PaymentRailBadgeProps) {
  const configuration: Record<
    HistoricalPaymentRail,
    {
      label: string;
      icon: ReactNode;
    }
  > = {
    UPI_QR: {
      label: "UPI QR",
      icon: <QrCode size={13} />,
    },

    RUPAY_CARD: {
      label: "RuPay",
      icon: <CreditCard size={13} />,
    },

    CASH: {
      label: "Cash",
      icon: <Banknote size={13} />,
    },

    EXTERNAL_UPI: {
      label: "External UPI",
      icon: <Smartphone size={13} />,
    },
  };

  const config = configuration[rail];

  return (
    <Badge
      variant="outline"
      size={size}
      icon={config.icon}
      className={className}
    >
      {config.label}
    </Badge>
  );
}

// ============================================================
// Driver KYC Badge
// ============================================================

interface KycBadgeProps {
  status: KycStatus;

  compact?: boolean;

  size?: BadgeSize;

  className?: string;
}

export function KycBadge({
  status,
  compact = false,
  size = "sm",
  className,
}: KycBadgeProps) {
  const verified =
    status === "FULL_KYC_VERIFIED";

  return (
    <Badge
      variant={verified ? "success" : "warning"}
      size={size}
      className={className}
      icon={
        verified ? (
          <ShieldCheck size={13} />
        ) : (
          <Clock3 size={13} />
        )
      }
    >
      {verified
        ? compact
          ? "KYC verified"
          : "Partner-bank V-CIP verified"
        : "KYC pending"}
    </Badge>
  );
}

export default Badge;