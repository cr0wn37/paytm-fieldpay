"use client";

import {
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
} from "react";

import { flushSync } from "react-dom";

import {
  LayoutDashboard,
  Smartphone,
  Columns2,
  CircleHelp,
  RotateCcw,
  ChevronRight,
  ChevronDown,
  Building2,
  ShieldCheck,
  Wallet,
  ClipboardCheck,
  SlidersHorizontal,
  ReceiptText,
  Mic,
  CreditCard,
  ScanLine,
  ChartNoAxesCombined,
  FlaskConical,
  X,
  ArrowUpRight,
  Truck,
  MapPin,
  Landmark,
  AlertCircle,
  Fuel,
} from "lucide-react";

import type {
  ViewMode,
  OwnerTab,
} from "../../lib/types";

import {
  useFieldPay,
  useSelectedDriver,
  useDriverWallet,
  useOwnerReviews,
  useProofQueue,
} from "../../hooks/useFieldPay";

import {
  selectDashboardMetrics,
} from "../../lib/selectors";

import {
  formatCurrency,
  cn,
} from "../../lib/utils";

import { Button } from "../ui/Button";

import {
  Badge,
  KycBadge,
} from "../ui/Badge";

import { Modal } from "../ui/Modal";

import {
  FinancialProgressBar,
} from "../ui/ProgressBar";

import {
  ToastContainer,
} from "../ui/Toast";

import OverviewTab from "../owner/overview/OverviewTab";

import DriverCheckout from "../driver/DriverCheckout";

import AuditTab from "../owner/audit/AuditTab";

import {
  Pencil,
  Plus,
  ChevronDown as DownIcon,
  Check,
  Wand2,
  Clock3,
  IndianRupee,
} from "lucide-react";

import {
  AudioRecorder,
} from "../ui/AudioRecorder";

import {
  EXAMPLE_POLICY_COMMANDS,
  CATEGORY_LABELS,
  EXPENSE_CATEGORIES,
} from "../../lib/constants";

import type {
  AudioEvidence,
  CompiledPolicy,
  CompilePolicyResponse,
  PolicyChanges,
  PolicyTarget,
  ExpenseCategory,
} from "../../lib/types";

import {
  toRupees,
  parseMoney,
} from "../../lib/utils";

import {
  getDriverDailySpend,
  getDriverMonthlySpend,
  applyPolicyChanges,
} from "../../lib/policyEngine";

import {
  getPendingDeductionAmount,
} from "../../lib/fundingEngine";


import {
  CloudOff,
  CloudUpload,
  ImagePlus,
  FileText,
  Camera,
  Gauge,
  RefreshCw,
  Send,
  CheckCircle2,
  AlertTriangle,
  Clock,
} from "lucide-react";

import {
  FileUpload,
} from "../ui/FileUpload";

import {
  ProofStatusBadge,
  VerificationBadge,
} from "../ui/Badge";

import {
  useOfflineSync,
} from "../../hooks/useOfflineSync";

import {
  generateSampleReceipt,
  getSampleReceiptOptions,
} from "../../lib/sampleReceipts";

import FieldPayWatch from "../owner/FieldPayWatch";

import {
  DRIVER_CONSENT_TEXT,
  DRIVER_CONSENT_ENGLISH,
} from "../../lib/constants";

import type {
  Transaction,
  ImageEvidence,
  ProofSubmission,
  SampleReceiptType,
} from "../../lib/types";

import {
  getProofTimeRemaining,
  nowISO,
  formatDateTime,
} from "../../lib/utils";


import GstTab from "../owner/gst/GstTab";

import FieldPayCopilot from "../owner/copilot/FieldPayCopilot";

import {
  AddDriverButton,
  DriverOnboardingActions,
} from "../owner/DriverOnboarding";

import {
  getDriverLifecycleStatus,
  isDriverOperational,
  getTotalPendingRecallAmount,
} from "../../lib/driverLifecycleEngine";

import {
  DriverOffboardingActions,
} from "../owner/DriverOffboarding";

// ============================================================
// Navigation
// ============================================================

const VIEW_MODES = [
  {
    id: "split",
    label: "Split Demo",
    icon: Columns2,
  },
  {
    id: "owner",
    label: "Owner Console",
    icon: LayoutDashboard,
  },
  {
    id: "driver",
    label: "Driver Mobile",
    icon: Smartphone,
  },
] as const;

const OWNER_TABS = [
  {
    id: "overview",
    label: "Overview",
    icon: LayoutDashboard,
  },
  {
    id: "audit",
    label: "AI Audit & Triage",
    icon: ClipboardCheck,
  },
  {
    id: "policies",
    label: "Policies & Drivers",
    icon: SlidersHorizontal,
  },
  {
    id: "gst",
    label: "GST & Tally",
    icon: ReceiptText,
  },
] as const;

// ============================================================
// Brand
// ============================================================

function Brand() {
  return (
    <div className="flex shrink-0 items-center gap-3">
      <div>
        <div className="flex items-center gap-2.5">
          <span className="text-[27px] leading-none font-extrabold tracking-[-0.07em]">
            <span className="text-paytm-navy">
              Pay
            </span>

            <span className="text-paytm-cyan">
              tm
            </span>
          </span>

          <span className="h-5 w-px bg-slate-300" />

          <span className="text-[20px] leading-none font-semibold tracking-[-0.04em] text-ink">
            FieldPay
          </span>
        </div>

        <p className="mt-1.5 hidden text-[11px] font-medium text-ink-muted sm:block">
          Merchant Delivery Fleet Module (PS2: Wallet)
        </p>
      </div>
    </div>
  );
}

// ============================================================
// View Switcher
// ============================================================

function ViewSwitcher() {
  const { ui, setViewMode } = useFieldPay();

  return (
    <div
      role="group"
      aria-label="Workspace view"
      className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1"
    >
      {VIEW_MODES.map((mode) => {
        const Icon = mode.icon;

        const active = ui.viewMode === mode.id;

        return (
          <button
            key={mode.id}
            type="button"
            aria-pressed={active}
            onClick={() =>
              setViewMode(mode.id as ViewMode)
            }
            className={cn(
              "flex shrink-0 items-center justify-center gap-2",

              "rounded-[9px] px-3 py-2",

              "text-[13px] font-medium",

              "transition-colors duration-150",

              active
                ? "bg-white text-paytm-navy shadow-sm"
                : "text-ink-muted hover:text-ink",

              mode.id === "split" &&
                "hidden xl:flex"
            )}
          >
            <Icon
              size={15}
              strokeWidth={1.8}
            />

            <span>{mode.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ============================================================
// 60-Second Judge Guide
// ============================================================

function JudgeGuide() {
  const {
    ui,
    setJudgeGuideOpen,
    setOwnerTab,
    setViewMode,
  } = useFieldPay();

  const containerRef =
    useRef<HTMLDivElement>(null);

  type GuideAction =
    | "POLICY"
    | "PAYMENT"
    | "PROOF"
    | "COPILOT"
    | "GST";

  const steps = [
    {
      title: "Set spending rules with AI",

      description:
        "Choose a Hinglish example, compile the rule, review the editable limits and apply them.",

      icon: Mic,

      tab: "policies" as OwnerTab,

      action: "POLICY" as GuideAction,

      driver: false,
    },

    {
      title: "Pay from a driver wallet",

      description:
        "Pay ₹3,000 for diesel using UPI QR, then switch to RuPay. Try ₹4,500 for tyres on a fresh wallet to test emergency approval.",

      icon: CreditCard,

      tab: "overview" as OwnerTab,

      action: "PAYMENT" as GuideAction,

      driver: true,
    },

    {
      title: "Let AI verify the receipt",

      description:
        "Open Proofs, select a mismatched sample, give consent and submit. Inspect the flagged amount in AI Audit & Triage.",

      icon: ScanLine,

      tab: "audit" as OwnerTab,

      action: "PROOF" as GuideAction,

      driver: true,
    },

    {
      title: "Ask FieldPay AI",

      description:
        "Ask why Ramesh spends more on diesel. Follow up with “What if I reduce his budget by 20%?” or review Monday funding.",

      icon: Wand2,

      tab: "overview" as OwnerTab,

      action: "COPILOT" as GuideAction,

      driver: false,
    },

    {
      title: "Review expenses & GST",

      description:
        "Compare driver spending, review potential GST credit and export the Tally / Zoho CSV.",

      icon: ChartNoAxesCombined,

      tab: "gst" as OwnerTab,

      action: "GST" as GuideAction,

      driver: false,
    },
  ];

  // ==========================================================
  // Close guide on outside click and Escape
  // ==========================================================

  useEffect(() => {
    if (!ui.isJudgeGuideOpen) {
      return;
    }

    function handleClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(
          event.target as Node
        )
      ) {
        setJudgeGuideOpen(false);
      }
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setJudgeGuideOpen(false);
      }
    }

    document.addEventListener(
      "mousedown",
      handleClick
    );

    document.addEventListener(
      "keydown",
      handleKey
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleClick
      );

      document.removeEventListener(
        "keydown",
        handleKey
      );
    };
  }, [
    ui.isJudgeGuideOpen,
    setJudgeGuideOpen,
  ]);

  // ==========================================================
  // Direct feature navigation
  // ==========================================================

  function navigateToStep(
    tab: OwnerTab,
    driver: boolean,
    action: GuideAction
  ) {
    flushSync(() => {
      setOwnerTab(tab);

      if (window.innerWidth >= 1280) {
        setViewMode("split");
      } else {
        setViewMode(
          driver ? "driver" : "owner"
        );
      }

      setJudgeGuideOpen(false);
    });

    if (action === "COPILOT") {
      document
        .getElementById(
          "fieldpay-copilot-trigger"
        )
        ?.click();

      return;
    }

    if (
      action === "PAYMENT" ||
      action === "PROOF"
    ) {
      const panelId =
        action === "PAYMENT"
          ? "driver-pay-panel"
          : "driver-proofs-panel";

      const tabButton =
        document.querySelector<HTMLButtonElement>(
          `[aria-controls="${panelId}"]`
        );

      tabButton?.click();

      window.requestAnimationFrame(() => {
        tabButton?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });

      return;
    }

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  return (
    <div
      ref={containerRef}
      className="relative"
    >
      {/* Guide trigger */}

      <button
        type="button"
        aria-expanded={ui.isJudgeGuideOpen}
        aria-controls="fieldpay-judge-guide"
        onClick={() =>
          setJudgeGuideOpen(
            !ui.isJudgeGuideOpen
          )
        }
        className={cn(
          "flex h-10 items-center gap-2",

          "rounded-[10px] border px-3",

          "text-[13px] font-medium",

          "transition-colors duration-150",

          ui.isJudgeGuideOpen
            ? "border-paytm-cyan bg-paytm-light text-paytm-navy"
            : "border-line bg-white text-ink-secondary hover:bg-slate-50"
        )}
      >
        <CircleHelp size={16} />

        <span className="hidden whitespace-nowrap sm:inline">
          60-Sec Judge Guide
        </span>

        <span className="sm:hidden">
          Guide
        </span>

        <ChevronDown
          size={13}
          className={cn(
            "hidden transition-transform sm:block",

            ui.isJudgeGuideOpen &&
              "rotate-180"
          )}
        />
      </button>

      {/* Guide popover */}

      {ui.isJudgeGuideOpen && (
        <div
          id="fieldpay-judge-guide"
          className={cn(
            "animate-fieldpay-up",

            "fixed top-20 right-4 left-4 z-50",

            "max-h-[80dvh] overflow-y-auto",

            "rounded-2xl border border-line",

            "bg-white shadow-popover",

            "sm:absolute sm:top-12 sm:right-0",

            "sm:left-auto sm:w-[410px]"
          )}
        >
          {/* Header */}

          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-ink">
                Explore FieldPay in 60 seconds
              </h3>

              <p className="mt-1.5 text-xs leading-5 text-ink-muted">
                Let drivers pay. Let AI verify.
                Let owners stay in control.
              </p>

              <div className="mt-3 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />

                  Live AI
                </span>

                <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">
                  Simulated payments
                </span>
              </div>
            </div>

            <button
              type="button"
              aria-label="Close guide"
              onClick={() =>
                setJudgeGuideOpen(false)
              }
              className="shrink-0 rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-slate-100"
            >
              <X size={17} />
            </button>
          </div>

          {/* Interactive steps */}

          <div className="space-y-1 p-2">
            {steps.map((step, index) => {
              const Icon = step.icon;

              return (
                <button
                  key={step.action}
                  type="button"
                  onClick={() =>
                    navigateToStep(
                      step.tab,
                      step.driver,
                      step.action
                    )
                  }
                  className="group flex w-full items-start gap-3 rounded-xl p-3 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-paytm-light text-paytm-navy transition-colors group-hover:bg-sky-100">
                    <Icon
                      size={17}
                      strokeWidth={1.8}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-ink">
                      {index + 1}. {step.title}
                    </p>

                    <p className="mt-1 text-xs leading-5 text-ink-muted">
                      {step.description}
                    </p>
                  </div>

                  <ArrowUpRight
                    size={15}
                    className="mt-1 shrink-0 text-slate-400 transition-colors group-hover:text-paytm-navy"
                  />
                </button>
              );
            })}
          </div>

          {/* Additional features */}

          <div className="mx-4 mb-4 rounded-xl border border-sky-100 bg-sky-50/60 p-3.5">
            <p className="text-xs font-semibold text-paytm-navy">
              More to explore
            </p>

            <p className="mt-1.5 text-xs leading-5 text-slate-600">
              Driver onboarding, wallet balance
              recall, offline proof submission,
              emergency approvals and 30-day fuel
              drift detection.
            </p>
          </div>

          {/* Demo disclosure */}

          <div className="border-t border-line bg-slate-50 px-5 py-3.5">
            <div className="flex items-start gap-2">
              <ShieldCheck
                size={15}
                className="mt-0.5 shrink-0 text-emerald-600"
              />

              <p className="text-[11px] leading-5 text-ink-muted">
                Payments, bank transfers and KYC
                are simulated. AI verification uses
                live API calls. Use Reset Demo to
                restore the original fleet.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// Header
// ============================================================

function Header() {
  const {
    state,
    setOperatingMode,
    resetDemo,
    isResetting,
  } = useFieldPay();

  const [resetOpen, setResetOpen] =
    useState(false);

  const [copilotSession, setCopilotSession] =
    useState(0);

  const shadowMode =
    state.operatingMode === "SHADOW";

  async function handleReset() {
    await resetDemo();

    setCopilotSession(
      (previous) => previous + 1
    );

    setResetOpen(false);
  }

  return (
    <>
      <header className="relative z-40 border-b border-line bg-white">
        <div className="mx-auto max-w-[1800px] px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-[76px] items-center justify-between gap-4">
            <Brand />

            <div className="hidden xl:block">
              <ViewSwitcher />
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <FieldPayWatch
                key={`watch-${state.initializedAt}`}
              />

              <FieldPayCopilot key={copilotSession} />

              <JudgeGuide />

              <div className="mx-1 hidden h-6 w-px bg-line 2xl:block" />

              <button
                type="button"
                role="switch"
                aria-checked={shadowMode}
                aria-label="Shadow-mode pilot"
                onClick={() =>
                  setOperatingMode(
                    shadowMode ? "WALLET" : "SHADOW"
                  )
                }
                className="hidden items-center gap-2.5 lg:flex"
              >
                <span className="text-[13px] font-medium text-ink-secondary">
                  Shadow mode
                </span>

                <span
                  className={cn(
                    "relative h-[22px] w-10 rounded-full",
                    "transition-colors duration-200",

                    shadowMode
                      ? "bg-paytm-navy"
                      : "bg-slate-300"
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-[3px] left-[3px]",

                      "h-4 w-4 rounded-full bg-white",

                      "shadow-sm transition-transform duration-200",

                      shadowMode && "translate-x-[18px]"
                    )}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setResetOpen(true)}
                title="Reset Demo"
                aria-label="Reset Demo"
                className="flex h-10 items-center justify-center gap-2 rounded-[10px] px-2.5 text-ink-muted transition-colors hover:bg-slate-100 hover:text-ink"
              >
                <RotateCcw
                  size={16}
                  strokeWidth={1.8}
                />

                
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 xl:hidden">
            <ViewSwitcher />

            <button
              type="button"
              role="switch"
              aria-checked={shadowMode}
              onClick={() =>
                setOperatingMode(
                  shadowMode ? "WALLET" : "SHADOW"
                )
              }
              className="flex items-center gap-2 text-xs font-medium text-ink-secondary lg:hidden"
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",

                  shadowMode
                    ? "bg-paytm-cyan"
                    : "bg-slate-300"
                )}
              />

              Shadow mode
            </button>
          </div>
        </div>
      </header>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset demo workspace?"
        description="Restore the original fleet data."
        icon={<RotateCcw size={19} />}
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setResetOpen(false)}
              disabled={isResetting}
            >
              Cancel
            </Button>

            <Button
              variant="primary"
              loading={isResetting}
              loadingText="Resetting"
              onClick={() => void handleReset()}
            >
              Reset Demo
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-ink-secondary">
          This will remove your demo payments, uploaded
          receipts, offline submissions and policy changes.
          The original five drivers and transaction history
          will be restored.
        </p>
      </Modal>
    </>
  );
}

// ============================================================
// Shadow Mode Banner
// ============================================================

function ShadowModeBanner() {
  const { state, setOperatingMode } =
    useFieldPay();

  if (state.operatingMode !== "SHADOW") {
    return null;
  }

  return (
    <div className="border-b border-[#D4EAF7] bg-[#EFF9FF]">
      <div className="mx-auto flex max-w-[1800px] items-start gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <FlaskConical
          size={18}
          className="mt-0.5 shrink-0 text-paytm-navy"
        />

        <div className="flex-1">
          <p className="text-[13px] font-semibold text-paytm-navy">
            Shadow-mode pilot · Weeks 1–2
          </p>

          <p className="mt-0.5 text-xs leading-5 text-ink-secondary">
            Verify existing cash and UPI expenses while
            partner-bank KYC is completed. Driver wallet
            balances remain unchanged.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOperatingMode("WALLET")}
          className="shrink-0 rounded-lg p-1.5 text-paytm-navy hover:bg-white"
          aria-label="Exit shadow mode"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

// ============================================================
// Merchant Workspace Header
// ============================================================

function MerchantHeader() {
  const { state } = useFieldPay();

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] border border-line bg-white text-paytm-navy shadow-card">
          <Building2
            size={23}
            strokeWidth={1.7}
          />
        </div>

        <div className="min-w-0">
          <h1 className="text-[19px] leading-7 font-semibold tracking-[-0.035em] text-ink sm:text-[22px]">
            {state.merchant.businessName}
          </h1>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
            <span className="flex items-center gap-1">
              <MapPin size={12} />

              {state.merchant.locality}, MH
            </span>

            <span className="h-1 w-1 rounded-full bg-slate-300" />

            <span className="flex items-center gap-1">
              <Truck size={13} />

              {state.drivers.filter(isDriverOperational).length}
              {" "}active delivery vans
            </span>
          </div>
        </div>
      </div>

      <Badge
        variant="success"
        dot
        size="md"
      >
        FieldPay Active
      </Badge>
    </div>
  );
}

// ============================================================
// Owner Navigation
// ============================================================

function OwnerNavigation() {
  const { ui, setOwnerTab } = useFieldPay();

  const { totalCount } = useOwnerReviews();

  return (
    <nav
      aria-label="Owner workspace"
      className="hide-scrollbar mb-6 flex items-center gap-5 overflow-x-auto border-b border-line sm:gap-7"
    >
      {OWNER_TABS.map((tab) => {
        const Icon = tab.icon;

        const active =
          ui.activeOwnerTab === tab.id;

        return (
          <button
            type="button"
            key={tab.id}
            aria-current={
              active ? "page" : undefined
            }
            onClick={() =>
              setOwnerTab(tab.id)
            }
            className={cn(
              "relative flex shrink-0 items-center gap-2",

              "pb-3.5",

              "text-[13px] font-medium",

              "transition-colors duration-150",

              active
                ? "text-paytm-navy"
                : "text-ink-muted hover:text-ink"
            )}
          >
            <Icon
              size={16}
              strokeWidth={1.8}
            />

            {tab.label}

            {tab.id === "audit" &&
              totalCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800">
                  {totalCount}
                </span>
              )}

            {active && (
              <span className="absolute right-0 bottom-0 left-0 h-[3px] rounded-t-full bg-paytm-navy" />
            )}
          </button>
        );
      })}
    </nav>
  );
}

// ============================================================
// Workspace Overview
// ============================================================

function WorkspaceOverview() {
  const {
    state,
    setOwnerTab,
    ui,
  } = useFieldPay();

  const metrics = selectDashboardMetrics(state);

  const activeDrivers = state.drivers.filter(
  isDriverOperational
);

const availableWalletBalance =
  activeDrivers.reduce(
    (total, driver) =>
      total + driver.wallet.balance,
    0
  );

const pendingRecallAmount =
  getTotalPendingRecallAmount(state);

const frozenWalletBalance =
  state.drivers
    .filter(
      (driver) =>
        getDriverLifecycleStatus(driver) ===
        "FROZEN"
    )
    .reduce(
      (total, driver) =>
        total + driver.wallet.balance,
      0
    );

  const cards = [
    {
      label: "Monthly fleet spend",

      value: formatCurrency(
        metrics.monthlyFleetSpend
      ),

      description: "30-day expense history",

      icon: Wallet,

      color: "text-paytm-navy",
    },
    {
      label: "Available wallet pool",

      value: formatCurrency(
        availableWalletBalance
      ),

      description: `${activeDrivers.length} active driver ${
        activeDrivers.length === 1
          ? "wallet"
          : "wallets"
      }`,

      icon: Landmark,

      color: "text-paytm-navy",
    },
    {
      label: "Needs review",

      value: String(metrics.pendingReviewCount),

      description:
        `${metrics.yellowCount} quick checks · ${metrics.redCount} flagged`,

      icon: AlertCircle,

      color: "text-amber-600",
    },
    {
      label: "Potential GST credit",

      value: formatCurrency(
        metrics.potentialRecoverableItc
      ),

      description: "From cleared invoices",

      icon: ReceiptText,

      color: "text-emerald-600",
    },
  ];

  return (
    <div className="space-y-5">
      <div
        className={cn(
          "grid grid-cols-2 gap-3 sm:gap-4",

          ui.viewMode === "owner"
            ? "lg:grid-cols-4"
            : "2xl:grid-cols-4"
        )}
      >
        {cards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.label}
              className="fieldpay-card p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink-muted sm:text-[13px]">
                  {card.label}
                </p>

                <Icon
                  size={17}
                  strokeWidth={1.8}
                  className={cn(
                    "hidden shrink-0 sm:block",
                    card.color
                  )}
                />
              </div>

              <p className="amount mt-3 text-[23px] leading-8 font-semibold text-ink sm:text-[27px]">
                {card.value}
              </p>

              <p className="mt-1.5 text-[11px] leading-4 text-ink-muted sm:text-xs">
                {card.description}
              </p>
            </div>
          );
        })}
      </div>

       {(pendingRecallAmount > 0 ||
          frozenWalletBalance > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-100 bg-amber-50/60 px-5 py-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <Clock3 size={18} />
              </div>

              <div>
                <p className="text-[13px] font-semibold text-amber-900">
                  Funds awaiting offboarding
                </p>

                <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs text-amber-800">
                  {frozenWalletBalance > 0 && (
                    <span>
                      Frozen wallets{" "}
                      <strong>
                        {formatCurrency(
                          frozenWalletBalance
                        )}
                      </strong>
                    </span>
                  )}

                  {pendingRecallAmount > 0 && (
                    <span>
                      Pending recall{" "}
                      <strong>
                        {formatCurrency(
                          pendingRecallAmount
                        )}
                      </strong>
                    </span>
                  )}
                </div>

                <p className="mt-1 text-[11px] leading-5 text-amber-700">
                  These funds are excluded from the
                  available wallet pool.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setOwnerTab("policies")
              }
              className="flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline"
            >
              Manage drivers

              <ChevronRight size={14} />
            </button>
          </div>
        )}

        <OverviewTab />

      <div className="fieldpay-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
          <div>
            <h2 className="section-title">
              Fleet wallets
            </h2>

            <p className="section-description mt-1">
              Available balance by driver
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              setOwnerTab("policies")
            }
            className="flex items-center gap-1 text-xs font-medium text-paytm-blue hover:underline"
          >
            Manage

            <ChevronRight size={14} />
          </button>
        </div>

        <div className="divide-y divide-line">
          {activeDrivers.length === 0 && (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-paytm-navy">
                <Truck size={23} />
              </div>

              <h3 className="mt-4 text-sm font-semibold text-ink">
                No active driver wallets
              </h3>

              <p className="mt-1.5 max-w-xs text-xs leading-5 text-ink-muted">
                Add a driver or complete a pending
                verification to activate a wallet.
              </p>

              <Button
                size="sm"
                className="mt-4"
                onClick={() =>
                  setOwnerTab("policies")
                }
              >
                Manage drivers
              </Button>
            </div>
          )}

          {activeDrivers.map((driver) => {
            const vehicle = state.vehicles.find(
              (item) =>
                item.id === driver.vehicleId
            );

            return (
              <div
                key={driver.id}
                className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50 sm:px-6"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EAF2FC] text-[13px] font-semibold text-paytm-navy">
                    {driver.initials}
                  </div>

                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-ink">
                      {driver.name}
                    </p>

                    <p className="mt-1 text-xs text-ink-muted">
                      {vehicle?.vehicleNumber}
                    </p>
                  </div>
                </div>

                <div className="hidden flex-1 px-6 md:block">
                  <p className="text-[13px] text-ink-secondary">
                    {vehicle?.model}
                  </p>

                  <p className="mt-1 text-xs text-ink-muted">
                    {vehicle?.route}
                  </p>
                </div>

                <div className="text-right">
                  <p className="amount text-[15px] font-semibold text-ink">
                    {formatCurrency(
                      driver.wallet.balance
                    )}
                  </p>

                  <p className="mt-1 text-[11px] text-ink-muted">
                    Available
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2 px-1 text-xs text-ink-muted">
        <ShieldCheck
          size={15}
          className="text-emerald-600"
        />

        <span>
          No background GPS tracking
        </span>
      </div>
    </div>
  );
}

// ============================================================
// Owner Console
// ============================================================

function OwnerConsole() {
  const { ui } = useFieldPay();

  return (
    <section className="min-w-0">
      <MerchantHeader />

      <OwnerNavigation />

      {ui.activeOwnerTab === "overview" && (
        <WorkspaceOverview />
      )}

      {ui.activeOwnerTab === "audit" && (
        <AuditTab />
      )}

      {ui.activeOwnerTab === "policies" && (
        <PoliciesTab />
      )}

      {ui.activeOwnerTab === "gst" && (
        <GstTab />
      )}
    </section>
  );
}

// ============================================================
// Driver Mobile Lifecycle Guard
// ============================================================

function DriverMobileGuard({
  offlineSync,
}: {
  offlineSync: ReturnType<typeof useOfflineSync>;
}) {
  const {
    state,
    ui,
    selectDriver,
    setOwnerTab,
    setViewMode,
  } = useFieldPay();

  const activeDrivers = state.drivers.filter(
    isDriverOperational
  );

  const selectedDriverAvailable =
    activeDrivers.some(
      (driver) =>
        driver.id === ui.selectedDriverId
    );

  const fallbackDriverId =
    activeDrivers[0]?.id;

  useEffect(() => {
    if (
      !selectedDriverAvailable &&
      fallbackDriverId
    ) {
      selectDriver(fallbackDriverId);
    }
  }, [
    selectedDriverAvailable,
    fallbackDriverId,
    selectDriver,
  ]);

  if (activeDrivers.length === 0) {
    return (
      <aside className="mx-auto w-full max-w-[410px]">
        <div className="mb-4 flex items-center gap-2 px-1">
          <Smartphone
            size={17}
            className="text-ink-muted"
          />

          <h2 className="text-[13px] font-semibold text-ink-secondary">
            Driver Mobile
          </h2>
        </div>

        <div className="rounded-[32px] border border-slate-200 bg-white p-2 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
          <div className="flex min-h-[460px] flex-col items-center justify-center rounded-[25px] border border-slate-100 px-7 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-50 text-paytm-navy">
              <Wallet size={29} />
            </div>

            <h3 className="mt-5 text-base font-semibold text-ink">
              No active wallets
            </h3>

            <p className="mt-2 max-w-[260px] text-[13px] leading-6 text-ink-muted">
              Add a new driver or complete
              verification to start making
              wallet payments.
            </p>

            <Button
              size="sm"
              className="mt-5"
              onClick={() => {
                setViewMode("owner");

                setOwnerTab("policies");
              }}
            >
              Manage drivers
            </Button>

            <div className="mt-6 flex items-center gap-1.5 text-[11px] text-ink-muted">
              <ShieldCheck
                size={14}
                className="text-emerald-600"
              />

              Historical records preserved
            </div>
          </div>
        </div>
      </aside>
    );
  }

  if (!selectedDriverAvailable) {
    return (
      <div className="flex min-h-[350px] items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-paytm-cyan" />
      </div>
    );
  }

  return (
    <DriverMobile
      key={ui.selectedDriverId}
      offlineSync={offlineSync}
    />
  );
}

// ============================================================
// Driver Mobile Preview
// ============================================================

function DriverMobile({
  offlineSync,
}: {
  offlineSync: ReturnType<typeof useOfflineSync>;
}) {
  const {
    state,
    ui,
    selectDriver,
  } = useFieldPay();

  const {
    driver,
    vehicle,
    wallet,
    policy,
  } = useSelectedDriver();

  const {
    dailySpend,
    remainingDailySpend,
  } = useDriverWallet();

   const [driverTab, setDriverTab] = useState<
    "pay" | "proofs"
  >("pay");

  const { all: driverProofs } = useProofQueue();

  const actionableProofs = driverProofs.filter(
    (transaction) =>
      transaction.status === "PROOF_PENDING" ||
      transaction.status === "PROOF_REQUESTED" ||
      transaction.status === "VERIFICATION_FAILED" ||
      transaction.status === "OVERDUE"
  );

  const totalCount = actionableProofs.length;

  const overdueCount = actionableProofs.filter(
    (transaction) =>
      transaction.status === "OVERDUE"
  ).length;

  

  return (
    <aside className="mx-auto w-full max-w-[410px]">
      <div className="mb-4 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <Smartphone
            size={17}
            className="text-ink-muted"
          />

          <h2 className="text-[13px] font-semibold text-ink-secondary">
            Driver Mobile
          </h2>
        </div>

        <Badge
          variant={
            ui.isOfflineMode ? "warning" : "success"
          }
          dot
          size="sm"
        >
          {ui.isOfflineMode
            ? "Offline"
            : "Connected"}
        </Badge>
      </div>

      <div
        className={cn(
          "overflow-hidden rounded-[32px]",

          "border border-slate-200",

          "bg-white p-2",

          "shadow-[0_8px_30px_rgba(15,23,42,0.06)]"
        )}
      >
                <div
          className={cn(
            "fieldpay-scroll rounded-[25px]",

            "border border-slate-100 bg-white",

            "overflow-x-hidden overflow-y-auto",

            ui.viewMode === "split"
              ? "xl:max-h-[calc(100dvh-175px)]"
              : "max-h-none"
          )}
        >
          <div className="px-5 pt-5 pb-6">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-[-0.06em]">
                  <span className="text-paytm-navy">
                    Pay
                  </span>

                  <span className="text-paytm-cyan">
                    tm
                  </span>
                </span>

                <span className="text-sm font-semibold text-ink">
                  FieldPay
                </span>
              </div>

              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-paytm-light text-xs font-semibold text-paytm-navy">
                {driver.initials}
              </div>
            </div>

            <label
              htmlFor="driver-switcher"
              className="mb-2 block text-xs font-medium text-ink-muted"
            >
              Select driver
            </label>

            <div className="relative">
              <select
                id="driver-switcher"
                value={driver.id}
                onChange={(event) => {
                  selectDriver(event.target.value);

                  setDriverTab("pay");
                }}
                className="fieldpay-input appearance-none pr-10 font-medium"
              >
                {state.drivers
                .filter(isDriverOperational)
                .map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                  >
                    {item.name}
                  </option>
                ))}
              </select>

              <ChevronDown
                size={16}
                className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted"
              />
            </div>

            <div className="mt-3 flex items-center gap-2 text-xs text-ink-muted">
              <Truck size={14} />

              <span>{vehicle.vehicleNumber}</span>

              <span>·</span>

              <span>{vehicle.model}</span>
            </div>

            <div className="mt-5 rounded-[18px] border border-[#DCEBF8] bg-[#F0F8FF] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-paytm-navy">
                  Available balance
                </span>

                <Wallet
                  size={19}
                  strokeWidth={1.7}
                  className="text-paytm-navy"
                />
              </div>

              <p className="amount mt-2 text-[36px] font-semibold tracking-[-0.045em] text-paytm-navy">
                {formatCurrency(wallet.balance)}
              </p>

              <div className="mt-2.5">
                <KycBadge
                  status={wallet.kycStatus}
                />
              </div>

              <div className="mt-5 border-t border-[#DCEBF8] pt-4">
                <FinancialProgressBar
                  label="Wallet limit"
                  amount={wallet.balance}
                  limit={wallet.maximumBalance}
                  variant="brand"
                  size="xs"
                />
              </div>
            </div>

                        {/* Driver Navigation */}

            <div
              role="tablist"
              aria-label="Driver workspace"
              className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={driverTab === "pay"}
                aria-controls="driver-pay-panel"
                onClick={() => setDriverTab("pay")}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2",

                  "rounded-[10px] text-[13px] font-semibold",

                  "transition-colors duration-150",

                  driverTab === "pay"
                    ? "bg-white text-paytm-navy shadow-sm"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                <Wallet
                  size={17}
                  strokeWidth={1.8}
                />

                {state.operatingMode === "SHADOW"
                  ? "Record"
                  : "Pay Now"}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={driverTab === "proofs"}
                aria-controls="driver-proofs-panel"
                onClick={() => setDriverTab("proofs")}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2",

                  "rounded-[10px] text-[13px] font-semibold",

                  "transition-colors duration-150",

                  driverTab === "proofs"
                    ? "bg-white text-paytm-navy shadow-sm"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                <ClipboardCheck
                  size={17}
                  strokeWidth={1.8}
                />

                Proofs

                {totalCount > 0 && (
                  <span
                    aria-live="polite"
                    aria-label={
                      overdueCount > 0
                        ? `${totalCount} proofs requiring attention, ${overdueCount} overdue`
                        : `${totalCount} pending proofs`
                    }
                    title={
                      overdueCount > 0
                        ? `${overdueCount} overdue · ${totalCount} requiring attention`
                        : `${totalCount} proofs requiring attention`
                    }
                    className={cn(
                      "flex h-5 min-w-5 items-center justify-center",

                      "rounded-full px-1.5 text-[11px] font-semibold",

                      "transition-colors duration-200",

                      overdueCount > 0
                        ? "bg-rose-100 text-rose-700"
                        : "bg-amber-100 text-amber-800"
                    )}
                  >
                    {totalCount}
                  </span>
                )}
              </button>
            </div>

            {/* Pay Now Panel */}

            <div
              id="driver-pay-panel"
              role="tabpanel"
              hidden={driverTab !== "pay"}
            >
              <div className="mt-5">
                <FinancialProgressBar
                  label="Today's spending"
                  amount={dailySpend}
                  limit={policy.dailySpendCap}
                  size="sm"
                />

                <p className="mt-2 text-xs text-ink-muted">
                  {formatCurrency(remainingDailySpend)}
                  {" "}available to spend today
                </p>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <span className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] font-medium text-ink-secondary">
                  <Fuel
                    size={13}
                    strokeWidth={1.8}
                  />

                  Diesel ≤{" "}
                  {formatCurrency(
                    policy.maxSingleDieselFill
                  )}
                </span>

                <span className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] font-medium text-ink-secondary">
                  <ReceiptText
                    size={13}
                    strokeWidth={1.8}
                  />

                  Bhatta ≤{" "}
                  {formatCurrency(
                    policy.dailyBhattaCap
                  )}
                </span>
              </div>

              <DriverCheckout
                key={`${driver.id}-${state.initializedAt}-${state.operatingMode}`}
              />
            </div>

            {/* Proofs Panel */}

            <div
              id="driver-proofs-panel"
              role="tabpanel"
              hidden={driverTab !== "proofs"}
            >
              <DriverProofQueue
                key={`${driver.id}-${state.initializedAt}`}
                offlineSync={offlineSync}
              />
            </div>
            </div>

          <div className="flex items-center justify-center gap-1.5 border-t border-line bg-slate-50/70 px-4 py-4">
            <ShieldCheck
              size={13}
              className="text-emerald-600"
            />

            <span className="text-[11px] text-ink-muted">
              Merchant-funded wallet
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}

// ============================================================
// Main Application Shell
// ============================================================

export default function AppShell() {
  const { ui } = useFieldPay();

  const offlineSync = useOfflineSync();

  const showOwner = ui.viewMode !== "driver";

  const showDriver = ui.viewMode !== "owner";

  const splitMode = ui.viewMode === "split";

  return (
    <div className="min-h-screen bg-canvas">
      <Header />

      <ShadowModeBanner />

      <main
        className={cn(
          "mx-auto w-full",

          "px-4 py-6 sm:px-6 sm:py-8 lg:px-8",

          splitMode
            ? "max-w-[1800px]"
            : "max-w-[1440px]"
        )}
      >
        <div
          className={cn(
            splitMode &&
              "grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_400px]"
          )}
        >
          {showOwner && (
            <OwnerConsole />
          )}

          {showDriver && (
            <div
              className={cn(
                "min-w-0",

                splitMode &&
                  "xl:border-l xl:border-line xl:pl-7"
              )}
            >
              <DriverMobileGuard
                offlineSync={offlineSync}
              />
            </div>
          )}
        </div>
      </main>

      <ToastContainer />
    </div>
  );
}


// ============================================================
// Spending Policy Configuration
// ============================================================

const POLICY_MONEY_FIELDS = [
  {
    key: "weeklyBudget",
    label: "Weekly budget",
  },
  {
    key: "dailySpendCap",
    label: "Daily spending limit",
  },
  {
    key: "maxSingleDieselFill",
    label: "Maximum diesel fill",
  },
  {
    key: "dailyBhattaCap",
    label: "Daily bhatta",
  },
  {
    key: "requirePhotoAbove",
    label: "Receipt required above",
  },
] as const;

// ============================================================
// Category Selection
// ============================================================

function CategorySelector({
  label,
  selected,
  onChange,
}: {
  label: string;
  selected: ExpenseCategory[];
  onChange: (categories: ExpenseCategory[]) => void;
}) {
  function toggle(category: ExpenseCategory) {
    if (selected.includes(category)) {
      onChange(
        selected.filter(
          (item) => item !== category
        )
      );
    } else {
      onChange([...selected, category]);
    }
  }

  return (
    <div>
      <p className="fieldpay-label">
        {label}
      </p>

      <div className="flex flex-wrap gap-2">
        {EXPENSE_CATEGORIES.map((category) => {
          const active = selected.includes(category);

          return (
            <button
              type="button"
              key={category}
              aria-pressed={active}
              onClick={() => toggle(category)}
              className={cn(
                "flex items-center gap-1.5",

                "rounded-lg border px-3 py-2",

                "text-xs font-medium",

                "transition-colors",

                active
                  ? "border-[#B9E6F7] bg-paytm-light text-paytm-navy"
                  : "border-line bg-white text-ink-muted hover:bg-slate-50"
              )}
            >
              {active && <Check size={13} />}

              {CATEGORY_LABELS[category]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================
// AI Policy Preview
// ============================================================

function PolicyPreview({
  compiled,
  onApply,
  onCancel,
}: {
  compiled: CompiledPolicy;
  onApply: (
    changes: PolicyChanges,
    summary: string
  ) => void;
  onCancel: () => void;
}) {
  const { state } = useFieldPay();

  const original = compiled.changes;

  const affectedDrivers =
    compiled.targetDriver === "ALL"
      ? state.drivers.filter(
          (driver) => driver.isActive
        )
      : state.drivers.filter(
          (driver) =>
            driver.id === compiled.targetDriver
        );

  const [draft, setDraft] =
    useState<PolicyChanges>(() => ({
      ...original,
    }));

  const [amounts, setAmounts] = useState<
    Record<string, string>
  >({});

  const validationErrors: string[] = [];

  const finalChanges: PolicyChanges = {
    ...draft,
  };

  if (draft.categoryPhotoThresholds) {
    finalChanges.categoryPhotoThresholds = {
      ...draft.categoryPhotoThresholds,
    };
  }

  function readAmount(
    key: string,
    originalAmount: number,
    label: string
  ): number {
    const raw = amounts[key];

    if (raw === undefined) {
      return originalAmount;
    }

    if (
      !raw.trim() ||
      !/^\d+(\.\d{1,2})?$/.test(raw.trim())
    ) {
      validationErrors.push(
        `Enter a valid amount for ${label.toLowerCase()}.`
      );

      return originalAmount;
    }

    const parsed = parseMoney(raw);

    if (
      parsed === null ||
      parsed < 0 ||
      parsed > 20000000
    ) {
      validationErrors.push(
        `${label} must be between ₹0 and ₹2,00,000.`
      );

      return originalAmount;
    }

    return parsed;
  }

  for (const field of POLICY_MONEY_FIELDS) {
    const initial = original[field.key];

    if (initial === undefined) {
      continue;
    }

    finalChanges[field.key] = readAmount(
      field.key,
      initial,
      field.label
    );
  }

  for (const category of EXPENSE_CATEGORIES) {
    const initial =
      original.categoryPhotoThresholds?.[
        category
      ];

    if (initial === undefined) {
      continue;
    }

    finalChanges.categoryPhotoThresholds ??= {};

    finalChanges.categoryPhotoThresholds[
      category
    ] = readAmount(
      `photo-${category}`,
      initial,
      `${CATEGORY_LABELS[category]} photo threshold`
    );
  }

  for (const key of [
    "nightWindowStart",
    "nightWindowEnd",
  ] as const) {
    const value = finalChanges[key];

    if (
      value !== undefined &&
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)
    ) {
      validationErrors.push(
        "Enter a valid night restriction time."
      );
    }
  }

  function categoriesMatch(
    first: ExpenseCategory[] | undefined,
    second: ExpenseCategory[] | undefined
  ) {
    if (!first || !second) {
      return first === second;
    }

    return (
      first.length === second.length &&
      first.every((item) =>
        second.includes(item)
      )
    );
  }

  const moneyEdited = POLICY_MONEY_FIELDS.some(
    (field) =>
      finalChanges[field.key] !==
      original[field.key]
  );

  const thresholdEdited =
    EXPENSE_CATEGORIES.some(
      (category) =>
        finalChanges.categoryPhotoThresholds?.[
          category
        ] !==
        original.categoryPhotoThresholds?.[
          category
        ]
    );

  const timeEdited =
    finalChanges.nightWindowStart !==
      original.nightWindowStart ||
    finalChanges.nightWindowEnd !==
      original.nightWindowEnd;

  const categoriesEdited =
    !categoriesMatch(
      finalChanges.allowedCategories,
      original.allowedCategories
    ) ||
    !categoriesMatch(
      finalChanges.allowedNightCategories,
      original.allowedNightCategories
    );

  const edited =
    moneyEdited ||
    thresholdEdited ||
    timeEdited ||
    categoriesEdited;

  const hasDraftEdits =
    edited ||
    Object.keys(amounts).length > 0;

  for (const driver of affectedDrivers) {
    try {
      applyPolicyChanges(
        driver.policy,
        finalChanges,
        compiled.inputType === "AUDIO"
          ? "AI_VOICE"
          : "AI_TEXT",
        compiled.compiledAt
      );
    } catch (error) {
      validationErrors.push(
        `${driver.name}: ${
          error instanceof Error
            ? error.message
            : "Invalid spending rule."
        }`
      );
    }
  }

  function resetSuggestions() {
    setDraft({
      ...original,
    });

    setAmounts({});
  }

  function updateAmount(
    key: string,
    value: string
  ) {
    setAmounts((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function currentValue(
    values: string[]
  ): string {
    const unique = [...new Set(values)];

    if (unique.length === 0) {
      return "Unavailable";
    }

    return unique.length === 1
      ? unique[0]
      : "Varies by driver";
  }

  function categoryNames(
    categories: ExpenseCategory[]
  ) {
    return (
      categories
        .map(
          (category) =>
            CATEGORY_LABELS[category]
        )
        .join(", ") || "None"
    );
  }

  function buildSummary() {
    const parts: string[] = [];

    for (const field of POLICY_MONEY_FIELDS) {
      const value = finalChanges[field.key];

      if (value !== undefined) {
        parts.push(
          `${field.label} ${formatCurrency(value)}`
        );
      }
    }

    if (
      finalChanges.nightWindowStart !== undefined
    ) {
      parts.push(
        `Night starts ${finalChanges.nightWindowStart}`
      );
    }

    if (
      finalChanges.nightWindowEnd !== undefined
    ) {
      parts.push(
        `Night ends ${finalChanges.nightWindowEnd}`
      );
    }

    if (finalChanges.allowedCategories) {
      parts.push(
        `Allowed expenses ${categoryNames(
          finalChanges.allowedCategories
        )}`
      );
    }

    if (finalChanges.allowedNightCategories) {
      parts.push(
        `Allowed at night ${categoryNames(
          finalChanges.allowedNightCategories
        )}`
      );
    }

    for (const category of EXPENSE_CATEGORIES) {
      const value =
        finalChanges.categoryPhotoThresholds?.[
          category
        ];

      if (value !== undefined) {
        parts.push(
          `${CATEGORY_LABELS[category]} photo above ${formatCurrency(value)}`
        );
      }
    }

    const target =
      compiled.targetDriver === "ALL"
        ? "All active drivers"
        : affectedDrivers[0]?.name ?? "Driver";

    return `${target} · ${parts.join(" · ")}`;
  }

  function handleApply() {
    if (
      validationErrors.length > 0 ||
      affectedDrivers.length === 0
    ) {
      return;
    }

    onApply(
      finalChanges,
      edited
        ? `Owner edited AI suggestion · ${buildSummary()}`
        : compiled.summary
    );
  }

  function editedBadge() {
    return (
      <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
        Edited
      </span>
    );
  }

  function amountRow(
  key: string,
  label: string,
  initial: number,
  proposed: number
) {
  const isEdited = proposed !== initial;

  return (
    <div
      key={key}
      className="flex items-center justify-between gap-4 border-b border-slate-100 py-3.5 last:border-0"
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[13px] font-medium text-ink">
          {label}
        </p>

        {isEdited && editedBadge()}
      </div>

      <div
        className={cn(
          "flex h-11 w-[140px] shrink-0 items-center rounded-xl border bg-white px-3.5",

          "transition-all duration-150",

          "focus-within:border-paytm-cyan focus-within:ring-2 focus-within:ring-sky-100",

          isEdited
            ? "border-sky-300 bg-sky-50/30"
            : "border-slate-200"
        )}
      >
        <span className="mr-2 text-sm font-medium text-slate-500">
          ₹
        </span>

        <input
          type="text"
          inputMode="decimal"
          aria-label={label}
          maxLength={12}
          value={
            amounts[key] ??
            String(toRupees(initial))
          }
          onChange={(event) =>
            updateAmount(
              key,
              event.target.value
            )
          }
          className="amount w-full min-w-0 bg-transparent text-right text-[15px] font-semibold text-paytm-navy outline-none"
        />
      </div>
    </div>
  );
}

 return (
  <div className="mt-5 overflow-hidden rounded-2xl border border-[#CDE9F7] bg-[#F5FBFF]">
    {/* Header */}

    <div className="px-4 pt-5 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck
            size={18}
            className="text-paytm-navy"
          />

          <h3 className="text-sm font-semibold text-paytm-navy">
            Review & edit spending rules
          </h3>
        </div>

        <Badge variant="brand">
          {affectedDrivers.length} driver
          {affectedDrivers.length !== 1
            ? "s"
            : ""}
        </Badge>
      </div>

      <p className="mt-2 text-[13px] leading-5 text-ink-secondary">
        Check the suggested rules and adjust
        anything before applying.
      </p>
    </div>

    {/* Policy Editor */}

    <div className="mx-4 mt-4 rounded-xl border border-slate-200 bg-white sm:mx-5">
      {/* Driver Details */}

      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF5FF] text-xs font-semibold text-paytm-navy">
            {compiled.targetDriver === "ALL"
              ? "ALL"
              : affectedDrivers[0]?.name
                  .split(" ")
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((word) => word[0])
                  .join("")
                  .toUpperCase() ?? "DR"}
          </div>

          <div>
            <p className="text-sm font-semibold text-ink">
              {compiled.targetDriver === "ALL"
                ? "All active drivers"
                : affectedDrivers[0]?.name ??
                  "Driver unavailable"}
            </p>

            <p className="mt-0.5 text-xs text-ink-muted">
              {compiled.targetDriver === "ALL"
                ? "Fleet-wide spending policy"
                : "Individual spending policy"}
            </p>
          </div>
        </div>

        <span className="rounded-md bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-paytm-navy">
          AI assisted
        </span>
      </div>

      {/* Editable Fields */}

      <div className="px-4">
        {POLICY_MONEY_FIELDS.map((field) => {
          const initial = original[field.key];

          if (initial === undefined) {
            return null;
          }

          return amountRow(
            field.key,
            field.label,
            initial,
            finalChanges[field.key] ?? initial
          );
        })}

        {/* Night Restrictions */}

        {(original.nightWindowStart !== undefined ||
          original.nightWindowEnd !== undefined) && (
          <div className="border-b border-slate-100 py-4">
            <div className="mb-3 flex items-center gap-2">
              <p className="text-[13px] font-medium text-ink">
                Night restrictions
              </p>

              {timeEdited && editedBadge()}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  "nightWindowStart",
                  "nightWindowEnd",
                ] as const
              ).map((field) => {
                const hasSuggestion =
                  original[field] !== undefined;

                const existing = currentValue(
                  affectedDrivers.map(
                    (driver) =>
                      driver.policy[field]
                  )
                );

                return (
                  <label key={field}>
                    <span className="mb-1.5 block text-xs text-ink-muted">
                      {field === "nightWindowStart"
                        ? "From"
                        : "Until"}
                    </span>

                    {hasSuggestion ? (
                      <input
                        type="time"
                        value={draft[field] ?? ""}
                        onChange={(event) => {
                          const value =
                            event.target.value;

                          setDraft((current) => ({
                            ...current,
                            [field]: value,
                          }));
                        }}
                        className="fieldpay-input"
                      />
                    ) : (
                      <div className="flex min-h-11 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-ink-secondary">
                        {existing}

                        <span className="ml-2 text-[10px] text-ink-muted">
                          Unchanged
                        </span>
                      </div>
                    )}
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* Allowed Expense Categories */}

        {original.allowedCategories !==
          undefined && (
          <div className="border-b border-slate-100 py-4">
            <CategorySelector
              label="Allowed expenses"
              selected={
                draft.allowedCategories ?? []
              }
              onChange={(categories) =>
                setDraft((current) => ({
                  ...current,
                  allowedCategories: categories,
                }))
              }
            />

            {!categoriesMatch(
              draft.allowedCategories,
              original.allowedCategories
            ) && (
              <div className="mt-2">
                {editedBadge()}
              </div>
            )}
          </div>
        )}

        {/* Night Categories */}

        {original.allowedNightCategories !==
          undefined && (
          <div className="border-b border-slate-100 py-4 last:border-0">
            <CategorySelector
              label="Allowed at night"
              selected={
                draft.allowedNightCategories ?? []
              }
              onChange={(categories) =>
                setDraft((current) => ({
                  ...current,
                  allowedNightCategories:
                    categories,
                }))
              }
            />

            {!categoriesMatch(
              draft.allowedNightCategories,
              original.allowedNightCategories
            ) && (
              <div className="mt-2">
                {editedBadge()}
              </div>
            )}

            {draft.allowedNightCategories
              ?.length === 0 && (
              <p className="mt-2 text-xs text-amber-700">
                All expenses will be restricted
                during night hours.
              </p>
            )}
          </div>
        )}

        {/* Category-Specific Receipt Rules */}

        {EXPENSE_CATEGORIES.map((category) => {
          const initial =
            original.categoryPhotoThresholds?.[
              category
            ];

          if (initial === undefined) {
            return null;
          }

          return amountRow(
            `photo-${category}`,
            `${CATEGORY_LABELS[category]} photo above`,
            initial,
            finalChanges.categoryPhotoThresholds?.[
              category
            ] ?? initial
          );
        })}
      </div>
    </div>

    {/* Original Instruction */}

    <details className="mx-4 mt-4 sm:mx-5">
      <summary className="cursor-pointer text-xs font-medium text-paytm-navy">
        {compiled.inputType === "AUDIO"
          ? "View voice transcript"
          : "View original instruction"}
      </summary>

      <p className="mt-2 rounded-xl border border-sky-100 bg-white p-3 text-xs leading-5 text-ink-secondary">
        {compiled.originalTranscript}
      </p>
    </details>

    {/* Fleet-wide Driver List */}

    {compiled.targetDriver === "ALL" && (
      <details className="mx-4 mt-3 sm:mx-5">
        <summary className="cursor-pointer text-xs font-medium text-paytm-navy">
          View affected drivers (
          {affectedDrivers.length})
        </summary>

        <div className="mt-2 flex flex-wrap gap-2">
          {affectedDrivers.map((driver) => (
            <span
              key={driver.id}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-ink-secondary"
            >
              {driver.name}
            </span>
          ))}
        </div>
      </details>
    )}

    {/* Validation Errors */}

    {validationErrors.length > 0 && (
      <div
        role="alert"
        className="mx-4 mt-4 rounded-xl border border-rose-100 bg-rose-50 p-3 text-xs leading-5 text-rose-700 sm:mx-5"
      >
        {[...new Set(validationErrors)].map(
          (message) => (
            <p key={message}>{message}</p>
          )
        )}
      </div>
    )}

    {/* Footer Actions */}

    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-sky-100 px-4 py-4 sm:px-5">
      <button
        type="button"
        disabled={!hasDraftEdits}
        onClick={resetSuggestions}
        className={cn(
          "text-xs font-medium transition-colors",

          hasDraftEdits
            ? "text-paytm-navy hover:underline"
            : "cursor-default text-slate-400"
        )}
      >
        Reset suggestions
      </button>

      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onCancel}
        >
          Cancel
        </Button>

        <Button
          size="sm"
          leftIcon={<Check size={16} />}
          onClick={handleApply}
          disabled={
            validationErrors.length > 0 ||
            affectedDrivers.length === 0
          }
        >
          Apply Rule
        </Button>
      </div>
    </div>
  </div>
);
}

// ============================================================
// Voice & Text Policy Compiler
// ============================================================

function VoicePolicyBar({
  onManual,
}: {
  onManual: () => void;
}) {
  const {
    state,
    updatePolicies,
    showToast,
  } = useFieldPay();

  const [command, setCommand] = useState("");

  const [audio, setAudio] =
    useState<AudioEvidence | null>(null);

  const [consent, setConsent] = useState(false);

  const [loading, setLoading] = useState(false);

  const [recorderKey, setRecorderKey] =
    useState(0);

  const [compiled, setCompiled] =
    useState<CompiledPolicy | null>(null);

  function resetRecording() {
    setAudio(null);

    setConsent(false);

    setRecorderKey((current) => current + 1);
  }

  async function compileRule() {
    if (loading) {
      return;
    }

    if (!command.trim() && !audio) {
      showToast(
        "WARNING",
        "Enter a spending rule",
        "Type a command or record your voice."
      );

      return;
    }

    if (audio && !consent) {
      showToast(
        "WARNING",
        "Voice consent required",
        "Please allow processing of your recording."
      );

      return;
    }

    setLoading(true);

    setCompiled(null);

    try {
      const response = await fetch(
        "/api/compile-policy",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            inputType: audio ? "AUDIO" : "TEXT",

            text: audio ? null : command.trim(),

            audio,

            consentGiven: audio ? consent : true,

            drivers: state.drivers
            .filter(isDriverOperational)
            .map((driver) => ({
              id: driver.id,
              name: driver.name,
            })),
          }),
        }
      );

      if (
        !response.headers
          .get("content-type")
          ?.includes("application/json")
      ) {
        throw new Error(
          "Policy service is unavailable."
        );
      }

      const result =
        (await response.json()) as CompilePolicyResponse;

      if (!result.success) {
        throw new Error(result.error.message);
      }

      setCompiled(result.data);

      if (audio) {
        resetRecording();
      }
    } catch (error) {
      showToast(
        "ERROR",
        "Unable to compile rule",

        error instanceof Error
          ? error.message
          : "Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function applyRule(
  changes: PolicyChanges,
  summary: string
) {
  if (!compiled) {
    return;
  }

  const success = updatePolicies(
    compiled.targetDriver,

    changes,

    compiled.inputType === "AUDIO"
      ? "AI_VOICE"
      : "AI_TEXT",

    summary,

    compiled.originalTranscript
  );

  if (success) {
    setCompiled(null);

    setCommand("");

    resetRecording();
  }
}

  return (
    <section className="fieldpay-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="section-title">
              Set spending rules
            </h2>

            <Badge
              variant="brand"
              size="sm"
            >
              AI assisted
            </Badge>
          </div>

          <p className="section-description mt-1">
            Speak or type in Hindi, Hinglish or English.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Plus size={16} />}
            onClick={onManual}
          >
            Manual Rule
          </Button>

          <AddDriverButton />
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-line bg-white p-3 transition-shadow focus-within:border-sky-400 focus-within:ring-3 focus-within:ring-sky-50">
        <textarea
          value={command}
          disabled={Boolean(audio) || loading}
          onChange={(event) => {
            setCommand(event.target.value);
            setCompiled(null);
          }}
          maxLength={1000}
          rows={2}
          placeholder="Ramesh ka daily limit ₹4,000 rakho aur diesel ₹3,500 se zyada allow mat karo…"
          className="w-full resize-none border-0 bg-transparent px-1 py-1 text-sm leading-6 text-ink outline-none focus-visible:outline-none disabled:opacity-50"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div
            className={
              audio
                ? "w-full"
                : "min-w-0 flex-1"
            }
          >
            <AudioRecorder
              key={recorderKey}
              mode="owner"
              compact
              disabled={loading}
              onChange={(recording) => {
                setAudio(recording);

                setCompiled(null);

                if (recording) {
                  setCommand("");
                }
              }}
            />
          </div>

          <Button
            size="md"
            loading={loading}
            loadingText="Compiling rule"
            leftIcon={<Wand2 size={16} />}
            onClick={() => void compileRule()}
            disabled={!command.trim() && !audio}
          >
            Compile Rule
          </Button>
        </div>

        {audio && (
          <label className="mt-3 flex cursor-pointer items-start gap-2 text-xs leading-5 text-ink-muted">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) =>
                setConsent(event.target.checked)
              }
              className="mt-1 accent-[#002970]"
            />

            Allow this recording to be processed
            by OpenAI to create spending rules.
          </label>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs text-ink-muted">
          Try an example
        </span>

        {EXAMPLE_POLICY_COMMANDS.map((example) => (
          <button
            key={example.id}
            type="button"
            disabled={loading}
            title={example.command}
            onClick={() => {
              resetRecording();

              setCommand(example.command);

              setCompiled(null);
            }}
            className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-sky-200 hover:bg-paytm-light hover:text-paytm-navy"
          >
            {example.label}
          </button>
        ))}
      </div>

      {compiled && (
        <PolicyPreview
          key={compiled.compiledAt}
          compiled={compiled}
          onApply={applyRule}
          onCancel={() => setCompiled(null)}
        />
      )}
    </section>
  );
}

// ============================================================
// Manual Policy Editor
// ============================================================

function ManualPolicyEditor({
  initialTarget,
  initialWeeklyBudget = null,
  onClose,
}: {
  initialTarget: PolicyTarget;
  initialWeeklyBudget?: number | null;
  onClose: () => void;
}) {
  const {
    state,
    updatePolicies,
    showToast,
  } = useFieldPay();

  const [target, setTarget] =
    useState<PolicyTarget>(initialTarget);

  const [changes, setChanges] =
    useState<PolicyChanges>({});

const [amounts, setAmounts] = useState<
  Record<string, string>
>(() => {
  const initialAmounts: Record<
    string,
    string
  > = {};

  if (
    initialWeeklyBudget !== null &&
    initialTarget !== "ALL"
  ) {
    initialAmounts.weeklyBudget =
      String(initialWeeklyBudget);
  }

  return initialAmounts;
});

const isCopilotReview =
  initialWeeklyBudget !== null &&
  initialTarget !== "ALL";

  const driver = state.drivers.find(
    (item) => item.id === target
  );

  const policy = driver?.policy;

  function handleSave() {
  if (
    isCopilotReview &&
    (
      !driver ||
      !isDriverOperational(driver) ||
      target !== initialTarget
    )
  ) {
    showToast(
      "ERROR",
      "Unable to apply recommendation",
      "The selected driver is no longer eligible for policy updates."
    );

    return;
  }

  if (
    isCopilotReview &&
    !amounts.weeklyBudget?.trim()
  ) {
    showToast(
      "ERROR",
      "Weekly budget required",
      "Enter a weekly budget before saving."
    );

    return;
  }

  const finalChanges: PolicyChanges = {
    ...changes,
  };

    for (const field of POLICY_MONEY_FIELDS) {
      const raw = amounts[field.key];

      if (raw === undefined || raw === "") {
        continue;
      }

      const amount = parseMoney(raw);

      if (amount === null) {
        showToast(
          "ERROR",
          "Invalid amount",
          `Check ${field.label.toLowerCase()}.`
        );

        return;
      }

      finalChanges[field.key] = amount;
    }

    const thresholds: Partial<
      Record<ExpenseCategory, number>
    > = {};

    for (const category of EXPENSE_CATEGORIES) {
      const raw = amounts[`photo-${category}`];

      if (raw === undefined || raw === "") {
        continue;
      }

      const amount = parseMoney(raw);

      if (amount === null) {
        showToast(
          "ERROR",
          "Invalid photo threshold"
        );

        return;
      }

      thresholds[category] = amount;
    }

    if (Object.keys(thresholds).length > 0) {
      finalChanges.categoryPhotoThresholds =
        thresholds;
    }

    const success = updatePolicies(
      target,

      finalChanges,

      "MANUAL",

      "Spending policy updated manually."
    );

    if (success) {
      onClose();
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={
        isCopilotReview
          ? "Review AI recommendation"
          : "Edit spending rules"
      }
      description={
        isCopilotReview
          ? "Review the proposed budget and confirm your changes."
          : "Changes apply immediately after saving."
      }
      icon={<SlidersHorizontal size={20} />}
      size="lg"
      footer={
        <>
          <Button
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>

          <Button
            onClick={handleSave}
            leftIcon={<Check size={16} />}
          >
            Save Rules
          </Button>
        </>
      }
    >
      <div className="space-y-5">
  {isCopilotReview && driver && (
    <div className="rounded-xl border border-sky-100 bg-[#F0F8FF] p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-100 bg-white text-[#002970]">
          <Wand2 size={17} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[13px] font-semibold text-[#002970]">
              FieldPay AI recommendation
            </p>

            <span className="rounded-md border border-sky-100 bg-white px-2 py-0.5 text-[10px] font-medium text-sky-700">
              Pending approval
            </span>
          </div>

          <p className="mt-1.5 text-xs leading-5 text-slate-600">
            The proposed weekly budget for{" "}
            <span className="font-semibold text-slate-800">
              {driver.name}
            </span>{" "}
            has been filled in below. You can
            adjust it before saving.
          </p>

          <p className="mt-2 text-[11px] leading-5 text-slate-500">
            Existing wallet funds remain
            unchanged. The updated target will
            be used for future funding.
          </p>
        </div>
      </div>
    </div>
  )}

  <div>
    <label
      htmlFor="policy-target"
            className="fieldpay-label"
          >
            Apply to
          </label>

          <select
            id="policy-target"
            value={target}
            disabled={isCopilotReview}
            onChange={(event) => {
              setTarget(event.target.value);

              setChanges({});

              setAmounts({});
            }}
            className="fieldpay-input"
          >
            <option value="ALL">
              All Drivers
            </option>

            {state.drivers
            .filter(isDriverOperational)
            .map((item) => (
              <option
                value={item.id}
                key={item.id}
              >
                {item.name}
              </option>
            ))}
          </select>
        </div>

        {target === "ALL" && (
          <div className="rounded-lg bg-paytm-light p-3 text-xs leading-5 text-paytm-navy">
            Only edited fields will change for all
            drivers. Untouched settings are preserved.
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {POLICY_MONEY_FIELDS.map((field) => (
            <label key={field.key}>
              <span className="fieldpay-label">
                {field.label}
              </span>

              <div className="relative">
                <IndianRupee
                  size={14}
                  className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
                />

                <input
                  type="number"
                  min="0"
                  max="200000"
                  step="0.01"
                  value={
                    amounts[field.key] ??
                    (
                      policy
                        ? String(
                            toRupees(
                              policy[field.key]
                            )
                          )
                        : ""
                    )
                  }
                  onChange={(event) =>
                    setAmounts((current) => ({
                      ...current,

                      [field.key]:
                        event.target.value,
                    }))
                  }
                  placeholder="Unchanged"
                  className="fieldpay-input"
                  style={{ paddingLeft: 32 }}
                />
              </div>
            </label>
          ))}
        </div>

        <div className="border-t border-line pt-5">
          <CategorySelector
            label={
              target === "ALL"
                ? "Allowed categories — leave untouched to preserve"
                : "Allowed categories"
            }
            selected={
              changes.allowedCategories ??
              policy?.allowedCategories ??
              []
            }
            onChange={(categories) =>
              setChanges((current) => ({
                ...current,

                allowedCategories: categories,
              }))
            }
          />
        </div>

        <div className="border-t border-line pt-5">
          <div className="mb-4 flex items-center gap-2">
            <Clock3
              size={16}
              className="text-ink-muted"
            />

            <h3 className="text-sm font-semibold text-ink">
              Night restrictions
            </h3>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-4">
            <label>
              <span className="fieldpay-label">
                Start time
              </span>

              <input
                type="time"
                value={
                  changes.nightWindowStart ??
                  policy?.nightWindowStart ??
                  ""
                }
                onChange={(event) =>
                  setChanges((current) => ({
                    ...current,

                    nightWindowStart:
                      event.target.value,
                  }))
                }
                className="fieldpay-input"
              />
            </label>

            <label>
              <span className="fieldpay-label">
                End time
              </span>

              <input
                type="time"
                value={
                  changes.nightWindowEnd ??
                  policy?.nightWindowEnd ??
                  ""
                }
                onChange={(event) =>
                  setChanges((current) => ({
                    ...current,

                    nightWindowEnd:
                      event.target.value,
                  }))
                }
                className="fieldpay-input"
              />
            </label>
          </div>

          <CategorySelector
            label="Allowed during night hours"
            selected={
              changes.allowedNightCategories ??
              policy?.allowedNightCategories ??
              []
            }
            onChange={(categories) =>
              setChanges((current) => ({
                ...current,

                allowedNightCategories:
                  categories,
              }))
            }
          />
        </div>

        <details className="rounded-xl border border-line p-4">
          <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] font-medium">
            Category-specific receipt limits

            <DownIcon size={16} />
          </summary>

          <div className="mt-4 grid grid-cols-2 gap-3">
            {EXPENSE_CATEGORIES.map((category) => {
              const key = `photo-${category}`;

              const existing =
                policy?.categoryPhotoThresholds[
                  category
                ];

              return (
                <label key={category}>
                  <span className="fieldpay-label">
                    {CATEGORY_LABELS[category]}
                  </span>

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Default"
                    value={
                      amounts[key] ??
                      (
                        existing !== undefined
                          ? String(toRupees(existing))
                          : ""
                      )
                    }
                    onChange={(event) =>
                      setAmounts((current) => ({
                        ...current,

                        [key]: event.target.value,
                      }))
                    }
                    className="fieldpay-input"
                  />
                </label>
              );
            })}
          </div>
        </details>
      </div>
    </Modal>
  );
}

// ============================================================
// Complete Policies & Drivers Tab
// ============================================================

function PoliciesTab() {
  const {
    state,
    showToast,
  } = useFieldPay();

  const [editingTarget, setEditingTarget] =
    useState<PolicyTarget | null>(null);

  const [copilotBudget, setCopilotBudget] =
    useState<number | null>(null);

  function closePolicyEditor() {
    setEditingTarget(null);
    setCopilotBudget(null);
  }

  // ==========================================================
  // Copilot → Driver spending policy review
  // ==========================================================

  useLayoutEffect(() => {
    function handleCopilotReview(
      event: Event
    ) {
      if (!(event instanceof CustomEvent)) {
        return;
      }

      const detail = event.detail;

      if (
        detail?.action !== "REVIEW_POLICY"
      ) {
        return;
      }

      event.preventDefault();

      const driver = state.drivers.find(
        (item) =>
          item.id === detail.driverId
      );

      if (!driver) {
        showToast(
          "ERROR",
          "Driver unavailable",
          "The selected driver could not be found."
        );

        return;
      }

      if (!isDriverOperational(driver)) {
        showToast(
          "ERROR",
          "Wallet unavailable",
          "Only active driver wallets can receive spending policy changes."
        );

        return;
      }

      const proposedBudget =
        detail.proposedBudget;

      if (
        typeof proposedBudget !== "number" ||
        !Number.isFinite(proposedBudget) ||
        proposedBudget <= 0 ||
        Math.round(proposedBudget * 100) >
          driver.wallet.maximumBalance
      ) {
        showToast(
          "ERROR",
          "Invalid budget recommendation",
          "Please review the proposed weekly budget."
        );

        return;
      }

      setCopilotBudget(proposedBudget);

      setEditingTarget(driver.id);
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
  }, [state.drivers, showToast]);

  const activeDrivers = state.drivers.filter(
  isDriverOperational
);

const pendingDrivers = state.drivers.filter(
  (driver) =>
    getDriverLifecycleStatus(driver) ===
    "VERIFICATION_PENDING"
);

const offboardedDrivers =
  state.drivers.filter(
    (driver) =>
      getDriverLifecycleStatus(driver) ===
      "OFFBOARDED"
  );

const exitingDrivers =
  state.drivers.filter((driver) => {
    const status =
      getDriverLifecycleStatus(driver);

    return (
      status === "FROZEN" ||
      status === "RECALL_PENDING"
    );
  });

const displayedDrivers = [
  ...state.drivers,
].sort((first, second) => {
  function getPriority(
    driver: typeof first
  ): number {
    const status =
      getDriverLifecycleStatus(driver);

    if (status === "VERIFICATION_PENDING") {
      return 0;
    }

    if (
      status === "ACTIVE" &&
      driver.wallet.lastFundedAt === null
    ) {
      return 1;
    }

    if (status === "FROZEN") {
      return 2;
    }

    if (status === "RECALL_PENDING") {
      return 3;
    }

    if (status === "ACTIVE") {
      return 4;
    }

    return 5;
  }

  return (
    getPriority(first) -
    getPriority(second)
  );
});

  return (
    <div className="space-y-6">
      <VoicePolicyBar
        onManual={() =>
          setEditingTarget("ALL")
        }
      />

      <div className="flex items-center justify-between">
        <div>
          <h2 className="section-title">
            Drivers & wallet limits
          </h2>

          <p className="section-description mt-1">
            Manage individual spending permissions.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Badge variant="success">
            {activeDrivers.length} active
          </Badge>

          {pendingDrivers.length > 0 && (
            <Badge variant="warning">
              {pendingDrivers.length} pending
            </Badge>
          )}

          {exitingDrivers.length > 0 && (
            <Badge variant="brand">
              {exitingDrivers.length} exiting
            </Badge>
          )}

          {offboardedDrivers.length > 0 && (
            <Badge variant="neutral">
              {offboardedDrivers.length} offboarded
            </Badge>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {displayedDrivers.map((driver) => {
          const vehicle = state.vehicles.find(
            (item) =>
              item.id === driver.vehicleId
          );

          const dailySpend = getDriverDailySpend(
            driver.id,
            state.transactions
          );

          const monthlySpend =
            getDriverMonthlySpend(
              driver.id,
              state.transactions
            );

          const pendingDeduction =
            getPendingDeductionAmount(
              state,
              driver.id
            );

          const policy = driver.policy;

          const lifecycleStatus =
            getDriverLifecycleStatus(driver);

          const operational =
            isDriverOperational(driver);

          return (
           <article
              key={driver.id}
              id={`fieldpay-driver-${driver.id}`}
              className="fieldpay-card scroll-mt-24 p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EAF2FC] text-sm font-semibold text-paytm-navy">
                    {driver.initials}
                  </div>

                  <div>
                    <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-ink">
                      {driver.name}
                    </h3>

                    <p className="mt-1 text-xs text-ink-muted">
                      {vehicle?.vehicleNumber}
                      {" · "}
                      {vehicle?.model}
                    </p>
                  </div>
                </div>

                {operational && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit ${driver.name}'s policy`}
                    onClick={() =>
                      setEditingTarget(driver.id)
                    }
                  >
                    <Pencil size={16} />
                  </Button>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {lifecycleStatus === "ACTIVE" && (
                  <KycBadge
                    status={driver.wallet.kycStatus}
                  />
                )}

                {lifecycleStatus ===
                  "VERIFICATION_PENDING" && (
                  <Badge variant="warning" size="sm">
                    Verification pending
                  </Badge>
                )}

                {lifecycleStatus === "FROZEN" && (
                  <Badge variant="warning" size="sm">
                    Wallet frozen
                  </Badge>
                )}

                {lifecycleStatus === "RECALL_PENDING" && (
                  <Badge variant="brand" size="sm">
                    Recall pending
                  </Badge>
                )}

                {lifecycleStatus === "OFFBOARDED" && (
                  <Badge variant="neutral" size="sm">
                    Offboarded
                  </Badge>
                )}

                {pendingDeduction > 0 && (
                  <Badge
                    variant="warning"
                    size="sm"
                  >
                    −{formatCurrency(
                      pendingDeduction
                    )} Monday
                  </Badge>
                )}
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4">
                <div>
                  <p className="text-xs text-ink-muted">
                    Wallet balance
                  </p>

                  <p className="amount mt-1 text-xl font-semibold text-ink">
                    {formatCurrency(
                      driver.wallet.balance
                    )}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-ink-muted">
                    Weekly budget
                  </p>

                  <p className="amount mt-1 text-xl font-semibold text-ink">
                    {formatCurrency(
                      policy.weeklyBudget
                    )}
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <FinancialProgressBar
                  label="Today's spending"
                  amount={dailySpend}
                  limit={policy.dailySpendCap}
                />

                <FinancialProgressBar
                  label="Wallet balance limit"
                  amount={driver.wallet.balance}
                  limit={driver.wallet.maximumBalance}
                  variant="brand"
                  size="xs"
                />

                <FinancialProgressBar
                  label="Proposed monthly debit cap"
                  amount={monthlySpend}
                  limit={
                    driver.wallet.proposedMonthlyDebitCap
                  }
                  variant="navy"
                  size="xs"
                />
              </div>

              <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
                <Badge
                  variant="neutral"
                  size="sm"
                >
                  Diesel ≤{" "}
                  {formatCurrency(
                    policy.maxSingleDieselFill
                  )}
                </Badge>

                <Badge
                  variant="neutral"
                  size="sm"
                >
                  Bhatta ≤{" "}
                  {formatCurrency(
                    policy.dailyBhattaCap
                  )}
                </Badge>

                <Badge
                  variant="neutral"
                  size="sm"
                >
                  Photo &gt;{" "}
                  {formatCurrency(
                    policy.requirePhotoAbove
                  )}
                </Badge>

                <Badge
                  variant="brand"
                  size="sm"
                  icon={<Clock3 size={12} />}
                >
                  {policy.nightWindowStart}
                  {" – "}
                  {policy.nightWindowEnd}
                </Badge>
              </div>

              <p className="mt-3 text-xs leading-5 text-ink-muted">
                Night access:{" "}
                {policy.allowedNightCategories
                  .map(
                    (category) =>
                      CATEGORY_LABELS[category]
                  )
                  .join(", ") || "No expenses"}
              </p>
              <DriverOnboardingActions
                driver={driver}
              />

              <DriverOffboardingActions
                driver={driver}
              />
            </article>
          );
        })}
      </div>

      {editingTarget !== null && (
        <ManualPolicyEditor
          key={editingTarget}
          initialTarget={editingTarget}
          initialWeeklyBudget={copilotBudget}
          onClose={closePolicyEditor}
        />
      )}
    </div>
  );
}

// ============================================================
// Step 12 — Driver Evidence Submission
// ============================================================

type OfflineSyncController =
  ReturnType<typeof useOfflineSync>;

const RECEIPT_SAMPLE_STYLES = {
  CLEAN_GST: {
    color:
      "border-emerald-100 bg-emerald-50/60 hover:border-emerald-300",

    textColor: "text-emerald-700",

    icon: FileText,
  },

  BLURRY_MARATHI: {
    color:
      "border-amber-100 bg-amber-50/60 hover:border-amber-300",

    textColor: "text-amber-700",

    icon: ImagePlus,
  },

  AMOUNT_MISMATCH: {
    color:
      "border-rose-100 bg-rose-50/60 hover:border-rose-300",

    textColor: "text-rose-700",

    icon: AlertTriangle,
  },
} as const;

// ============================================================
// Proof Submission Sheet
// ============================================================

function ProofSheet({
  transaction,
  onClose,
  offlineSync,
}: {
  transaction: Transaction;

  onClose: () => void;

  offlineSync: OfflineSyncController;
}) {
  const {
    ui,
    showToast,
  } = useFieldPay();

  const [receipt, setReceipt] =
    useState<ImageEvidence | null>(null);

  const [audio, setAudio] =
    useState<AudioEvidence | null>(null);

  const [voiceText, setVoiceText] =
    useState("");

  const [odometerPhoto, setOdometerPhoto] =
    useState<ImageEvidence | null>(null);

  const [odometer, setOdometer] =
    useState("");

  const [consent, setConsent] =
    useState(false);

  const [recorderKey, setRecorderKey] =
    useState(0);

  const [loading, setLoading] =
    useState(false);

  const [selectedSample, setSelectedSample] =
    useState<SampleReceiptType | null>(null);

  const [showOdometer, setShowOdometer] =
    useState(false);

  // ----------------------------------------------------------
  // Generate Sample Receipt
  // ----------------------------------------------------------

  function loadSample(
    type: SampleReceiptType
  ) {
    try {
      const result = generateSampleReceipt(
        type,
        transaction
      );

      setReceipt(result.image);

      setVoiceText(result.voiceNote);

      setAudio(null);

      setRecorderKey(
        (current) => current + 1
      );

      setSelectedSample(type);

      setConsent(false);

      showToast(
        "SUCCESS",
        "Sample receipt prepared",
        "Review the receipt and submit it for AI verification."
      );
    } catch {
      showToast(
        "ERROR",
        "Unable to generate sample receipt"
      );
    }
  }

  // ----------------------------------------------------------
  // Submit Evidence
  // ----------------------------------------------------------

  async function handleSubmit() {
    if (loading) {
      return;
    }

    if (!receipt) {
      showToast(
        "WARNING",
        "Receipt photo required"
      );

      return;
    }

    if (!consent) {
      showToast(
        "WARNING",
        "Consent required",
        "Please confirm your permission to process the evidence."
      );

      return;
    }

    if (
      odometer.trim() &&
      (
        !Number.isSafeInteger(Number(odometer)) ||
        Number(odometer) <= 0
      )
    ) {
      showToast(
        "WARNING",
        "Enter a valid odometer reading"
      );

      return;
    }

    const timestamp = nowISO();

    const proof: ProofSubmission = {
      transactionId: transaction.id,

      receipt,

      voiceAudio: audio,

      voiceNoteText:
        voiceText.trim() || null,

      odometerPhoto,

      odometerReading:
        odometer.trim()
          ? Number(odometer)
          : null,

      consentGiven: consent,

      consentGivenAt: timestamp,

      submittedAt: timestamp,
    };

    setLoading(true);

    try {
      const success =
        await offlineSync.submitProof(proof);

      if (success) {
        setAudio(null);

        setRecorderKey(
          (current) => current + 1
        );

        onClose();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!loading) {
          onClose();
        }
      }}
      closeOnBackdrop={!loading}
      closeOnEscape={!loading}
      showCloseButton={!loading}
      title="Submit expense proof"
      description={`${transaction.merchantName} · ${formatCurrency(
        transaction.amount
      )}`}
      icon={<Camera size={20} />}
      size="lg"
      footer={
        <>
          <Button
            variant="outline"
            disabled={loading}
            onClick={onClose}
          >
            Cancel
          </Button>

          <Button
            loading={loading}
            loadingText={
              ui.isOfflineMode
                ? "Saving offline"
                : "AI verifying…"
            }
            disabled={
              !receipt ||
              !consent ||
              offlineSync.isSyncing
            }
            onClick={() => void handleSubmit()}
            leftIcon={
              ui.isOfflineMode
                ? <CloudOff size={16} />
                : <Send size={16} />
            }
          >
            {ui.isOfflineMode
              ? "Save Offline"
              : "Submit Proof"}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {/* Payment Summary */}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
          <div>
            <p className="text-xs text-ink-muted">
              Payment amount
            </p>

            <p className="amount mt-1 text-2xl font-semibold text-ink">
              {formatCurrency(transaction.amount)}
            </p>
          </div>

          <div className="text-right">
            <p className="text-[13px] font-medium text-ink">
              {CATEGORY_LABELS[transaction.category]}
            </p>

            <p className="mt-1 text-xs text-ink-muted">
              {formatDateTime(
                transaction.transactionTime
              )}
            </p>
          </div>
        </div>

        {/* Offline Notice */}

        {ui.isOfflineMode && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <CloudOff
              size={18}
              className="shrink-0 text-amber-600"
            />

            <div>
              <p className="text-[13px] font-semibold text-amber-800">
                Highway offline mode
              </p>

              <p className="mt-1 text-xs leading-5 text-amber-700">
                Evidence will be saved on this device
                and submitted when connectivity returns.
              </p>
            </div>
          </div>
        )}

        {/* Sample Receipt Generator */}

        <div>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">
              Try a sample receipt
            </h3>

            <Badge
              variant="brand"
              size="sm"
            >
              Live AI test
            </Badge>
          </div>

          <p className="mt-1 text-xs leading-5 text-ink-muted">
            Generate a sample for this{" "}
            <span className="font-medium text-ink-secondary">
              {CATEGORY_LABELS[
                transaction.category
              ].toLowerCase()}
            </span>{" "}
            payment and test live AI verification.
          </p>

          <div className="mt-3 space-y-2">
            {getSampleReceiptOptions(transaction).map(
              (option) => {
                const sample = {
                  ...option,
                  ...RECEIPT_SAMPLE_STYLES[option.id],
                };

                const Icon = sample.icon;

              return (
                <button
                  key={sample.id}
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    loadSample(sample.id)
                  }
                  className={cn(
                    "flex w-full items-center gap-3",

                    "rounded-xl border p-3.5 text-left",

                    "transition-colors",

                    sample.color,

                    selectedSample === sample.id &&
                      "ring-1 ring-paytm-blue"
                  )}
                >
                  <Icon
                    size={20}
                    className={cn(
                      "shrink-0",
                      sample.textColor
                    )}
                  />

                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-ink">
                      {sample.title}
                    </p>

                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {sample.description}
                    </p>
                  </div>

                  <span
                    className={cn(
                      "shrink-0 text-[11px] font-medium",
                      sample.textColor
                    )}
                  >
                    {sample.expected}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="mt-2 text-[11px] leading-5 text-ink-muted">
            Results depend on the payment category,
            receipt quality and extracted evidence.
          </p>
        </div>

        {/* Receipt Upload */}

        <div className="border-t border-line pt-5">
          <FileUpload
            label="Receipt photo"
            required
            disabled={loading}
            value={receipt}
            onChange={(image) => {
              setReceipt(image);

              setSelectedSample(null);

              setConsent(false);
            }}
          />
        </div>

        {/* Voice Note */}

        <div className="border-t border-line pt-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mic
                size={16}
                className="text-paytm-navy"
              />

              <h3 className="text-sm font-semibold text-ink">
                Explain the expense
              </h3>
            </div>

            <span className="text-xs text-ink-muted">
              Optional
            </span>
          </div>

          <AudioRecorder
            key={recorderKey}
            mode="driver"
            disabled={loading}
            onChange={(recording) => {
              setAudio(recording);

              if (recording) {
                setVoiceText("");
              }
            }}
          />

          {!audio && (
            <div className="mt-3">
              <textarea
                value={voiceText}
                disabled={loading}
                maxLength={1000}
                rows={3}
                onChange={(event) =>
                  setVoiceText(event.target.value)
                }
                placeholder="Or type what happened… e.g. Bhiwandi highway pe puncture hua tha."
                className="fieldpay-input"
              />

              <p className="mt-1 text-[11px] text-ink-muted">
                Hindi, Marathi, Hinglish or English
              </p>
            </div>
          )}
        </div>

        {/* Odometer Evidence */}

        <div className="border-t border-line pt-5">
          <button
            type="button"
            onClick={() =>
              setShowOdometer(!showOdometer)
            }
            className="flex w-full items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <Gauge
                size={17}
                className="text-paytm-navy"
              />

              <span className="text-sm font-semibold text-ink">
                Odometer reading
              </span>

              <span className="text-xs text-ink-muted">
                Optional
              </span>
            </div>

            <ChevronDown
              size={16}
              className={cn(
                "text-ink-muted transition-transform",

                showOdometer && "rotate-180"
              )}
            />
          </button>

          {showOdometer && (
            <div className="mt-4 space-y-4">
              <div className="relative">
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={odometer}
                  disabled={loading}
                  onChange={(event) =>
                    setOdometer(event.target.value)
                  }
                  placeholder="Current odometer reading"
                  className="fieldpay-input"
                />

                <span className="absolute top-1/2 right-4 -translate-y-1/2 text-xs text-ink-muted">
                  km
                </span>
              </div>

              <FileUpload
                label="Odometer or fuel pump photo"
                value={odometerPhoto}
                onChange={setOdometerPhoto}
                disabled={loading}
              />
            </div>
          )}
        </div>

        {/* Consent */}

        <div className="rounded-xl border border-line bg-slate-50 p-4">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck
              size={17}
              className="text-emerald-600"
            />

            <p className="text-[13px] font-semibold text-ink">
              Your privacy
            </p>
          </div>

          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={consent}
              disabled={loading}
              onChange={(event) =>
                setConsent(event.target.checked)
              }
              className="mt-1 h-4 w-4 shrink-0 accent-[#002970]"
            />

            <div>
              <p className="text-[13px] leading-5 text-ink-secondary">
                {DRIVER_CONSENT_TEXT}
              </p>

              <p className="mt-2 text-xs leading-5 text-ink-muted">
                {DRIVER_CONSENT_ENGLISH}
              </p>
            </div>
          </label>

          <p className="mt-3 text-[11px] leading-5 text-ink-muted">
            Evidence is processed by FieldPay AI strictly for expense verification.
            Offline evidence stays on this device until
            submission. No background GPS tracking.
          </p>
        </div>

        {/* Processing State */}

        {loading && (
          <div
            role="status"
            className="rounded-xl border border-sky-100 bg-sky-50 p-4"
          >
            <p className="text-[13px] font-semibold text-paytm-navy">
              {ui.isOfflineMode
                ? "Saving evidence locally…"
                : "Verifying your expense…"}
            </p>

            <p className="mt-1 text-xs leading-5 text-ink-muted">
              {ui.isOfflineMode
                ? "Your evidence will sync once you reconnect."
                : "Reading the receipt and checking payment details, duplicate evidence and trip history."}
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ============================================================
// Driver Proof Queue
// ============================================================

function DriverProofQueue({
  offlineSync,
}: {
  offlineSync: OfflineSyncController;
}) {
  const {
    state,
    ui,
    setOfflineMode,
  } = useFieldPay();

  const {
    all,
    totalCount,
  } = useProofQueue();

  const [
    activeTransactionId,
    setActiveTransactionId,
  ] = useState<string | null>(null);

  const activeTransaction =
    state.transactions.find(
      (transaction) =>
        transaction.id === activeTransactionId
    );

  const recentVerified = state.transactions
    .filter(
      (transaction) =>
        transaction.driverId ===
          ui.selectedDriverId &&
        transaction.source === "LIVE_DEMO" &&
        transaction.status === "VERIFIED" &&
        transaction.verification !== null
    )
    .slice(0, 3);

  return (
    <section className="mt-6 border-t border-line pt-5">
      {/* Offline Simulation */}

      <div
        className={cn(
          "rounded-xl border p-3.5",

          ui.isOfflineMode
            ? "border-amber-200 bg-amber-50"
            : "border-line bg-slate-50"
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CloudOff
              size={17}
              className={
                ui.isOfflineMode
                  ? "text-amber-600"
                  : "text-ink-muted"
              }
            />

            <div>
              <p className="text-[13px] font-medium text-ink">
                Highway dead zone
              </p>

              <p className="mt-0.5 text-[11px] text-ink-muted">
                Simulate offline mode
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-label="Highway offline mode"
            aria-checked={ui.isOfflineMode}
            disabled={offlineSync.isSyncing}
            onClick={() =>
              setOfflineMode(!ui.isOfflineMode)
            }
            className={cn(
              "relative h-[23px] w-10 shrink-0 rounded-full",

              "transition-colors duration-200",

              ui.isOfflineMode
                ? "bg-amber-500"
                : "bg-slate-300"
            )}
          >
            <span
              className={cn(
                "absolute top-[3px] left-[3px]",

                "h-[17px] w-[17px] rounded-full",

                "bg-white shadow-sm",

                "transition-transform duration-200",

                ui.isOfflineMode &&
                  "translate-x-[17px]"
              )}
            />
          </button>
        </div>
      </div>

      {/* Queue Header */}

      <div className="mt-5 mb-3 flex items-center justify-between">
        <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-ink">
          Pending proofs
        </h3>

        <Badge
          variant={
            totalCount > 0 ? "warning" : "neutral"
          }
          size="sm"
        >
          {totalCount}
        </Badge>
      </div>

      {totalCount === 0 && (
        <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 p-3.5">
          <CheckCircle2
            size={17}
            className="text-emerald-600"
          />

          <p className="text-xs text-ink-muted">
            All expense proofs are up to date.
          </p>
        </div>
      )}

      {/* Pending Transactions */}

      <div className="space-y-3">
        {all.map((transaction) => {
          const queued =
            transaction.status === "QUEUED_OFFLINE";

          const verifying =
            transaction.status === "VERIFYING";

          return (
            <div
              key={transaction.id}
              className="rounded-xl border border-line bg-white p-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-ink">
                    {transaction.merchantName}
                  </p>

                  <p className="mt-1 text-[11px] text-ink-muted">
                    {CATEGORY_LABELS[
                      transaction.category
                    ]}
                  </p>
                </div>

                <p className="amount shrink-0 text-[15px] font-semibold text-ink">
                  {formatCurrency(
                    transaction.amount
                  )}
                </p>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <ProofStatusBadge
                  status={transaction.status}
                  size="sm"
                />

                {!queued && !verifying && (
                  <span className="flex items-center gap-1 text-[11px] text-ink-muted">
                    <Clock size={12} />

                    {getProofTimeRemaining(
                      transaction.proofDeadline
                    )}
                  </span>
                )}
              </div>

              {queued ? (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-blue-50 p-2.5">
                  <CloudUpload
                    size={15}
                    className="text-blue-600"
                  />

                  <p className="text-[11px] leading-4 text-blue-700">
                    Queued offline — will auto-sync
                  </p>
                </div>
              ) : (
                <Button
                  fullWidth
                  size="sm"
                  variant="secondary"
                  className="mt-3"
                  loading={verifying}
                  loadingText="Verifying expense"
                  disabled={offlineSync.isSyncing}
                  leftIcon={<Camera size={15} />}
                  onClick={() =>
                    setActiveTransactionId(
                      transaction.id
                    )
                  }
                >
                  {transaction.status ===
                  "PROOF_REQUESTED"
                    ? "Submit clearer photo"
                    : transaction.status ===
                        "VERIFICATION_FAILED"
                      ? "Retry verification"
                      : "Add proof"}
                </Button>
              )}
            </div>
          );
        })}
      </div>

      {/* Manual Synchronization */}

      {offlineSync.queuedCount > 0 &&
        !ui.isOfflineMode && (
          <Button
            fullWidth
            variant="outline"
            size="sm"
            className="mt-3"
            loading={offlineSync.isSyncing}
            loadingText="Synchronizing"
            leftIcon={<RefreshCw size={15} />}
            onClick={() =>
              void offlineSync.retryFailedProofs()
            }
          >
            Sync queued proofs (
            {offlineSync.queuedCount})
          </Button>
        )}

      {/* Recent Verification Results */}

      {recentVerified.length > 0 && (
        <div className="mt-6 border-t border-line pt-5">
          <h3 className="mb-3 text-[15px] font-semibold text-ink">
            Recent verification
          </h3>

          <div className="space-y-3">
            {recentVerified.map((transaction) => (
              <div
                key={transaction.id}
                className="rounded-xl border border-line p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-[13px] font-medium text-ink">
                    {transaction.merchantName}
                  </p>

                  <span className="amount shrink-0 text-[13px] font-semibold">
                    {formatCurrency(
                      transaction.amount
                    )}
                  </span>
                </div>

                {transaction.verification && (
                  <>
                    <div className="mt-2">
                      <VerificationBadge
                        bucket={
                          transaction.verification
                            .bucket
                        }
                        size="sm"
                      />
                    </div>

                    <p className="mt-2 text-xs leading-5 text-ink-muted">
                      {transaction.verification.summary}
                    </p>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Proof Submission Modal */}

      {activeTransaction && (
        <ProofSheet
          key={activeTransaction.id}
          transaction={activeTransaction}
          offlineSync={offlineSync}
          onClose={() =>
            setActiveTransactionId(null)
          }
        />
      )}
    </section>
  );
}