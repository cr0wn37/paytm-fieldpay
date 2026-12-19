"use client";

import {
  useState,
  useLayoutEffect,
} from "react";

import {
  UserMinus,
  ShieldCheck,
  LockKeyhole,
  AlertTriangle,
  CheckCircle2,
  Landmark,
  ArrowDown,
  Clock3,
  CreditCard,
  QrCode,
  ReceiptText,
  Check,
  Wallet,
  FileWarning,
} from "lucide-react";

import type {
  Driver,
} from "../../lib/types";

import {
  useFieldPay,
} from "../../hooks/useFieldPay";

import {
  getDriverLifecycleStatus,
  previewDriverOffboarding,
} from "../../lib/driverLifecycleEngine";

import {
  formatCurrency,
  formatDateTime,
  cn,
} from "../../lib/utils";

import { Button } from "../ui/Button";

import { Modal } from "../ui/Modal";

// ============================================================
// Offboarding Reasons
// ============================================================

const OFFBOARDING_REASONS = [
  "Driver left employment",
  "Contract completed",
  "Driver reassigned",
  "Temporary staff engagement ended",
  "Policy violation",
  "Other",
];

// ============================================================
// Driver Offboarding Actions
// ============================================================

export function DriverOffboardingActions({
  driver,
}: {
  driver: Driver;
}) {
  const [open, setOpen] = useState(false);

  const [receiptOpen, setReceiptOpen] =
    useState(false);

  const status =
    getDriverLifecycleStatus(driver);

  const recall =
    driver.lifecycle?.recallHistory.find(
      (item) => item.status === "PENDING"
    );

  // ============================================================
// Copilot → Driver offboarding review
// ============================================================

useLayoutEffect(() => {
  function handleCopilotReview(
    event: Event
  ) {
    if (!(event instanceof CustomEvent)) {
      return;
    }

    const detail = event.detail;

    if (
      detail?.action !== "REVIEW_OFFBOARDING"
    ) {
      return;
    }

    // Only respond to the requested driver.

    if (detail.driverId !== driver.id) {
      return;
    }

    if (
      status !== "ACTIVE" &&
      status !== "FROZEN"
    ) {
      return;
    }

    event.preventDefault();

    // Open the existing review workflow.
    // No wallet freeze or recall is executed.

    setOpen(true);
  }

  window.addEventListener(
    "fieldpay:copilot-review",
    handleCopilotReview
  );

  return () => {
    window.removeEventListener(
      "fieldpay:copilot-review",
      handleCopilotReview
    );
  };
}, [driver.id, status]);

  // ----------------------------------------------------------
  // Offboarded Driver
  // ----------------------------------------------------------

  if (status === "OFFBOARDED") {
    return (
      <>
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              size={17}
              className="mt-0.5 shrink-0 text-emerald-600"
            />

            <div>
              <p className="text-[13px] font-semibold text-ink">
                Offboarding complete
              </p>

              <p className="mt-1 text-xs leading-5 text-ink-muted">
                Wallet access disabled. Historical
                expenses and audit records retained.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setReceiptOpen(true)}
            className="mt-3 flex items-center gap-1.5 text-xs font-medium text-paytm-navy hover:underline"
          >
            <ReceiptText size={14} />

            View offboarding receipt
          </button>
        </div>

        {receiptOpen && (
          <OffboardingReceipt
            driver={driver}
            onClose={() => setReceiptOpen(false)}
          />
        )}
      </>
    );
  }

  // ----------------------------------------------------------
  // Recall Pending
  // ----------------------------------------------------------

  if (status === "RECALL_PENDING") {
    return (
      <>
        <div className="mt-4 rounded-xl border border-sky-100 bg-[#F5FBFF] p-4">
          <div className="flex items-start gap-2.5">
            <Clock3
              size={17}
              className="mt-0.5 shrink-0 text-paytm-navy"
            />

            <div>
              <p className="text-[13px] font-semibold text-paytm-navy">
                Balance recall in progress
              </p>

              <p className="mt-1 text-xs leading-5 text-ink-secondary">
                {formatCurrency(
                  recall?.amount ?? 0
                )}
                {" "}pending settlement to{" "}
                {recall?.destinationBankName}
                {" "}
                {recall?.destinationMaskedAccount}.
              </p>
            </div>
          </div>

          <Button
            fullWidth
            size="sm"
            className="mt-4"
            leftIcon={<Landmark size={16} />}
            onClick={() => setOpen(true)}
          >
            View recall status
          </Button>
        </div>

        {open && (
          <RecallSettlementModal
            driver={driver}
            onClose={() => setOpen(false)}
          />
        )}
      </>
    );
  }

  // ----------------------------------------------------------
  // Active, Pending or Frozen Driver
  // ----------------------------------------------------------

  return (
    <>
      <div className="mt-4 border-t border-line pt-3">
        {status === "FROZEN" ? (
          <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3.5">
            <div className="flex items-start gap-2">
              <LockKeyhole
                size={16}
                className="mt-0.5 shrink-0 text-amber-700"
              />

              <div>
                <p className="text-xs font-semibold text-amber-900">
                  Wallet frozen
                </p>

                <p className="mt-1 text-xs leading-5 text-amber-800">
                  Both payment rails are disabled.
                  Complete the remaining exit steps.
                </p>
              </div>
            </div>

            <Button
              fullWidth
              size="sm"
              variant="outline"
              className="mt-3"
              onClick={() => setOpen(true)}
            >
              Continue offboarding
            </Button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex items-center gap-1.5 rounded-lg px-1 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:text-rose-800"
          >
            <UserMinus size={15} />

            Offboard driver
          </button>
        )}
      </div>

      {open && (
        <OffboardingModal
          driver={driver}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

// ============================================================
// Progress Indicator
// ============================================================

function OffboardingProgress({
  step,
}: {
  step: number;
}) {
  const steps = [
    "Freeze wallet",
    "Review flags",
    "Recall funds",
  ];

  return (
    <div className="flex items-start">
      {steps.map((label, index) => {
        const number = index + 1;

        const completed = number < step;

        const active = number === step;

        return (
          <div
            key={label}
            className="relative flex flex-1 flex-col items-center"
          >
            {index > 0 && (
              <div
                className={cn(
                  "absolute top-4 right-1/2 h-[2px] w-full",

                  number <= step
                    ? "bg-paytm-cyan"
                    : "bg-slate-200"
                )}
              />
            )}

            <div
              className={cn(
                "relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold",

                completed
                  ? "bg-emerald-600 text-white"
                  : active
                    ? "bg-paytm-navy text-white"
                    : "bg-slate-100 text-slate-500"
              )}
            >
              {completed ? (
                <Check size={15} />
              ) : (
                number
              )}
            </div>

            <p
              className={cn(
                "mt-2 text-center text-[11px] font-medium",

                active
                  ? "text-paytm-navy"
                  : "text-ink-muted"
              )}
            >
              {label}
            </p>
          </div>
        );
      })}
    </div>
  );
}

// ============================================================
// Summary Row
// ============================================================

function SummaryRow({
  label,
  value,
  warning = false,
}: {
  label: string;
  value: string;
  warning?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span className="text-[13px] text-ink-secondary">
        {label}
      </span>

      <span
        className={cn(
          "amount text-right text-[13px] font-semibold",

          warning
            ? "text-amber-700"
            : "text-ink"
        )}
      >
        {value}
      </span>
    </div>
  );
}

// ============================================================
// Three-Step Offboarding Modal
// ============================================================

function OffboardingModal({
  driver,
  onClose,
}: {
  driver: Driver;
  onClose: () => void;
}) {
  const {
    state,
    freezeDriver,
    offboardDriver,
  } = useFieldPay();

  const status =
    getDriverLifecycleStatus(driver);

  const [step, setStep] = useState(
    status === "FROZEN" ? 2 : 1
  );

  const [reason, setReason] = useState("");

  const [
    acknowledged,
    setAcknowledged,
  ] = useState(false);

  const [error, setError] = useState("");

  const preview = previewDriverOffboarding(
    state,
    driver.id
  );

  if (!preview) {
    return null;
  }

  const hasOutstandingItems =
    preview.unresolvedRedFlags > 0 ||
    preview.unresolvedYellowFlags > 0 ||
    preview.pendingProofs > 0 ||
    preview.pendingDeductions > 0;

  const shadowMode =
    state.operatingMode === "SHADOW";

  const noBalance =
    preview.walletBalance === 0;

  function handleFreeze() {
    if (!reason.trim()) {
      setError(
        "Select an offboarding reason."
      );

      return;
    }

    const result = freezeDriver(driver.id);

    if (!result.success) {
      setError(result.message);
      return;
    }

    setError("");

    setStep(2);
  }

  function handleReview() {
    if (!reason.trim()) {
      setError(
        "Select an offboarding reason."
      );

      return;
    }

    if (
      hasOutstandingItems &&
      !acknowledged
    ) {
      setError(
        "Acknowledge the outstanding items before continuing."
      );

      return;
    }

    setError("");

    setStep(3);
  }

  function handleRecall() {
    const result = offboardDriver({
      driverId: driver.id,

      reason,

      acknowledgePendingFlags:
        acknowledged,
    });

    if (!result.success) {
      setError(result.message);
      return;
    }

    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Offboard driver"
      description="Secure the wallet, review expenses and recover unused corporate funds."
      icon={<UserMinus size={20} />}
      size="lg"
      footer={
        <>
          <Button
            variant="outline"
            onClick={() => {
              if (step === 3) {
                setStep(2);
                setError("");
                return;
              }

              onClose();
            }}
          >
            {step === 1
              ? "Cancel"
              : step === 2
                ? "Finish later"
                : "Back"}
          </Button>

          {step === 1 && (
            <Button
              variant="danger"
              disabled={!reason}
              leftIcon={
                <LockKeyhole size={16} />
              }
              onClick={handleFreeze}
            >
              Freeze Wallet
            </Button>
          )}

          {step === 2 && (
            <Button
              disabled={
                !reason ||
                (
                  hasOutstandingItems &&
                  !acknowledged
                )
              }
              onClick={handleReview}
            >
              Continue
            </Button>
          )}

          {step === 3 && (
            <Button
              disabled={
                !preview.canRecall ||
                (shadowMode && !noBalance)
              }
              leftIcon={<Landmark size={16} />}
              onClick={handleRecall}
            >
              {noBalance
                ? "Confirm offboarding"
                : `Recall ${formatCurrency(
                    preview.recallableAmount
                  )}`}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        <OffboardingProgress step={step} />

        {/* Driver Summary */}

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-slate-50 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EAF2FC] text-sm font-semibold text-paytm-navy">
              {driver.initials}
            </div>

            <div>
              <p className="text-sm font-semibold text-ink">
                {driver.name}
              </p>

              <p className="mt-1 text-xs text-ink-muted">
                {preview.vehicleNumber}
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className="text-xs text-ink-muted">
              Wallet balance
            </p>

            <p className="amount mt-1 text-xl font-semibold text-paytm-navy">
              {formatCurrency(
                preview.walletBalance
              )}
            </p>
          </div>
        </div>

        {/* Step 1: Freeze */}

        {step === 1 && (
          <div className="space-y-5">
            <label className="block">
              <span className="fieldpay-label">
                Reason for offboarding
              </span>

              <select
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setError("");
                }}
                className="fieldpay-input"
              >
                <option value="">
                  Select a reason
                </option>

                {OFFBOARDING_REASONS.map(
                  (item) => (
                    <option
                      key={item}
                      value={item}
                    >
                      {item}
                    </option>
                  )
                )}
              </select>
            </label>

            <div>
              <h3 className="mb-3 text-sm font-semibold text-ink">
                Payment access to be disabled
              </h3>

              <div className="divide-y divide-line rounded-xl border border-line">
                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="flex items-center gap-3">
                    <QrCode
                      size={19}
                      className="text-ink-secondary"
                    />

                    <span className="text-[13px] font-medium text-ink">
                      Wallet-on-UPI QR
                    </span>
                  </div>

                  <span className="text-xs font-medium text-rose-600">
                    Disable
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="flex items-center gap-3">
                    <CreditCard
                      size={19}
                      className="text-ink-secondary"
                    />

                    <div>
                      <p className="text-[13px] font-medium text-ink">
                        RuPay Prepaid Card
                      </p>

                      <p className="mt-1 text-[11px] text-ink-muted">
                        {driver.wallet.maskedCardNumber}
                      </p>
                    </div>
                  </div>

                  <span className="text-xs font-medium text-rose-600">
                    Disable
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="flex items-center gap-3">
                    <Landmark
                      size={19}
                      className="text-ink-secondary"
                    />

                    <span className="text-[13px] font-medium text-ink">
                      Future Monday funding
                    </span>
                  </div>

                  <span className="text-xs font-medium text-rose-600">
                    Stop
                  </span>
                </div>
              </div>
            </div>

            {preview.pendingEmergencyRequests >
              0 && (
              <div className="rounded-xl border border-amber-100 bg-amber-50 p-3.5 text-xs leading-5 text-amber-800">
                {preview.pendingEmergencyRequests}
                {" "}pending or approved emergency
                requests will expire immediately.
              </div>
            )}

            <div className="flex items-start gap-2.5 rounded-xl border border-rose-100 bg-rose-50 p-4">
              <AlertTriangle
                size={17}
                className="mt-0.5 shrink-0 text-rose-600"
              />

              <div>
                <p className="text-[13px] font-semibold text-rose-800">
                  Wallet access stops immediately
                </p>

                <p className="mt-1 text-xs leading-5 text-rose-700">
                  Once frozen, this wallet cannot
                  make payments or receive scheduled
                  funding. Closing the next step
                  will leave the wallet frozen.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <ShieldCheck
                size={15}
                className="mt-0.5 shrink-0 text-emerald-600"
              />

              <p className="text-xs leading-5 text-ink-muted">
                Existing transactions, receipts,
                GST records and audit history
                will remain available.
              </p>
            </div>
          </div>
        )}

        {/* Step 2: Outstanding Items */}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50 p-3.5">
              <CheckCircle2
                size={17}
                className="mt-0.5 shrink-0 text-emerald-600"
              />

              <div>
                <p className="text-[13px] font-semibold text-emerald-800">
                  Wallet successfully frozen
                </p>

                <p className="mt-1 text-xs leading-5 text-emerald-700">
                  UPI QR, RuPay card and future
                  wallet funding are disabled.
                </p>
              </div>
            </div>

            <label className="block">
              <span className="fieldpay-label">
                Offboarding reason
              </span>

              <select
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setError("");
                }}
                className="fieldpay-input"
              >
                <option value="">
                  Select a reason
                </option>

                {OFFBOARDING_REASONS.map(
                  (item) => (
                    <option
                      key={item}
                      value={item}
                    >
                      {item}
                    </option>
                  )
                )}
              </select>
            </label>

            <div className="rounded-xl border border-line px-4">
              <div className="flex items-center gap-2 border-b border-line py-4">
                <FileWarning
                  size={17}
                  className="text-paytm-navy"
                />

                <h3 className="text-sm font-semibold text-ink">
                  Outstanding expense review
                </h3>
              </div>

              <div className="divide-y divide-slate-100">
                <SummaryRow
                  label="Flagged expenses"
                  value={String(
                    preview.unresolvedRedFlags
                  )}
                  warning={
                    preview.unresolvedRedFlags > 0
                  }
                />

                <SummaryRow
                  label="Quick checks"
                  value={String(
                    preview.unresolvedYellowFlags
                  )}
                  warning={
                    preview.unresolvedYellowFlags >
                    0
                  }
                />

                <SummaryRow
                  label="Pending proofs"
                  value={String(
                    preview.pendingProofs
                  )}
                  warning={
                    preview.pendingProofs > 0
                  }
                />

                <SummaryRow
                  label="Scheduled deductions"
                  value={formatCurrency(
                    preview.pendingDeductions
                  )}
                  warning={
                    preview.pendingDeductions > 0
                  }
                />

                <SummaryRow
                  label="Pending payment holds"
                  value={formatCurrency(
                    preview.pendingAuthorizationAmount
                  )}
                  warning={
                    preview.pendingAuthorizationAmount >
                    0
                  }
                />
              </div>
            </div>

            {hasOutstandingItems ? (
              <>
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-100 bg-amber-50 p-3.5">
                  <AlertTriangle
                    size={17}
                    className="mt-0.5 shrink-0 text-amber-600"
                  />

                  <div>
                    <p className="text-[13px] font-semibold text-amber-900">
                      Outstanding items detected
                    </p>

                    <p className="mt-1 text-xs leading-5 text-amber-800">
                      These expenses will remain
                      available in AI Audit & Triage.
                      Offboarding will not automatically
                      resolve them.
                    </p>

                    {preview.pendingDeductions >
                      0 && (
                      <p className="mt-2 text-xs leading-5 text-amber-800">
                        Scheduled deductions will
                        require separate reconciliation
                        because future funding stops.
                      </p>
                    )}
                  </div>
                </div>

                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={acknowledged}
                    onChange={(event) => {
                      setAcknowledged(
                        event.target.checked
                      );

                      setError("");
                    }}
                    className="mt-1 h-4 w-4 shrink-0 accent-[#002970]"
                  />

                  <span className="text-xs leading-5 text-ink-secondary">
                    I have reviewed the outstanding
                    items and will reconcile them
                    separately.
                  </span>
                </label>
              </>
            ) : (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700">
                <CheckCircle2 size={16} />

                No outstanding expenses or
                deductions detected.
              </div>
            )}
          </div>
        )}

        {/* Step 3: Recall Funds */}

        {step === 3 && (
          <div className="space-y-5">
            <div className="rounded-xl border border-sky-100 bg-[#F5FBFF] p-5 text-center">
              <p className="text-xs font-medium text-paytm-navy">
                {noBalance
                  ? "Remaining wallet balance"
                  : "Available for recall"}
              </p>

              <p className="amount mt-2 text-[32px] font-semibold tracking-[-0.04em] text-paytm-navy">
                {formatCurrency(
                  preview.recallableAmount
                )}
              </p>

              <p className="mt-1 text-xs text-ink-muted">
                {noBalance
                  ? "No transfer required"
                  : "Unused corporate wallet funds"}
              </p>
            </div>

            {!noBalance && (
              <div className="rounded-xl border border-line p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-ink-secondary">
                    <Wallet size={19} />
                  </div>

                  <div>
                    <p className="text-[11px] text-ink-muted">
                      From
                    </p>

                    <p className="mt-1 text-sm font-semibold text-ink">
                      {driver.name} · FieldPay wallet
                    </p>
                  </div>
                </div>

                <div className="my-3 ml-2.5">
                  <ArrowDown
                    size={19}
                    className="text-paytm-cyan"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-paytm-navy">
                    <Landmark size={19} />
                  </div>

                  <div>
                    <p className="text-[11px] text-ink-muted">
                      Back to original funding source
                    </p>

                    <p className="mt-1 text-sm font-semibold text-ink">
                      {preview.destinationBankName}
                      {" "}
                      {state.merchant.bankAccount.accountType}
                      {" A/c "}
                      {preview.destinationMaskedAccount}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="divide-y divide-line">
              <SummaryRow
                label="Reason"
                value={reason}
              />

              <SummaryRow
                label="Payment rails"
                value="Frozen"
              />

              <SummaryRow
                label="Audit history"
                value="Retained"
              />

              {!noBalance && (
                <>
                  <SummaryRow
                    label="Programme consent"
                    value={
                      preview.hasRecallConsent
                        ? "Recorded"
                        : "Missing"
                    }
                    warning={
                      !preview.hasRecallConsent
                    }
                  />

                  <SummaryRow
                    label="Settlement"
                    value="T+1 · Simulated"
                  />
                </>
              )}
            </div>

            {preview.blockingReasons.map(
              (message) => (
                <div
                  key={message}
                  className="rounded-xl border border-rose-100 bg-rose-50 p-3.5 text-xs leading-5 text-rose-700"
                >
                  {message}
                </div>
              )
            )}

            {shadowMode && !noBalance && (
              <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                Switch to wallet mode to initiate
                balance recall.
              </p>
            )}

            <div className="flex items-start gap-2">
              <ShieldCheck
                size={16}
                className="mt-0.5 shrink-0 text-emerald-600"
              />

              <p className="text-xs leading-5 text-ink-muted">
                Simulated corporate programme
                recall subject to recorded holder
                consent and cleared payment holds.
                No real bank transfer will occur.
              </p>
            </div>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-xs leading-5 text-rose-700"
          >
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

// ============================================================
// Recall Settlement Modal
// ============================================================

function RecallSettlementModal({
  driver,
  onClose,
}: {
  driver: Driver;
  onClose: () => void;
}) {
  const {
    state,
    settleRecall,
  } = useFieldPay();

  const [error, setError] = useState("");

  const recall =
    driver.lifecycle?.recallHistory.find(
      (item) => item.status === "PENDING"
    );

  if (!recall) {
    return null;
  }

  const bank =
    state.merchant.bankAccount;

  const shadowMode =
    state.operatingMode === "SHADOW";

  function handleSettlement() {
    const result = settleRecall(driver.id);

    if (!result.success) {
      setError(result.message);
      return;
    }

    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Balance recall status"
      description="Track the return of unused corporate funds."
      icon={<Landmark size={20} />}
      footer={
        <>
          <Button
            variant="outline"
            onClick={onClose}
          >
            Close
          </Button>

          <Button
            disabled={shadowMode}
            onClick={handleSettlement}
            leftIcon={<Check size={16} />}
          >
            Simulate T+1 Settlement
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="rounded-xl border border-sky-100 bg-[#F5FBFF] p-5 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-sky-100 text-paytm-navy">
            <Clock3 size={23} />
          </div>

          <p className="text-xs font-medium text-paytm-navy">
            Settlement pending
          </p>

          <p className="amount mt-2 text-[30px] font-semibold tracking-[-0.04em] text-paytm-navy">
            {formatCurrency(recall.amount)}
          </p>

          <p className="mt-1 text-xs text-ink-muted">
            {driver.name}
          </p>
        </div>

        <div className="divide-y divide-line">
          <SummaryRow
            label="Destination"
            value={`${recall.destinationBankName} ${recall.destinationMaskedAccount}`}
          />

          <SummaryRow
            label="Initiated"
            value={formatDateTime(
              recall.initiatedAt
            )}
          />

          <SummaryRow
            label="Expected settlement"
            value={formatDateTime(
              recall.expectedSettlementAt
            )}
          />

          <SummaryRow
            label="Current bank balance"
            value={formatCurrency(
              bank.availableBalance
            )}
          />

          <SummaryRow
            label="Bank balance after settlement"
            value={formatCurrency(
              bank.availableBalance +
                recall.amount
            )}
          />
        </div>

        <div className="rounded-xl border border-line bg-slate-50 p-3.5">
          <p className="text-[11px] text-ink-muted">
            Recall reference
          </p>

          <p className="mt-1 break-all font-mono text-xs font-medium text-ink">
            {recall.referenceNumber}
          </p>
        </div>

        <p className="text-xs leading-5 text-ink-muted">
          The demo can advance settlement
          immediately. The merchant bank balance
          will be credited once.
        </p>

        {shadowMode && (
          <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            Switch to wallet mode to complete
            settlement.
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700"
          >
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

// ============================================================
// Permanent Offboarding Receipt
// ============================================================

function OffboardingReceipt({
  driver,
  onClose,
}: {
  driver: Driver;
  onClose: () => void;
}) {
  const { state } = useFieldPay();

  const lifecycle = driver.lifecycle;

  const recall =
    lifecycle?.recallHistory.find(
      (item) => item.status === "SETTLED"
    );

  const vehicle = state.vehicles.find(
    (item) => item.id === driver.vehicleId
  );

  return (
    <Modal
      open
      onClose={onClose}
      title="Offboarding receipt"
      description="A record of the driver's wallet closure workflow."
      icon={<ReceiptText size={20} />}
      footer={
        <Button onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-5 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 size={24} />
          </div>

          <p className="mt-3 text-sm font-semibold text-emerald-800">
            Driver offboarded successfully
          </p>

          <p className="amount mt-2 text-[30px] font-semibold tracking-[-0.04em] text-emerald-800">
            {formatCurrency(
              recall?.amount ?? 0
            )}
          </p>

          <p className="mt-1 text-xs text-emerald-700">
            {recall
              ? "Returned to the merchant account"
              : "No remaining balance to recall"}
          </p>
        </div>

        <div className="divide-y divide-line">
          <SummaryRow
            label="Driver"
            value={driver.name}
          />

          <SummaryRow
            label="Driver ID"
            value={driver.id}
          />

          <SummaryRow
            label="Vehicle"
            value={
              vehicle?.vehicleNumber ??
              "Unassigned"
            }
          />

          <SummaryRow
            label="Reason"
            value={
              lifecycle?.offboardingReason ??
              "Not recorded"
            }
          />

          <SummaryRow
            label="Payment access"
            value="Disabled"
          />

          {lifecycle?.frozenAt && (
            <SummaryRow
              label="Wallet frozen"
              value={formatDateTime(
                lifecycle.frozenAt
              )}
            />
          )}

          {lifecycle?.offboardedAt && (
            <SummaryRow
              label="Offboarded"
              value={formatDateTime(
                lifecycle.offboardedAt
              )}
            />
          )}

          {recall && (
            <>
              <SummaryRow
                label="Returned to"
                value={`${recall.destinationBankName} ${recall.destinationMaskedAccount}`}
              />

              <SummaryRow
                label="Open flags at recall"
                value={String(
                  recall.pendingFlagsAtInitiation
                )}
                warning={
                  recall.pendingFlagsAtInitiation >
                  0
                }
              />

              <SummaryRow
                label="Settlement status"
                value="Settled"
              />
            </>
          )}
        </div>

        {recall && (
          <div className="rounded-xl border border-line bg-slate-50 p-3.5">
            <p className="text-[11px] text-ink-muted">
              Recall reference
            </p>

            <p className="mt-1 break-all font-mono text-xs text-ink">
              {recall.referenceNumber}
            </p>
          </div>
        )}

        {/* Lifecycle Timeline */}

        {lifecycle && (
          <div className="rounded-xl border border-line p-4">
            <h3 className="mb-4 text-[13px] font-semibold text-ink">
              Driver activity history
            </h3>

            <div className="space-y-4">
              {[...lifecycle.events]
                .reverse()
                .map((event) => (
                  <div
                    key={event.id}
                    className="flex items-start gap-3"
                  >
                    <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-paytm-cyan" />

                    <div className="min-w-0">
                      <p className="text-xs leading-5 text-ink-secondary">
                        {event.description}
                      </p>

                      {event.amount !== null && (
                        <p className="amount mt-1 text-xs font-semibold text-paytm-navy">
                          {formatCurrency(
                            event.amount
                          )}
                        </p>
                      )}

                      <p className="mt-1 text-[10px] text-ink-muted">
                        {formatDateTime(
                          event.timestamp
                        )}
                        {" · "}
                        {event.performedBy}
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        <div className="flex items-start gap-2">
          <ShieldCheck
            size={16}
            className="mt-0.5 shrink-0 text-emerald-600"
          />

          <p className="text-xs leading-5 text-ink-muted">
            Historical expenses and accounting
            records remain available. This receipt
            represents a simulated settlement.
          </p>
        </div>
      </div>
    </Modal>
  );
}