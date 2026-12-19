"use client";

import Image from "next/image";

import {
  useEffect,
  useState,
  useMemo,
} from "react";

import {
  Search,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  AlertTriangle,
  CircleAlert,
  MinusCircle,
  ShieldCheck,
  ReceiptText,
  Mic,
  Camera,
  Check,
  Clock3,
  IndianRupee,
  FileCheck2,
  ScanLine,
  ClipboardCheck,
  Truck,
  MapPin,
  Eye,
  ArrowDownRight,
  Filter,
} from "lucide-react";

import {
  useFieldPay,
  useAuditTransactions,
  useSelectedTransaction,
  useOwnerReviews,
} from "../../../hooks/useFieldPay";

import {
  selectAuditTransactions,
  needsOwnerReview,
} from "../../../lib/selectors";

import {
  CATEGORY_LABELS,
  UI_CONFIG,
} from "../../../lib/constants";

import {
  formatCurrency,
  formatShortDate,
  formatTime,
  formatDateTime,
  parseMoney,
  toRupees,
  cn,
} from "../../../lib/utils";

import {
  getReceipt,
  getOdometerImage,
} from "../../../lib/storage";

import type {
  Transaction,
  VerificationBucket,
  VerificationCheckStatus,
  ImageEvidence,
  OwnerResolution,
} from "../../../lib/types";

import {
  Badge,
  VerificationBadge,
  TaxBadge,
  PaymentRailBadge,
} from "../../ui/Badge";

import { Button } from "../../ui/Button";

import { Modal } from "../../ui/Modal";

import {
  Drawer,
  DrawerSection,
  DrawerDetailRow,
  DrawerPanel,
} from "../../ui/Drawer";

// ============================================================
// Audit Configuration
// ============================================================

type AuditFilter = VerificationBucket | "ALL";

const RESOLUTION_LABELS: Record<
  OwnerResolution,
  string
> = {
  PENDING: "Awaiting review",

  AUTO_CLEARED: "Auto-cleared",

  GRACE_PASSED: "Grace passed",

  APPROVED: "Approved",

  CLEARER_PHOTO_REQUESTED: "Photo requested",

  DEDUCTION_SCHEDULED: "Deduction scheduled",

  DEDUCTION_APPLIED: "Deduction applied",

  UNDER_REVIEW: "Under review",

  OVERRIDDEN: "Override cleared",
};

// ============================================================
// Verification Check Indicator
// ============================================================

function CheckIndicator({
  status,
}: {
  status: VerificationCheckStatus;
}) {
  if (status === "PASS") {
    return (
      <CheckCircle2
        size={17}
        strokeWidth={2}
        className="shrink-0 text-emerald-600"
      />
    );
  }

  if (status === "FAIL") {
    return (
      <CircleAlert
        size={17}
        strokeWidth={2}
        className="shrink-0 text-rose-600"
      />
    );
  }

  if (status === "WARNING") {
    return (
      <AlertTriangle
        size={17}
        strokeWidth={2}
        className="shrink-0 text-amber-600"
      />
    );
  }

  return (
    <MinusCircle
      size={17}
      strokeWidth={1.7}
      className="shrink-0 text-slate-400"
    />
  );
}

// ============================================================
// Receipt Evidence Preview
// ============================================================

function EvidencePreview({
  transaction,
}: {
  transaction: Transaction;
}) {
  const [receipt, setReceipt] =
    useState<ImageEvidence | null>(null);

  const [odometer, setOdometer] =
    useState<ImageEvidence | null>(null);

  const [preview, setPreview] =
    useState<ImageEvidence | null>(null);

  const [loading, setLoading] = useState(true);

  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadEvidence() {
      try {
        const receiptKey =
          transaction.evidence?.receiptStorageKey;

        const odometerKey =
          transaction.evidence?.odometerStorageKey;

        const [receiptImage, odometerImage] =
          await Promise.all([
            receiptKey
              ? getReceipt(receiptKey)
              : Promise.resolve(null),

            odometerKey
              ? getOdometerImage(odometerKey)
              : Promise.resolve(null),
          ]);

        if (cancelled) {
          return;
        }

        setReceipt(receiptImage);

        setOdometer(odometerImage);
      } catch {
        if (!cancelled) {
          setFailed(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadEvidence();

    return () => {
      cancelled = true;
    };
  }, [transaction]);

  if (loading) {
    return (
      <div className="flex h-36 items-center justify-center rounded-xl bg-slate-50">
        <span className="text-xs text-ink-muted">
          Loading evidence…
        </span>
      </div>
    );
  }

  return (
    <>
      {receipt ? (
        <button
          type="button"
          onClick={() => setPreview(receipt)}
          className="group relative block h-56 w-full overflow-hidden rounded-xl border border-line bg-slate-50"
        >
          <Image
            src={receipt.dataUrl}
            alt="Submitted expense receipt"
            fill
            unoptimized
            className="object-contain p-3"
          />

          <span className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-xs font-medium text-ink shadow-sm">
            <Eye size={14} />

            View receipt
          </span>
        </button>
      ) : (
        <div className="rounded-xl border border-line bg-slate-50 p-5">
          <div className="flex items-start gap-3">
            <ReceiptText
              size={22}
              className="shrink-0 text-ink-muted"
            />

            <div>
              <p className="text-[13px] font-semibold text-ink">
                {transaction.source === "SEEDED"
                  ? "Historical expense record"
                  : "Receipt unavailable"}
              </p>

              <p className="mt-1 text-xs leading-5 text-ink-muted">
                {failed
                  ? "The stored image could not be retrieved."
                  : transaction.source === "SEEDED"
                    ? "This preloaded demo record includes extracted receipt details and verification history."
                    : "The original image is unavailable in this browser."}
              </p>
            </div>
          </div>
        </div>
      )}

      {odometer && (
        <button
          type="button"
          onClick={() => setPreview(odometer)}
          className="mt-3 flex w-full items-center gap-3 rounded-xl border border-line p-3 text-left hover:bg-slate-50"
        >
          <div className="relative h-12 w-16 overflow-hidden rounded-lg bg-slate-100">
            <Image
              src={odometer.dataUrl}
              alt="Odometer evidence"
              fill
              unoptimized
              className="object-cover"
            />
          </div>

          <div className="flex-1">
            <p className="text-[13px] font-medium">
              Odometer photograph
            </p>

            <p className="text-xs text-ink-muted">
              View supporting evidence
            </p>
          </div>

          <ChevronRight
            size={16}
            className="text-ink-muted"
          />
        </button>
      )}

      <Modal
        open={preview !== null}
        onClose={() => setPreview(null)}
        title="Original evidence"
        size="xl"
      >
        {preview && (
          <div className="relative h-[65dvh] w-full">
            <Image
              src={preview.dataUrl}
              alt="Full receipt preview"
              fill
              unoptimized
              className="object-contain"
            />
          </div>
        )}
      </Modal>
    </>
  );
}

// ============================================================
// Deduction Confirmation
// ============================================================

function DeductionModal({
  transaction,
  onClose,
  onComplete,
}: {
  transaction: Transaction;

  onClose: () => void;

  onComplete: () => void;
}) {
  const {
    createDeduction,
    showToast,
  } = useFieldPay();

  const difference =
    transaction.verification?.amountDifference;

  const suggestedAmount =
    transaction.verification?.extractedAmountPaise !==
      null &&
    transaction.verification
      ?.extractedAmountPaise !== undefined &&
    transaction.verification.extractedAmountPaise <
      transaction.amount &&
    difference
      ? difference
      : 0;

  const [amount, setAmount] = useState(
    suggestedAmount > 0
      ? String(toRupees(suggestedAmount))
      : ""
  );

  const [reason, setReason] = useState(
    transaction.verification?.summary ?? ""
  );

  const deductionAmount =
    parseMoney(amount) ?? 0;

  function confirmDeduction() {
    if (
      deductionAmount <= 0 ||
      deductionAmount > transaction.amount
    ) {
      showToast(
        "ERROR",
        "Invalid adjustment",
        "Enter a positive amount within the original expense."
      );

      return;
    }

    const result = createDeduction(
      transaction.id,

      deductionAmount,

      reason
    );

    if (result.success) {
      onComplete();
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Adjust next Monday's load"
      description="Confirm the adjustment after reviewing the evidence."
      icon={<IndianRupee size={19} />}
      size="md"
      footer={
        <>
          <Button
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>

          <Button
            onClick={confirmDeduction}
            disabled={
              !reason.trim() ||
              deductionAmount <= 0 ||
              deductionAmount > transaction.amount
            }
          >
            Schedule Adjustment
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="rounded-xl bg-slate-50 p-4">
          <DrawerDetailRow
            label="Wallet payment"
            value={formatCurrency(
              transaction.amount
            )}
          />

          <DrawerDetailRow
            label="Receipt amount"
            value={
              transaction.verification
                ?.extractedAmountPaise != null
                ? formatCurrency(
                    transaction.verification
                      .extractedAmountPaise
                  )
                : "Unavailable"
            }
          />

          {difference != null && (
            <DrawerDetailRow
              label="Difference"
              emphasized
              value={formatCurrency(difference)}
            />
          )}
        </div>

        <label className="block">
          <span className="fieldpay-label">
            Adjustment amount (₹)
          </span>

          <input
            type="number"
            min="0.01"
            step="0.01"
            max={toRupees(transaction.amount)}
            value={amount}
            onChange={(event) =>
              setAmount(event.target.value)
            }
            placeholder="Enter adjustment amount"
            className="fieldpay-input"
          />
        </label>

        <label className="block">
          <span className="fieldpay-label">
            Reason
          </span>

          <textarea
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) =>
              setReason(event.target.value)
            }
            className="fieldpay-input"
          />
        </label>

        <DrawerPanel
          variant="warning"
          icon={<AlertTriangle size={17} />}
        >
          This reduces the next simulated wallet load.
          The driver&apos;s current wallet balance remains
          unchanged.
        </DrawerPanel>
      </div>
    </Modal>
  );
}

// ============================================================
// Payment timeline helpers
// ============================================================

function formatTimelineTimestamp(
  timestamp: string | null | undefined
): string {
  if (!timestamp) {
    return "Unavailable";
  }

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "Unavailable";
  }

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(date);
}

function formatProofDuration(
  milliseconds: number
): string {
  if (
    !Number.isFinite(milliseconds) ||
    milliseconds < 0
  ) {
    return "Unavailable";
  }

  const totalMinutes = Math.floor(
    milliseconds / 60000
  );

  if (totalMinutes < 1) {
    return "Less than a minute";
  }

  const hours = Math.floor(
    totalMinutes / 60
  );

  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes} min`;
  }

  if (minutes === 0) {
    return `${hours} hr`;
  }

  return `${hours} hr ${minutes} min`;
}

// ============================================================
// Transaction Investigation Drawer
// ============================================================

function TransactionDrawer() {
  const selected = useSelectedTransaction();

  const {
    selectTransaction,
    resolveTransaction,
  } = useFieldPay();

  const [deductionOpen, setDeductionOpen] =
    useState(false);

  const [ownerNote, setOwnerNote] =
    useState("");

  if (!selected || !selected.verification) {
    return null;
  }

  const {
    transaction,
    verification,
    driver,
    vehicle,
  } = selected;

  const {
    bucket,
    extraction,
    taxAssessment,
    dpdpAudit,
  } = verification;

  const canResolve =
    needsOwnerReview(transaction);

  const isSeeded =
    transaction.source === "SEEDED";

  // ==========================================================
// Payment and verification timeline
// ==========================================================

const proofSubmittedAt =
  transaction.evidence?.submittedAt ?? null;

const paymentRecordedAt =
  transaction.createdAt;

const proofDeadline =
  transaction.proofDeadline;

const submittedMs = proofSubmittedAt
  ? Date.parse(proofSubmittedAt)
  : null;

const recordedMs = Date.parse(
  paymentRecordedAt
);

const deadlineMs = Date.parse(
  proofDeadline
);

const proofDuration =
  submittedMs !== null &&
  Number.isFinite(submittedMs) &&
  Number.isFinite(recordedMs) &&
  submittedMs >= recordedMs
    ? submittedMs - recordedMs
    : null;

const submittedWithinDeadline =
  submittedMs !== null &&
  Number.isFinite(submittedMs) &&
  Number.isFinite(deadlineMs)
    ? submittedMs <= deadlineMs
    : null;

const hasSimulatedPaymentTime =
  !isSeeded &&
  Math.abs(
    Date.parse(
      transaction.transactionTime
    ) - recordedMs
  ) > 60000;

const timelineEvents = [
  {
    label:
      transaction.operatingMode === "SHADOW"
        ? "Expense recorded"
        : "Payment completed",

    timestamp:
      transaction.transactionTime,

    description:
      transaction.operatingMode === "SHADOW"
        ? "Existing expense recorded"
        : transaction.paymentRail === "UPI_QR"
          ? "Wallet-on-UPI QR"
          : "RuPay Prepaid Card",

    completed: true,
  },

  {
    label: "Proof submitted",

    timestamp: proofSubmittedAt,

    description:
      proofDuration !== null
        ? `${formatProofDuration(
            proofDuration
          )} after recording`
        : "Supporting expense evidence",

    completed: Boolean(proofSubmittedAt),
  },

  {
    label: "AI verification completed",

    timestamp:
      verification.verifiedAt,

    description:
      bucket === "GREEN"
        ? "Auto-cleared"
        : bucket === "YELLOW"
          ? "Quick check requested"
          : "Expense flagged for review",

    completed: true,
  },
];

  function closeDrawer() {
    selectTransaction(null);
  }

  function resolve(action: OwnerResolution) {
    const success = resolveTransaction(
      transaction.id,
      action,
      ownerNote
    );

    if (success) {
      closeDrawer();
    }
  }

  return (
    <>
      <Drawer
        open
        onClose={closeDrawer}
        title="Expense investigation"
        description={transaction.id}
        size="lg"
        icon={<ScanLine size={19} />}
        footer={
          canResolve ? (
            <div className="w-full space-y-2">
              {bucket === "YELLOW" && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="secondary"
                      fullWidth
                      leftIcon={
                        <ShieldCheck size={16} />
                      }
                      onClick={() =>
                        resolve("GRACE_PASSED")
                      }
                    >
                      Grace Pass
                    </Button>

                    <Button
                      fullWidth
                      leftIcon={<Check size={16} />}
                      onClick={() =>
                        resolve("APPROVED")
                      }
                    >
                      Approve
                    </Button>
                  </div>

                  <Button
                    fullWidth
                    variant="outline"
                    leftIcon={<Camera size={16} />}
                    onClick={() =>
                      resolve(
                        "CLEARER_PHOTO_REQUESTED"
                      )
                    }
                  >
                    Request Clearer Photo
                  </Button>
                </>
              )}

              {bucket === "RED" && (
                <>
                  <Button
                    fullWidth
                    variant="danger"
                    leftIcon={
                      <ArrowDownRight size={17} />
                    }
                    onClick={() =>
                      setDeductionOpen(true)
                    }
                  >
                    Deduct from Next Monday IMPS Load
                  </Button>

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      fullWidth
                      disabled={
                        transaction.ownerResolution ===
                        "UNDER_REVIEW"
                      }
                      onClick={() =>
                        resolve("UNDER_REVIEW")
                      }
                    >
                      Mark Under Review
                    </Button>

                    <Button
                      fullWidth
                      onClick={() =>
                        resolve("OVERRIDDEN")
                      }
                    >
                      Override & Clear
                    </Button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <Button
              variant="outline"
              onClick={closeDrawer}
            >
              Close
            </Button>
          )
        }
      >
        {/* Payment Summary */}

        <DrawerSection>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] text-ink-muted">
                Wallet payment
              </p>

              <p className="amount mt-1 text-[32px] font-semibold tracking-[-0.04em] text-ink">
                {formatCurrency(transaction.amount)}
              </p>
            </div>

            <VerificationBadge bucket={bucket} />
          </div>

          <h3 className="mt-3 text-base font-semibold text-ink">
            {transaction.merchantName}
          </h3>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <MapPin size={13} />

            {transaction.merchantCity}

            <span>·</span>

            {formatDateTime(
              transaction.transactionTime
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <PaymentRailBadge
              rail={transaction.paymentRail}
            />

            <TaxBadge
              classification={
                taxAssessment.classification
              }
            />

            <Badge
              variant="neutral"
              size="sm"
            >
              {CATEGORY_LABELS[transaction.category]}
            </Badge>

            <Badge
              variant={isSeeded ? "neutral" : "brand"}
              size="sm"
            >
              {isSeeded
                ? "Historical demo"
                : "Live AI"}
            </Badge>
          </div>

          <div className="mt-5">
            <DrawerPanel
              variant={
                bucket === "GREEN"
                  ? "success"
                  : bucket === "YELLOW"
                    ? "warning"
                    : "danger"
              }
              icon={
                bucket === "GREEN"
                  ? <CheckCircle2 size={18} />
                  : <AlertTriangle size={18} />
              }
              title={
                bucket === "GREEN"
                  ? "Expense verified"
                  : bucket === "YELLOW"
                    ? "Quick check recommended"
                    : "Review required"
              }
            >
              {verification.summary}
            </DrawerPanel>
          </div>
        </DrawerSection>

        {/* Driver Details */}

        <DrawerSection
          title="Driver & vehicle"
          icon={<Truck size={16} />}
        >
          <DrawerDetailRow
            label="Driver"
            value={driver?.name ?? "Unknown"}
            emphasized
          />

          <DrawerDetailRow
            label="Vehicle"
            value={vehicle?.vehicleNumber ?? "Unknown"}
          />

          <DrawerDetailRow
            label="Model"
            value={vehicle?.model ?? "Unknown"}
          />

          <DrawerDetailRow
            label="Route"
            value={vehicle?.route ?? "Unknown"}
          />

          <DrawerDetailRow
            label="Owner resolution"
            value={
              RESOLUTION_LABELS[
                transaction.ownerResolution
              ]
            }
          />
        </DrawerSection>

        {/* Payment Timeline */}

<DrawerSection
  title="Payment timeline"
  icon={<Clock3 size={16} />}
  action={
    submittedWithinDeadline !== null ? (
      <Badge
        size="sm"
        variant={
          submittedWithinDeadline
            ? "success"
            : "warning"
        }
      >
        {submittedWithinDeadline
          ? "Within 24 hours"
          : "Submitted late"}
      </Badge>
    ) : undefined
  }
>
  <div className="rounded-xl border border-line bg-white px-4 pt-4 pb-3">
    {timelineEvents.map((event, index) => {
      const isLast =
        index === timelineEvents.length - 1;

      const isVerification = index === 2;

      const dotColor = !event.completed
        ? "bg-slate-300"
        : isVerification && bucket === "RED"
          ? "bg-rose-500"
          : isVerification &&
              bucket === "YELLOW"
            ? "bg-amber-500"
            : "bg-emerald-500";

      const ringColor = !event.completed
        ? "bg-slate-100"
        : isVerification && bucket === "RED"
          ? "bg-rose-50"
          : isVerification &&
              bucket === "YELLOW"
            ? "bg-amber-50"
            : "bg-emerald-50";

      return (
        <div
          key={event.label}
          className="relative flex gap-3.5"
        >
          {!isLast && (
            <div className="absolute top-5 bottom-0 left-[9px] w-px bg-slate-200" />
          )}

          <div
            className={cn(
              "relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
              ringColor
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                dotColor
              )}
            />
          </div>

          <div
            className={cn(
              "min-w-0 flex-1",
              !isLast && "pb-5"
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
              <p className="text-[13px] font-semibold text-ink">
                {event.label}
              </p>

              <p className="text-[11px] font-medium tabular-nums text-ink-secondary">
                {formatTimelineTimestamp(
                  event.timestamp
                )}
              </p>
            </div>

            <p className="mt-1 text-xs leading-5 text-ink-muted">
              {event.description}
            </p>
          </div>
        </div>
      );
    })}

    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
      <span className="text-xs text-ink-muted">
        Proof submission deadline
      </span>

      <span className="text-xs font-medium tabular-nums text-ink-secondary">
        {formatTimelineTimestamp(
          proofDeadline
        )}
      </span>
    </div>

    {hasSimulatedPaymentTime && (
      <p className="mt-3 text-[11px] leading-5 text-ink-muted">
        Payment time is simulated. The 24-hour
        proof window begins when the expense
        is recorded.
      </p>
    )}

    <p className="mt-2 text-[10px] text-ink-subtle">
      All timestamps are in IST (UTC+05:30).
    </p>
  </div>
</DrawerSection>

        {/* Receipt Image */}

        <DrawerSection
          title="Receipt evidence"
          icon={<ReceiptText size={16} />}
          action={
            <Badge
              size="sm"
              variant={
                extraction.legibilityScore >= 70
                  ? "success"
                  : "warning"
              }
            >
              {extraction.legibilityScore}/100 clarity
            </Badge>
          }
        >
          <EvidencePreview
            key={transaction.id}
            transaction={transaction}
          />

          <div className="mt-4">
            <DrawerDetailRow
              label="Extracted merchant"
              value={extraction.vendorName}
            />

            <DrawerDetailRow
              label="Receipt amount"
              value={
                verification.extractedAmountPaise !==
                null
                  ? formatCurrency(
                      verification.extractedAmountPaise
                    )
                  : "Unreadable"
              }
              emphasized
            />

            <DrawerDetailRow
              label="Amount difference"
              value={
                verification.amountDifference !== null
                  ? formatCurrency(
                      verification.amountDifference
                    )
                  : "Unavailable"
              }
            />

            <DrawerDetailRow
              label="Detected category"
              value={
                extraction.category === "other"
                  ? "Other"
                  : CATEGORY_LABELS[
                      extraction.category
                    ]
              }
            />

            {extraction.fuelLitres !== null && (
              <DrawerDetailRow
                label="Fuel quantity"
                value={`${extraction.fuelLitres} L`}
              />
            )}

            {extraction.odometerReading !== null && (
              <DrawerDetailRow
                label="Odometer"
                value={`${extraction.odometerReading.toLocaleString(
                  "en-IN"
                )} km`}
              />
            )}
          </div>
        </DrawerSection>

        {/* AI Interpretation */}

        <DrawerSection
          title="AI evidence interpretation"
          icon={<ScanLine size={16} />}
        >
          <DrawerPanel variant="neutral">
            {extraction.aiSummary}
          </DrawerPanel>

          {verification.modelUsed && (
            <p className="mt-2 text-[11px] text-ink-muted">
              Processed using {verification.modelUsed}
            </p>
          )}
        </DrawerSection>

        {/* Voice Transcript */}

        {(extraction.voiceTranscriptOriginal ||
          extraction.voiceTranscriptEnglish) && (
          <DrawerSection
            title="Driver explanation"
            icon={<Mic size={16} />}
          >
            <div className="space-y-3">
              {extraction.voiceTranscriptOriginal && (
                <div className="rounded-xl border border-line p-4">
                  <p className="mb-2 text-[11px] font-medium tracking-wide text-ink-muted uppercase">
                    Original
                  </p>

                  <p className="text-[13px] leading-6 text-ink">
                    “{extraction.voiceTranscriptOriginal}”
                  </p>
                </div>
              )}

              {extraction.voiceTranscriptEnglish && (
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="mb-2 text-[11px] font-medium tracking-wide text-ink-muted uppercase">
                    English translation
                  </p>

                  <p className="text-[13px] leading-6 text-ink-secondary">
                    {extraction.voiceTranscriptEnglish}
                  </p>
                </div>
              )}
            </div>
          </DrawerSection>
        )}

        {/* Deterministic Checks */}

        <DrawerSection
          title="Verification breakdown"
          description="Individual checks behind the verification result."
          icon={<ClipboardCheck size={16} />}
        >
          <div className="divide-y divide-line rounded-xl border border-line">
            {verification.checks
              .filter(
                (check) =>
                  check.status !== "NOT_APPLICABLE"
              )
              .map((check) => (
                <div
                  key={check.code}
                  className="flex items-start gap-3 p-4"
                >
                  <CheckIndicator
                    status={check.status}
                  />

                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink">
                      {check.label}
                    </p>

                    <p className="mt-1 text-xs leading-5 text-ink-muted">
                      {check.description}
                    </p>
                  </div>
                </div>
              ))}
          </div>

          {!isSeeded && (
            <div className="mt-3 rounded-lg bg-slate-50 p-3">
              <p className="text-[11px] font-medium text-ink-muted">
                SHA-256 receipt fingerprint
              </p>

              <p className="mt-1 font-mono text-[11px] leading-5 break-all text-ink-secondary">
                {verification.receiptHash}
              </p>
            </div>
          )}
        </DrawerSection>

        {/* GST Information */}

        <DrawerSection
          title="Tax assessment"
          icon={<FileCheck2 size={16} />}
        >
          <DrawerDetailRow
            label="Classification"
            value={
              <TaxBadge
                classification={
                  taxAssessment.classification
                }
              />
            }
          />

          <DrawerDetailRow
            label="Supplier GSTIN"
            value={taxAssessment.gstin ?? "Unavailable"}
          />

          <DrawerDetailRow
            label="Taxable amount"
            value={formatCurrency(
              taxAssessment.taxableAmount,
              true
            )}
          />

          <DrawerDetailRow
            label="GST amount"
            value={formatCurrency(
              taxAssessment.gstAmount,
              true
            )}
          />

          <DrawerDetailRow
            label="Potential ITC"
            value={formatCurrency(
              taxAssessment.recoverableItc,
              true
            )}
            emphasized
          />

          <p className="mt-2 text-xs leading-5 text-ink-muted">
            {taxAssessment.reason}
          </p>
        </DrawerSection>

        {/* Privacy Audit */}

        <DrawerSection
          title="Privacy & consent"
          icon={<ShieldCheck size={16} />}
        >
          <DrawerPanel
            variant="success"
            icon={<ShieldCheck size={18} />}
            title={
              dpdpAudit.audioProvided &&
              dpdpAudit.audioPurgedAt
                ? "Application audio discarded"
                : "No raw audio submitted"
            }
          >
            <p>
              Driver consent recorded. No background
              GPS tracking.
            </p>

            {dpdpAudit.audioPurgedAt && (
              <p className="mt-1">
                Audio disposal recorded at{" "}
                {formatDateTime(
                  dpdpAudit.audioPurgedAt
                )}
              </p>
            )}
          </DrawerPanel>

          <DrawerDetailRow
            label="Transaction city"
            value={dpdpAudit.txCityCheck}
          />

          <DrawerDetailRow
            label="Processing source"
            value={
              dpdpAudit.processingSource === "SEEDED"
                ? "Historical demo"
                : "Live AI verification"
            }
          />
        </DrawerSection>

        {/* Owner Resolution History */}

        {transaction.resolutionHistory.length > 0 && (
          <DrawerSection
            title="Resolution history"
            icon={<Clock3 size={16} />}
          >
            <div className="space-y-3">
              {transaction.resolutionHistory.map(
                (record) => (
                  <div
                    key={record.id}
                    className="rounded-xl border border-line p-3.5"
                  >
                    <div className="flex justify-between gap-3">
                      <p className="text-[13px] font-medium text-ink">
                        {
                          RESOLUTION_LABELS[
                            record.action
                          ]
                        }
                      </p>

                      {record.adjustmentAmount !==
                        null && (
                        <span className="amount text-sm font-semibold text-ink">
                          {formatCurrency(
                            record.adjustmentAmount
                          )}
                        </span>
                      )}
                    </div>

                    {record.note && (
                      <p className="mt-1 text-xs leading-5 text-ink-secondary">
                        {record.note}
                      </p>
                    )}

                    <p className="mt-2 text-[11px] text-ink-muted">
                      {formatDateTime(
                        record.resolvedAt
                      )}
                    </p>
                  </div>
                )
              )}
            </div>
          </DrawerSection>
        )}

        {/* Optional Owner Note */}

        {canResolve && (
          <DrawerSection
            title="Owner note"
            description="Optional explanation for your decision."
            showDivider={false}
          >
            <textarea
              value={ownerNote}
              maxLength={500}
              onChange={(event) =>
                setOwnerNote(event.target.value)
              }
              rows={3}
              placeholder="Add a note for the audit record…"
              className="fieldpay-input"
            />
          </DrawerSection>
        )}
      </Drawer>

      {deductionOpen && (
        <DeductionModal
          transaction={transaction}
          onClose={() => setDeductionOpen(false)}
          onComplete={() => {
            setDeductionOpen(false);

            closeDrawer();
          }}
        />
      )}
    </>
  );
}

// ============================================================
// Main AI Audit Tab
// ============================================================

export default function AuditTab() {
  const {
    state,
    ui,
    selectTransaction,
  } = useFieldPay();

  const audit = useAuditTransactions();

  const reviews = useOwnerReviews();

  const [bucket, setBucket] =
    useState<AuditFilter>("ALL");

  const [driverId, setDriverId] =
    useState("ALL");

  const [search, setSearch] = useState("");

  const [unresolvedOnly, setUnresolvedOnly] =
    useState(false);

  const [page, setPage] = useState(1);

  const filters = [
    {
      id: "ALL" as const,
      label: "All",
      count: audit.totalCount,
      dot: "bg-slate-400",
    },
    {
      id: "GREEN" as const,
      label: "Auto-cleared",
      count: audit.greenCount,
      dot: "bg-emerald-500",
    },
    {
      id: "YELLOW" as const,
      label: "Quick check",
      count: audit.yellowCount,
      dot: "bg-amber-500",
    },
    {
      id: "RED" as const,
      label: "Flagged",
      count: audit.redCount,
      dot: "bg-rose-500",
    },
  ];

  const transactions = useMemo(
    () =>
      selectAuditTransactions(state, {
        bucket,
        driverId,
        search,
        unresolvedOnly,
      }),

    [
      state,
      bucket,
      driverId,
      search,
      unresolvedOnly,
    ]
  );

  const pageSize =
    UI_CONFIG.TRANSACTIONS_PER_PAGE;

  const totalPages = Math.max(
    1,
    Math.ceil(transactions.length / pageSize)
  );

  const currentPage = Math.min(
    page,
    totalPages
  );

  const startIndex =
    (currentPage - 1) * pageSize;

  const visibleTransactions =
    transactions.slice(
      startIndex,
      startIndex + pageSize
    );

  function clearFilters() {
    setBucket("ALL");

    setDriverId("ALL");

    setSearch("");

    setUnresolvedOnly(false);

    setPage(1);
  }

  return (
    <>
      <section className="fieldpay-card overflow-hidden">
        {/* Header */}

        <div className="flex flex-wrap items-center justify-between gap-4 px-5 pt-5 sm:px-6 sm:pt-6">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="section-title">
                Expense audit
              </h2>

              <Badge
                variant="neutral"
                size="sm"
              >
                {audit.totalCount} records
              </Badge>
            </div>

            <p className="section-description mt-1">
              Review payment evidence and resolve
              exceptions.
            </p>
          </div>

          <Button
            size="sm"
            variant={
              unresolvedOnly
                ? "primary"
                : "outline"
            }
            leftIcon={<Filter size={14} />}
            onClick={() => {
              setUnresolvedOnly(!unresolvedOnly);

              setPage(1);
            }}
          >
            Needs review ({reviews.totalCount})
          </Button>
        </div>

        {/* Bucket Filters */}

        <div className="hide-scrollbar mt-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:px-6">
          {filters.map((filter) => {
            const active = bucket === filter.id;

            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setBucket(filter.id);

                  setPage(1);
                }}
                className={cn(
                  "flex shrink-0 items-center gap-2",

                  "rounded-full border px-3.5 py-2",

                  "text-xs font-medium",

                  "transition-colors",

                  active
                    ? "border-paytm-navy bg-paytm-navy text-white"
                    : "border-line bg-white text-ink-secondary hover:bg-slate-50"
                )}
              >
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    filter.dot
                  )}
                />

                {filter.label}

                <span
                  className={cn(
                    "data-number text-[11px]",

                    active
                      ? "text-blue-100"
                      : "text-ink-muted"
                  )}
                >
                  {filter.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Driver Filter */}

        <div className="mt-4 flex flex-col gap-3 px-5 pb-5 sm:flex-row sm:px-6">
          <div className="relative flex-1">
            <Search
              size={16}
              strokeWidth={1.8}
              className="absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-subtle"
            />

            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);

                setPage(1);
              }}
              placeholder="Search merchant, driver, vehicle or amount"
              className="fieldpay-input"
              style={{ paddingLeft: 40 }}
            />
          </div>

          <select
            aria-label="Filter expenses by driver"
            value={driverId}
            onChange={(event) => {
              setDriverId(event.target.value);

              setPage(1);
            }}
            className="fieldpay-input sm:max-w-[210px]"
          >
            <option value="ALL">
              All drivers
            </option>

            {state.drivers.map((driver) => (
              <option
                key={driver.id}
                value={driver.id}
              >
                {driver.name}
              </option>
            ))}
          </select>
        </div>

        {/* Transaction Ledger */}

        {visibleTransactions.length > 0 ? (
          <div className="fieldpay-scroll overflow-x-auto border-t border-line">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line bg-slate-50/80">
                  {[
                    "Payment date & time",
                    "Driver & van",
                    "Merchant",
                    "Rail",
                    "Amount",
                    "Tax",
                    "AI status",
                    "",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="whitespace-nowrap px-4 py-3.5 text-[11px] font-semibold tracking-wide text-ink-muted uppercase first:pl-6"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-line">
                {visibleTransactions.map(
                  (transaction) => {
                    const driver =
                      state.drivers.find(
                        (item) =>
                          item.id ===
                          transaction.driverId
                      );

                    const vehicle =
                      state.vehicles.find(
                        (item) =>
                          item.id ===
                          transaction.vehicleId
                      );

                    const verification =
                      transaction.verification;

                    if (!verification) {
                      return null;
                    }

                    const resolved =
                      transaction.ownerResolution !==
                        "PENDING" &&
                      transaction.ownerResolution !==
                        "AUTO_CLEARED";

                    return (
                      <tr
                        key={transaction.id}
                        onClick={() =>
                          selectTransaction(
                            transaction.id
                          )
                        }
                        className="cursor-pointer transition-colors hover:bg-sky-50/40"
                      >
                        <td className="whitespace-nowrap py-4 pr-4 pl-6">
                          <p className="text-[13px] font-medium text-ink">
                            {formatShortDate(
                              transaction.transactionTime
                            )}
                          </p>

                          <p className="mt-1 text-[11px] text-ink-muted">
                            {formatTime(
                              transaction.transactionTime
                            )}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-4 py-4">
                          <p className="text-[13px] font-medium text-ink">
                            {driver?.name}
                          </p>

                          <p className="mt-1 text-[11px] text-ink-muted">
                            {vehicle?.vehicleNumber}
                          </p>
                        </td>

                        <td className="max-w-[200px] px-4 py-4">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();

                              selectTransaction(
                                transaction.id
                              );
                            }}
                            className="block max-w-full truncate text-left text-[13px] font-medium text-ink hover:text-paytm-blue"
                          >
                            {transaction.merchantName}
                          </button>

                          <p className="mt-1 truncate text-[11px] text-ink-muted">
                            {
                              CATEGORY_LABELS[
                                transaction.category
                              ]
                            }
                          </p>
                        </td>

                        <td className="px-4 py-4">
                          <PaymentRailBadge
                            rail={
                              transaction.paymentRail
                            }
                          />
                        </td>

                        <td className="whitespace-nowrap px-4 py-4">
                          <span className="amount text-sm font-semibold text-ink">
                            {formatCurrency(
                              transaction.amount
                            )}
                          </span>
                        </td>

                        <td className="px-4 py-4">
                          <TaxBadge
                            classification={
                              verification
                                .taxAssessment
                                .classification
                            }
                          />
                        </td>

                        <td className="px-4 py-4">
                          <VerificationBadge
                            bucket={
                              verification.bucket
                            }
                            size="sm"
                          />

                          {resolved && (
                            <p className="mt-1 whitespace-nowrap text-[10px] text-ink-muted">
                              {
                                RESOLUTION_LABELS[
                                  transaction.ownerResolution
                                ]
                              }
                            </p>
                          )}
                        </td>

                        <td className="py-4 pr-5">
                          <ChevronRight
                            size={16}
                            className="text-ink-subtle"
                          />
                        </td>
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center border-t border-line px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100">
              <ClipboardCheck
                size={22}
                className="text-ink-muted"
              />
            </div>

            <p className="mt-4 text-sm font-semibold text-ink">
              No matching expenses
            </p>

            <p className="mt-1 text-xs text-ink-muted">
              Try another driver or change the filters.
            </p>

            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={clearFilters}
            >
              Clear filters
            </Button>
          </div>
        )}

        {/* Pagination */}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4 sm:px-6">
          <p className="text-xs text-ink-muted">
            Showing{" "}
            {transactions.length === 0
              ? 0
              : startIndex + 1}
            {"–"}
            {Math.min(
              startIndex + pageSize,
              transactions.length
            )}
            {" "}of {transactions.length} expenses
          </p>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous page"
              disabled={currentPage <= 1}
              onClick={() =>
                setPage(currentPage - 1)
              }
            >
              <ChevronLeft size={16} />
            </Button>

            <span className="px-2 text-xs text-ink-muted">
              {currentPage} / {totalPages}
            </span>

            <Button
              variant="outline"
              size="icon"
              aria-label="Next page"
              disabled={currentPage >= totalPages}
              onClick={() =>
                setPage(currentPage + 1)
              }
            >
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>
      </section>

      {ui.selectedTransactionId && (
        <TransactionDrawer
          key={ui.selectedTransactionId}
        />
      )}
    </>
  );
}