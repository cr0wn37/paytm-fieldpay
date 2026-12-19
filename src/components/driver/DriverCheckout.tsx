"use client";

import {
  useState,
  useRef,
} from "react";

import {
  Fuel,
  Wrench,
  Settings2,
  Utensils,
  QrCode,
  CreditCard,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Clock3,
  Moon,
  Sun,
  Siren,
  IndianRupee,
  Store,
  MapPin,
  Banknote,
  Smartphone,
  XCircle,
} from "lucide-react";

import {
  useFieldPay,
  useSelectedDriver,
  useEmergencyRequests,
} from "../../hooks/useFieldPay";

import type {
  ExpenseCategory,
  PaymentRail,
  PaymentRequest,
  PolicyViolation,
  SimulatedTime,
  Transaction,
} from "../../lib/types";

import {
  CATEGORY_LABELS,
  WALLET_LIMITS,
  VERIFICATION_RULES,
} from "../../lib/constants";

import {
  formatCurrency,
  formatDateTime,
  parseMoney,
  generateId,
  getSimulatedTransactionTime,
  nowISO,
  addHours,
  cn,
} from "../../lib/utils";

import {
  validatePayment,
} from "../../lib/policyEngine";

import {
  isEmergencyExpired,
} from "../../lib/walletEngine";

import { Button } from "../ui/Button";

import { Modal } from "../ui/Modal";

// ============================================================
// Expense Categories
// ============================================================

const CATEGORIES = [
  {
    id: "diesel",
    label: "Diesel",
    icon: Fuel,
  },
  {
    id: "tyres_spares",
    label: "Tyres & Spares",
    icon: Settings2,
  },
  {
    id: "repair",
    label: "Repair",
    icon: Wrench,
  },
  {
    id: "bhatta",
    label: "Bhatta",
    icon: Utensils,
  },
] as const;

// ============================================================
// Quick Demo Scenarios
// ============================================================

const QUICK_SCENARIOS = [
  {
    label: "Diesel ₹3,000",

    merchant: "HPCL Bhiwandi",

    city: "Bhiwandi",

    amount: "3000",

    category: "diesel",

    rail: "UPI_QR",
  },
  {
    label: "Puncture ₹850",

    merchant: "Balaji Tyre & Puncture",

    city: "Bhiwandi",

    amount: "850",

    category: "repair",

    rail: "UPI_QR",
  },
  {
    label: "Tyre ₹4,500",

    merchant: "MRF Tyre Zone",

    city: "Thane",

    amount: "4500",

    category: "tyres_spares",

    rail: "RUPAY_CARD",
  },
] as const;

// ============================================================
// Main Checkout
// ============================================================

export default function DriverCheckout() {
  const {
    state,
    makePayment,
    requestEmergency,
    addShadowTransaction,
    showToast,
  } = useFieldPay();

  const {
    driver,
    vehicle,
    wallet,
  } = useSelectedDriver();

  const {
    driverRequests,
    activeDriverRequest,
  } = useEmergencyRequests();

  const [merchant, setMerchant] =
    useState("");

  const [city, setCity] = useState(
    vehicle.routeCities[0] ?? "Thane"
  );

  const [amountInput, setAmountInput] =
    useState("");

  const [category, setCategory] =
    useState<ExpenseCategory>("diesel");

  const [rail, setRail] =
    useState<PaymentRail>("UPI_QR");

  const [shadowRail, setShadowRail] =
    useState<"CASH" | "EXTERNAL_UPI">("CASH");

  const [simulatedTime, setSimulatedTime] =
    useState<SimulatedTime>("NOW");

  const [violations, setViolations] =
    useState<PolicyViolation[]>([]);

  const [blockedPayment, setBlockedPayment] =
    useState<PaymentRequest | null>(null);

  const [emergencyOpen, setEmergencyOpen] =
    useState(false);

  const [reason, setReason] =
    useState("");

  const [lastRequestId, setLastRequestId] =
    useState<string | null>(null);

  const [completedPayment, setCompletedPayment] =
    useState<Transaction | null>(null);

  const processingRef = useRef(false);

  const [processing, setProcessing] =
    useState(false);

  const amount = parseMoney(amountInput) ?? 0;

  const isShadow =
    state.operatingMode === "SHADOW";

  const requiresCard =
    !isShadow &&
    rail === "UPI_QR" &&
    amount > WALLET_LIMITS.UPI_DEMO_THRESHOLD;

  const trackedRequest =
    driverRequests.find(
      (request) => request.id === lastRequestId
    ) ?? activeDriverRequest;

  const pendingRequest =
    trackedRequest?.status === "PENDING" &&
    !isEmergencyExpired(trackedRequest)
      ? trackedRequest
      : null;

  const approvedRequest =
    trackedRequest?.status === "APPROVED" &&
    !isEmergencyExpired(trackedRequest)
      ? trackedRequest
      : null;

  const declinedRequest =
    trackedRequest?.status === "DECLINED";

  const expiredRequest =
    trackedRequest?.status === "EXPIRED" ||
    (
      trackedRequest != null &&
      (
        trackedRequest.status === "APPROVED" ||
        trackedRequest.status === "PENDING"
      ) &&
      isEmergencyExpired(trackedRequest)
    );

  const eligibleForEmergency =
    violations.length > 0 &&
    violations.every(
      (violation) =>
        violation.canRequestEmergencyUnlock
    );

  // ==========================================================
  // Reset Form Errors
  // ==========================================================

  function clearErrors() {
    setViolations([]);
    setBlockedPayment(null);
    setLastRequestId(null);
  }

  function resetCheckout() {
    setMerchant("");

    setAmountInput("");

    setCity(
      vehicle.routeCities[0] ?? "Thane"
    );

    setCategory("diesel");

    setRail("UPI_QR");

    setSimulatedTime("NOW");

    setReason("");

    setCompletedPayment(null);

    clearErrors();
  }

  // ==========================================================
  // Demo Scenario Selection
  // ==========================================================

  function applyScenario(
    scenario: (typeof QUICK_SCENARIOS)[number]
  ) {
    setMerchant(scenario.merchant);

    setAmountInput(scenario.amount);

    setCity(scenario.city);

    setCategory(scenario.category);

    setRail(scenario.rail);

    setSimulatedTime("NOW");

    clearErrors();
  }

  // ==========================================================
  // Create Payment Request
  // ==========================================================

  function buildPayment(): PaymentRequest {
    return {
      id: generateId("PAY"),

      driverId: driver.id,
      vehicleId: vehicle.id,

      merchantName: merchant.trim(),

      merchantCity: city.trim(),

      amount,

      category,

      paymentRail: rail,

      simulatedTime,

      transactionTime:
  simulatedTime === "NOW"
    ? nowISO()
    : getSimulatedTransactionTime(
        simulatedTime
      ),

      emergencyRequestId: null,
    };
  }

  // ==========================================================
  // Shadow-Mode Expense
  // ==========================================================

  function recordShadowExpense(
    payment: PaymentRequest
  ) {
    const timestamp = nowISO();

    const transaction: Transaction = {
      id: generateId("TXN"),

      paymentRequestId: payment.id,

      merchantId: state.merchant.id,

      driverId: driver.id,
      vehicleId: vehicle.id,

      merchantName: payment.merchantName,
      merchantCity: payment.merchantCity,

      category: payment.category,

      amount: payment.amount,

      paymentRail: shadowRail,

      operatingMode: "SHADOW",

      walletBalanceAfter: null,

      transactionTime: payment.transactionTime,

      proofRequired: true,

      proofDeadline: addHours(
        timestamp,
        VERIFICATION_RULES.PROOF_WINDOW_HOURS
      ),

      status: "PROOF_PENDING",

      evidence: null,
      verification: null,

      ownerResolution: "PENDING",
      resolutionHistory: [],

      emergencyRequestId: null,

      source: "LIVE_DEMO",

      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const success =
      addShadowTransaction(transaction);

    if (success) {
      setCompletedPayment(transaction);

      showToast(
        "SUCCESS",
        "Expense recorded",
        "Wallet balance remains unchanged."
      );
    } else {
      showToast(
        "ERROR",
        "Unable to record expense"
      );
    }
  }

  // ==========================================================
  // Execute Wallet Payment
  // ==========================================================

  function submitPayment(
    payment: PaymentRequest
  ) {
    if (processingRef.current) {
      return;
    }

    processingRef.current = true;

    setProcessing(true);

    try {
      const result = makePayment(payment);

      if (!result.success) {
        setViolations(result.violations);

        setBlockedPayment(payment);

        if (result.violations.length === 0) {
          showToast(
            "ERROR",
            "Payment unsuccessful",
            result.message
          );
        }

        return;
      }

      setCompletedPayment(result.transaction);

      setViolations([]);

      setBlockedPayment(null);

      setLastRequestId(null);

      showToast(
        "SUCCESS",
        "Payment successful",

        `${formatCurrency(
          result.transaction.amount
        )} paid to ${result.transaction.merchantName}.`
      );
    } finally {
      processingRef.current = false;

      setProcessing(false);
    }
  }

  // ==========================================================
  // Validate & Pay
  // ==========================================================

  function handlePay() {
    if (!merchant.trim()) {
      showToast(
        "WARNING",
        "Enter merchant name"
      );

      return;
    }

    if (!city.trim()) {
      showToast(
        "WARNING",
        "Enter transaction city"
      );

      return;
    }

    if (
      amount < WALLET_LIMITS.MIN_PAYMENT
    ) {
      showToast(
        "WARNING",
        "Enter a valid payment amount"
      );

      return;
    }

    const payment = buildPayment();

    if (isShadow) {
      recordShadowExpense(payment);

      return;
    }

    const validation = validatePayment(
      driver,
      payment,
      state.transactions
    );

    if (!validation.allowed) {
      setViolations(validation.violations);

      setBlockedPayment(payment);

      return;
    }

    submitPayment(payment);
  }

  // ==========================================================
  // Emergency Unlock Submission
  // ==========================================================

  function handleEmergencyRequest() {
    if (!blockedPayment) {
      return;
    }

    if (!reason.trim()) {
      showToast(
        "WARNING",
        "Describe the emergency"
      );

      return;
    }

    const result = requestEmergency(
      blockedPayment,
      reason
    );

    if (!result.success) {
      showToast(
        "ERROR",
        "Request unsuccessful",
        result.message
      );

      return;
    }

    setLastRequestId(result.request.id);

    setEmergencyOpen(false);

    setReason("");

    setViolations([]);
  }

  // ==========================================================
  // Complete Approved Emergency Payment
  // ==========================================================

  function completeEmergencyPayment() {
    if (!approvedRequest) {
      return;
    }

    submitPayment({
      ...approvedRequest.paymentRequest,

      emergencyRequestId:
        approvedRequest.id,
    });
  }

  // ==========================================================
  // Success Screen
  // ==========================================================

  if (completedPayment) {
    const shadow =
      completedPayment.operatingMode === "SHADOW";

    return (
      <div className="animate-fieldpay-up mt-6">
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-5 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
            <CheckCircle2
              size={30}
              strokeWidth={1.8}
              className="text-emerald-600"
            />
          </div>

          <h3 className="mt-3 text-base font-semibold text-ink">
            {shadow
              ? "Expense recorded"
              : "Payment successful"}
          </h3>

          <p className="amount mt-2 text-[32px] font-semibold tracking-tight text-ink">
            {formatCurrency(
              completedPayment.amount
            )}
          </p>

          <p className="mt-1 text-[13px] text-ink-secondary">
            {completedPayment.merchantName}
          </p>

          <div className="mt-4 space-y-3 border-t border-emerald-100 pt-4">
            <div className="flex justify-between text-xs">
              <span className="text-ink-muted">
                Payment method
              </span>

              <span className="font-medium text-ink">
                {completedPayment.paymentRail ===
                "UPI_QR"
                  ? "Wallet-on-UPI"
                  : completedPayment.paymentRail ===
                      "RUPAY_CARD"
                    ? "RuPay Card"
                    : completedPayment.paymentRail ===
                        "CASH"
                      ? "Cash"
                      : "External UPI"}
              </span>
            </div>

            <div className="flex justify-between text-xs">
              <span className="text-ink-muted">
                Category
              </span>

              <span className="font-medium text-ink">
                {
                  CATEGORY_LABELS[
                    completedPayment.category
                  ]
                }
              </span>
            </div>

            <div className="flex justify-between text-xs">
              <span className="text-ink-muted">
                Wallet balance
              </span>

              <span className="amount font-semibold text-ink">
                {formatCurrency(wallet.balance)}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-start gap-3 rounded-xl border border-amber-100 bg-amber-50 p-3.5">
          <Clock3
            size={18}
            className="mt-0.5 shrink-0 text-amber-600"
          />

          <div>
            <p className="text-[13px] font-semibold text-amber-800">
              Submit proof within 24 hours
            </p>

            <p className="mt-1 text-xs leading-5 text-amber-700">
              Due by{" "}
              {formatDateTime(
                completedPayment.proofDeadline
              )}
            </p>
          </div>
        </div>

        <Button
          fullWidth
          className="mt-4"
          onClick={resetCheckout}
        >
          Done
        </Button>
      </div>
    );
  }

  // ==========================================================
  // Pending Emergency Screen
  // ==========================================================

  if (pendingRequest && !isShadow) {
    return (
      <div className="animate-fieldpay-up mt-6 rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100">
            <Clock3
              size={20}
              className="text-amber-700"
            />
          </div>

          <div>
            <h3 className="text-sm font-semibold text-ink">
              Waiting for approval
            </h3>

            <p className="mt-1 text-xs text-ink-muted">
              Emergency request sent to owner
            </p>
          </div>
        </div>

        <p className="amount mt-5 text-3xl font-semibold">
          {formatCurrency(
            pendingRequest.paymentRequest.amount
          )}
        </p>

        <p className="mt-1 text-[13px] text-ink-secondary">
          {pendingRequest.paymentRequest.merchantName}
        </p>

        <div className="mt-4 rounded-xl bg-white p-3.5">
          <p className="text-xs leading-5 text-ink-secondary">
            {pendingRequest.reason}
          </p>
        </div>

        <p className="mt-4 text-xs leading-5 text-amber-800">
          Your wallet has not been debited.
          Approval applies to this payment only.
        </p>
      </div>
    );
  }

  // ==========================================================
  // Approved Emergency Screen
  // ==========================================================

  if (approvedRequest && !isShadow) {
    return (
      <div className="animate-fieldpay-up mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck
            size={20}
            className="text-emerald-600"
          />

          <h3 className="text-sm font-semibold text-emerald-800">
            One-time unlock approved
          </h3>
        </div>

        <p className="amount mt-4 text-3xl font-semibold text-ink">
          {formatCurrency(
            approvedRequest.paymentRequest.amount
          )}
        </p>

        <p className="mt-1 text-[13px] text-ink-secondary">
          {approvedRequest.paymentRequest.merchantName}
        </p>

        <p className="mt-3 text-xs leading-5 text-ink-muted">
          Your usual spending limits will remain
          active after this payment.
        </p>

        {violations.length > 0 && (
          <p className="mt-3 text-xs text-rose-700">
            {violations[0].message}
          </p>
        )}

        <Button
          fullWidth
          variant="success"
          size="lg"
          className="mt-5"
          loading={processing}
          onClick={completeEmergencyPayment}
          rightIcon={<ArrowRight size={17} />}
        >
          Pay{" "}
          {formatCurrency(
            approvedRequest.paymentRequest.amount
          )}
        </Button>
      </div>
    );
  }

  // ==========================================================
  // Main Checkout Form
  // ==========================================================

  return (
    <>
      <section className="mt-6 border-t border-line pt-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[16px] font-semibold tracking-[-0.025em] text-ink">
            {isShadow
              ? "Record expense"
              : "Make a payment"}
          </h3>

          <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-medium text-ink-muted">
            DEMO
          </span>
        </div>

        {/* Quick Scenarios */}

        <div className="mb-5">
          <p className="mb-2 text-xs text-ink-muted">
            Quick examples
          </p>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_SCENARIOS.map((scenario) => (
              <button
                key={scenario.label}
                type="button"
                onClick={() =>
                  applyScenario(scenario)
                }
                className="rounded-full border border-line bg-white px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:border-sky-200 hover:bg-paytm-light hover:text-paytm-navy"
              >
                {scenario.label}
              </button>
            ))}
          </div>
        </div>

        {/* Merchant Name */}

        <label className="block">
          <span className="fieldpay-label">
            Merchant name
          </span>

          <div className="relative">
            <Store
              size={16}
              className="absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-subtle"
            />

            <input
              type="text"
              value={merchant}
              maxLength={100}
              onChange={(event) => {
                setMerchant(event.target.value);
                clearErrors();
              }}
              placeholder="Petrol pump or garage"
              className="fieldpay-input"
              style={{ paddingLeft: 39 }}
            />
          </div>
        </label>

        {/* Transaction City */}

        <label className="mt-4 block">
          <span className="fieldpay-label">
            Transaction city
          </span>

          <div className="relative">
            <MapPin
              size={16}
              className="absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-subtle"
            />

            <input
              type="text"
              value={city}
              maxLength={60}
              onChange={(event) => {
                setCity(event.target.value);
                clearErrors();
              }}
              placeholder="Thane"
              className="fieldpay-input"
              style={{ paddingLeft: 39 }}
            />
          </div>
        </label>

        {/* Amount */}

        <label className="mt-4 block">
          <span className="fieldpay-label">
            Amount
          </span>

          <div className="relative">
            <IndianRupee
              size={23}
              strokeWidth={1.8}
              className="absolute top-1/2 left-4 -translate-y-1/2 text-ink-secondary"
            />

            <input
              type="text"
              inputMode="decimal"
              value={amountInput}
              maxLength={10}
              onChange={(event) => {
                const next = event.target.value;

                if (
                  /^\d*(?:\.\d{0,2})?$/.test(next)
                ) {
                  setAmountInput(next);

                  clearErrors();
                }
              }}
              placeholder="0"
              className={cn(
                "amount w-full rounded-xl",

                "border border-line bg-white",

                "py-3 pr-4 pl-12",

                "text-[28px] font-semibold",

                "text-ink outline-none",

                "placeholder:text-slate-300",

                "focus:border-paytm-blue",

                "focus:ring-3 focus:ring-blue-50"
              )}
            />
          </div>
        </label>

        {/* Category */}

        <div className="mt-5">
          <p className="fieldpay-label">
            What are you paying for?
          </p>

          <div className="grid grid-cols-2 gap-2">
            {CATEGORIES.map((item) => {
              const Icon = item.icon;

              const active =
                category === item.id;

              return (
                <button
                  type="button"
                  key={item.id}
                  aria-pressed={active}
                  onClick={() => {
                    setCategory(item.id);

                    clearErrors();
                  }}
                  className={cn(
                    "flex min-h-12 items-center gap-2",

                    "rounded-xl border px-3 py-3",

                    "text-xs font-medium",

                    "transition-colors",

                    active
                      ? "border-[#91DDF7] bg-paytm-light text-paytm-navy"
                      : "border-line bg-white text-ink-secondary hover:bg-slate-50"
                  )}
                >
                  <Icon
                    size={17}
                    strokeWidth={1.8}
                  />

                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Time Simulation */}

<div className="mt-5">
  <div className="mb-2 flex items-center justify-between">
    <p className="text-[13px] font-medium text-ink">
      Payment time
    </p>

    <span
      className={cn(
        "text-[10px] font-medium",
        simulatedTime === "NOW"
          ? "text-emerald-600"
          : "text-amber-600"
      )}
    >
      {simulatedTime === "NOW"
        ? "Live time"
        : "Simulated"}
    </span>
  </div>

  <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
    {[
      {
        id: "NOW",
        label: "Now",
        icon: Clock3,
      },
      {
        id: "DAYTIME",
        label: "2:15 PM",
        icon: Sun,
      },
      {
        id: "LATE_NIGHT",
        label: "11:45 PM",
        icon: Moon,
      },
    ].map((item) => {
      const Icon = item.icon;

      return (
        <button
          type="button"
          key={item.id}
          aria-pressed={simulatedTime === item.id}
          onClick={() => {
            setSimulatedTime(
              item.id as SimulatedTime
            );

            clearErrors();
          }}
          className={cn(
            "flex items-center justify-center gap-1.5",
            "rounded-lg py-2.5 text-xs font-medium",
            "transition-all duration-150",
            simulatedTime === item.id
              ? "bg-white text-paytm-navy shadow-sm"
              : "text-ink-muted hover:text-paytm-navy"
          )}
        >
          <Icon size={14} />
          {item.label}
        </button>
      );
    })}
  </div>
</div>

        {/* Payment Rails */}

        {!isShadow ? (
          <div className="mt-5">
            <p className="fieldpay-label">
              Pay using
            </p>

            <div className="space-y-2">
              {[
                {
                  id: "UPI_QR",

                  label: "Wallet-on-UPI QR",

                  description: "Recommended up to ₹2,000",

                  icon: QrCode,
                },
                {
                  id: "RUPAY_CARD",

                  label: "RuPay Prepaid Card",

                  description:
                  `Best above ₹2,000 · ••${wallet.maskedCardNumber.slice(
                    -4
                  )}`,

                  icon: CreditCard,
                },
              ].map((item) => {
                const Icon = item.icon;

                const active = rail === item.id;

                return (
                  <button
                    type="button"
                    key={item.id}
                    aria-pressed={active}
                    onClick={() => {
                      setRail(
                        item.id as PaymentRail
                      );

                      clearErrors();
                    }}
                    className={cn(
                      "flex w-full items-center gap-3",

                      "rounded-xl border p-3.5 text-left",

                      "transition-colors",

                      active
                        ? "border-sky-300 bg-sky-50/60"
                        : "border-line bg-white hover:bg-slate-50"
                    )}
                  >
                    <Icon
                      size={21}
                      strokeWidth={1.8}
                      className={
                        active
                          ? "text-paytm-navy"
                          : "text-ink-muted"
                      }
                    />

                    <div className="flex-1">
                      <p className="text-[13px] font-semibold text-ink">
                        {item.label}
                      </p>

                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {item.description}
                      </p>
                    </div>

                    <span
                      className={cn(
                        "flex h-4 w-4 items-center justify-center rounded-full border",

                        active
                          ? "border-paytm-blue"
                          : "border-slate-300"
                      )}
                    >
                      {active && (
                        <span className="h-2 w-2 rounded-full bg-paytm-blue" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="mt-2 text-[11px] text-ink-muted">
              Both methods use the same wallet balance.
            </p>
          </div>
        ) : (
          <div className="mt-5">
            <p className="fieldpay-label">
              Original payment method
            </p>

            <div className="grid grid-cols-2 gap-2">
              {[
                {
                  id: "CASH",
                  label: "Cash",
                  icon: Banknote,
                },
                {
                  id: "EXTERNAL_UPI",
                  label: "External UPI",
                  icon: Smartphone,
                },
              ].map((item) => {
                const Icon = item.icon;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setShadowRail(
                        item.id as
                          | "CASH"
                          | "EXTERNAL_UPI"
                      )
                    }
                    className={cn(
                      "flex items-center justify-center gap-2",

                      "rounded-xl border py-3 text-xs font-medium",

                      shadowRail === item.id
                        ? "border-sky-300 bg-paytm-light text-paytm-navy"
                        : "border-line bg-white text-ink-muted"
                    )}
                  >
                    <Icon size={16} />

                    {item.label}
                  </button>
                );
              })}
            </div>

            <p className="mt-2 text-xs leading-5 text-ink-muted">
              This records an existing expense without
              debiting the wallet.
            </p>
          </div>
        )}

        {/* UPI Merchant Rejection */}

        {requiresCard && (
          <div className="animate-fieldpay-up mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                size={17}
                className="mt-0.5 shrink-0 text-amber-600"
              />

              <div>
                <p className="text-[13px] font-semibold text-amber-800">
                 Switch to RuPay for this payment
                </p>

                <p className="mt-1 text-xs leading-5 text-amber-800">
                  This merchant accepts wallet QR payments
                  up to ₹2,000. Use your RuPay card to pay
                  from the same wallet balance.
                </p>
              </div>
            </div>

            <Button
              fullWidth
              size="sm"
              variant="outline"
              className="mt-3"
              leftIcon={<CreditCard size={16} />}
              onClick={() => {
                setRail("RUPAY_CARD");

                clearErrors();
              }}
            >
              Switch to RuPay Card
            </Button>
          </div>
        )}

        {/* Policy Violations */}

        {!requiresCard &&
          !isShadow &&
          violations.length > 0 && (
            <div className="animate-fieldpay-up mt-4 rounded-xl border border-rose-100 bg-rose-50/70 p-3.5">
              {violations.map((violation) => (
                <div
                  key={violation.code}
                  className="mb-3 flex items-start gap-2.5 last:mb-0"
                >
                  <AlertTriangle
                    size={16}
                    className="mt-0.5 shrink-0 text-rose-600"
                  />

                  <div>
                    <p className="text-[13px] font-semibold text-rose-800">
                      {violation.title}
                    </p>

                    <p className="mt-1 text-xs leading-5 text-rose-700">
                      {violation.message}
                    </p>
                  </div>
                </div>
              ))}

              {eligibleForEmergency && (
                <Button
                  fullWidth
                  size="sm"
                  variant="danger"
                  className="mt-3"
                  leftIcon={<Siren size={16} />}
                  onClick={() =>
                    setEmergencyOpen(true)
                  }
                >
                  Request Emergency Unlock
                </Button>
              )}
            </div>
          )}

        {/* Declined or Expired Emergency */}

        {(declinedRequest || expiredRequest) &&
          !isShadow && (
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 p-3.5">
              <XCircle
                size={17}
                className="shrink-0 text-rose-600"
              />

              <p className="text-xs leading-5 text-rose-700">
                {declinedRequest
                  ? "Your owner declined this request. Your wallet was not debited."
                  : "Your emergency approval expired. Please submit a new request."}
              </p>
            </div>
          )}

        {/* Payment Button */}

        <Button
          fullWidth
          size="lg"
          className="mt-5"
          loading={processing}
          loadingText="Processing payment"
          disabled={
            requiresCard ||
            amount < WALLET_LIMITS.MIN_PAYMENT ||
            !merchant.trim() ||
            !city.trim()
          }
          onClick={handlePay}
          rightIcon={<ArrowRight size={18} />}
        >
          {isShadow ? "Record" : "Pay"}

          {amount > 0
            ? ` ${formatCurrency(amount)}`
            : ""}
        </Button>

        <div className="mt-3 flex items-center justify-center gap-1.5">
          <ShieldCheck
            size={13}
            className="text-emerald-600"
          />

          <p className="text-[11px] text-ink-muted">
            Pay now. Submit proof within 24 hours.
          </p>
        </div>
      </section>

      {/* Emergency Request Modal */}

      <Modal
        open={emergencyOpen}
        onClose={() => setEmergencyOpen(false)}
        title="Request emergency unlock"
        description="Your owner can approve a one-time exception."
        icon={<Siren size={20} />}
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() =>
                setEmergencyOpen(false)
              }
            >
              Cancel
            </Button>

            <Button
              onClick={handleEmergencyRequest}
              disabled={!reason.trim()}
            >
              Send Request
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs text-ink-muted">
              Requested payment
            </p>

            <p className="amount mt-1 text-2xl font-semibold">
              {formatCurrency(
                blockedPayment?.amount ?? 0
              )}
            </p>

            <p className="mt-1 text-[13px] text-ink-secondary">
              {blockedPayment?.merchantName}
            </p>
          </div>

          <label className="block">
            <span className="fieldpay-label">
              What happened?
            </span>

            <textarea
              rows={3}
              value={reason}
              maxLength={250}
              onChange={(event) =>
                setReason(event.target.value)
              }
              className="fieldpay-input"
              placeholder="Rear tyre burst on the highway. Need immediate replacement."
            />
          </label>

          <div className="flex flex-wrap gap-2">
            {[
              "Highway tyre burst",
              "Emergency engine repair",
              "Urgent fuel requirement",
            ].map((example) => (
              <button
                type="button"
                key={example}
                onClick={() => setReason(example)}
                className="rounded-full border border-line px-3 py-1.5 text-xs text-ink-secondary hover:bg-slate-50"
              >
                {example}
              </button>
            ))}
          </div>

          <p className="text-xs leading-5 text-ink-muted">
            Approval applies only to this merchant,
            amount and transaction. Your regular
            spending limits remain unchanged.
          </p>
        </div>
      </Modal>
    </>
  );
}