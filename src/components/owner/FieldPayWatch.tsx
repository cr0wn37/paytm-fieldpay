"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Bell,
  BellRing,
  X,
  Clock3,
  Settings2,
  ScanLine,
  TriangleAlert,
  CircleAlert,
  Info,
  CheckCheck,
  CheckCircle2,
  ArrowRight,
  History,
  ShieldCheck,
  Fuel,
  Wallet,
  ReceiptText,
  Landmark,
  Users,
  ChartNoAxesCombined,
  ClipboardCheck,
  RotateCcw,
  Check,
} from "lucide-react";

import {
  useFieldPay,
} from "../../hooks/useFieldPay";

import {
  useFieldPayWatch,
  formatWatchTime,
} from "../../hooks/useFieldPayWatch";

import type {
  WatchAlert,
  WatchSeverity,
  WatchCategory,
} from "../../lib/fieldPayWatch";

import {
  formatCurrency,
  formatShortDate,
  formatTime,
  cn,
} from "../../lib/utils";

// ============================================================
// Configuration
// ============================================================

type WatchFilter =
  | "ALL"
  | WatchSeverity;

type WatchTab =
  | "ALERTS"
  | "HISTORY";

const CATEGORY_ICONS: Record<
  WatchCategory,
  typeof Bell
> = {
  FUEL: Fuel,
  DRIVER: Users,
  WALLET: Wallet,
  AUDIT: ClipboardCheck,
  FLEET: ChartNoAxesCombined,
  GST: ReceiptText,
  FUNDING: Landmark,
};

const CATEGORY_LABELS: Record<
  WatchCategory,
  string
> = {
  FUEL: "Fuel efficiency",
  DRIVER: "Driver activity",
  WALLET: "Wallet health",
  AUDIT: "Expense audit",
  FLEET: "Fleet spending",
  GST: "GST & accounting",
  FUNDING: "Funding",
};

const SEVERITY_CONFIG = {
  CRITICAL: {
    label: "Critical",

    icon: TriangleAlert,

    iconClass:
      "bg-rose-50 text-rose-600",

    badgeClass:
      "bg-rose-50 text-rose-700",

    dotClass: "bg-rose-500",
  },

  WARNING: {
    label: "Warning",

    icon: CircleAlert,

    iconClass:
      "bg-amber-50 text-amber-600",

    badgeClass:
      "bg-amber-50 text-amber-800",

    dotClass: "bg-amber-500",
  },

  INFO: {
    label: "Info",

    icon: Info,

    iconClass:
      "bg-sky-50 text-sky-700",

    badgeClass:
      "bg-sky-50 text-sky-700",

    dotClass: "bg-sky-500",
  },
};

// ============================================================
// Individual Alert Card
// ============================================================

function WatchAlertCard({
  alert,
  unread,
  onInvestigate,
  onDismiss,
  onRead,
}: {
  alert: WatchAlert;
  unread: boolean;
  onInvestigate: () => void;
  onDismiss: () => void;
  onRead: () => void;
}) {
  const config =
    SEVERITY_CONFIG[alert.severity];

  const Icon =
    CATEGORY_ICONS[alert.category];

  const SeverityIcon = config.icon;

  const impactLabel =
    alert.category === "FUNDING"
      ? "Funding shortfall"
      : "Estimated excess spend";

  return (
    <article
      className={cn(
        "rounded-2xl border bg-white p-4",

        "transition-colors",

        unread
          ? "border-sky-200 shadow-sm"
          : "border-line"
      )}
    >
      {/* Alert header */}

      <div className="flex items-start gap-3">
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",

            config.iconClass
          )}
        >
          <Icon
            size={19}
            strokeWidth={1.8}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold",

                config.badgeClass
              )}
            >
              <SeverityIcon size={11} />

              {config.label}
            </span>

            <span className="text-[11px] text-ink-muted">
              {CATEGORY_LABELS[alert.category]}
            </span>

            {unread && (
              <span
                aria-label="Unread"
                className="h-2 w-2 rounded-full bg-paytm-blue"
              />
            )}
          </div>

          <h3 className="mt-2 text-[14px] leading-5 font-semibold tracking-[-0.01em] text-ink">
            {alert.title}
          </h3>
        </div>

        <button
          type="button"
          aria-label={`Dismiss ${alert.title}`}
          title="Dismiss notification"
          onClick={onDismiss}
          className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-slate-100 hover:text-ink"
        >
          <X size={15} />
        </button>
      </div>

      {/* Description */}

      <p className="mt-3 text-[13px] leading-5 text-ink-secondary">
        {alert.description}
      </p>

      {/* Financial impact */}

      {alert.financialImpact !== undefined &&
        alert.financialImpact > 0 && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
            <span className="text-xs text-ink-muted">
              {impactLabel}
            </span>

            <span className="amount text-[16px] font-semibold text-ink">
              {formatCurrency(
                alert.financialImpact,
                alert.financialImpact % 100 !== 0
              )}
            </span>
          </div>
        )}

      {/* Recommendation */}

      <div className="mt-3 rounded-xl border border-sky-100 bg-sky-50/50 p-3">
        <p className="text-[11px] font-semibold text-paytm-navy">
          Recommended action
        </p>

        <p className="mt-1 text-xs leading-5 text-ink-secondary">
          {alert.recommendation}
        </p>
      </div>

      {/* Actions */}

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
        <span className="text-[11px] text-ink-muted">
          {formatShortDate(alert.detectedAt)}
          {" · "}
          {formatTime(alert.detectedAt)}
        </span>

        <div className="flex items-center gap-3">
          {unread && (
            <button
              type="button"
              onClick={onRead}
              title="Mark as read"
              aria-label="Mark as read"
              className="rounded-lg p-1 text-ink-muted hover:bg-slate-100 hover:text-paytm-navy"
            >
              <CheckCheck size={16} />
            </button>
          )}

          <button
            type="button"
            onClick={onInvestigate}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-paytm-navy hover:underline"
          >
            Investigate

            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </article>
  );
}

// ============================================================
// Main FieldPay Watch Component
// ============================================================

export default function FieldPayWatch() {
  const {
    state,
    ui,
    setOwnerTab,
    setViewMode,
    selectTransaction,
  } = useFieldPay();

  const {
    ready,
    alerts,
    unreadCount,
    criticalCount,
    warningCount,
    infoCount,
    dismissedCount,
    scanTime,
    lastScan,
    history,
    isScanning,
    runScanNow,
    updateScanTime,
    markAsRead,
    markAllAsRead,
    dismissAlert,
    restoreDismissed,
    isUnread,
  } = useFieldPayWatch();

  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const [open, setOpen] =
    useState(false);

  const [tab, setTab] =
    useState<WatchTab>("ALERTS");

  const [filter, setFilter] =
    useState<WatchFilter>("ALL");

  const [editingSchedule, setEditingSchedule] =
    useState(false);

  const [draftTime, setDraftTime] =
    useState("08:00");

  // ==========================================================
  // Drawer Behaviour
  // ==========================================================

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (!open) {
      if (dialog.open) {
        dialog.close();
      }

      return;
    }

    if (!dialog.open) {
      dialog.showModal();
    }

    const originalOverflow =
      document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow =
        originalOverflow;

      if (dialog.open) {
        dialog.close();
      }
    };
  }, [open]);

  function openDrawer() {
    setTab("ALERTS");

    setFilter("ALL");

    setEditingSchedule(false);

    setDraftTime(scanTime);

    setOpen(true);
  }

  function closeDrawer() {
    setOpen(false);

    setEditingSchedule(false);
  }

  // ==========================================================
  // Manual Scan
  // ==========================================================

  function handleScan() {
    setTab("ALERTS");

    setFilter("ALL");

    runScanNow();
  }

  // ==========================================================
  // Schedule Settings
  // ==========================================================

  function handleSaveSchedule() {
    if (!draftTime) {
      return;
    }

    updateScanTime(draftTime);

    setEditingSchedule(false);
  }

  // ==========================================================
  // Investigation Navigation
  // ==========================================================

  function investigate(alert: WatchAlert) {
    markAsRead(alert);

    closeDrawer();

    if (
      ui.viewMode === "driver" ||
      window.innerWidth < 1280
    ) {
      setViewMode("owner");
    }

    setOwnerTab(alert.targetTab);

    const transactionId = alert.transactionId;

    if (
      alert.targetTab === "audit" &&
      transactionId
    ) {
      const transaction =
        state.transactions.find(
          (item) =>
            item.id === transactionId
        );

      if (transaction?.verification) {
        selectTransaction(transactionId);

        return;
      }
    }

    window.requestAnimationFrame(() => {
      let targetId: string | null = null;

      if (alert.category === "FUNDING") {
        targetId = "fieldpay-monday-funding";
      }

      if (alert.category === "FUEL" &&
          alert.targetTab === "overview") {
        targetId = "fieldpay-fuel-chart";
      }

      if (
        alert.targetTab === "policies" &&
        alert.driverId
      ) {
        targetId =
          `fieldpay-driver-${alert.driverId}`;
      }

      const target = targetId
        ? document.getElementById(targetId)
        : null;

      if (target) {
        target.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      } else {
        window.scrollTo({
          top: 0,
          behavior: "smooth",
        });
      }
    });
  }

  // ==========================================================
  // Filters
  // ==========================================================

  const filters: {
    id: WatchFilter;
    label: string;
    count: number;
    dot: string;
  }[] = [
    {
      id: "ALL",
      label: "All",
      count: alerts.length,
      dot: "bg-slate-400",
    },
    {
      id: "CRITICAL",
      label: "Critical",
      count: criticalCount,
      dot: "bg-rose-500",
    },
    {
      id: "WARNING",
      label: "Warning",
      count: warningCount,
      dot: "bg-amber-500",
    },
    {
      id: "INFO",
      label: "Info",
      count: infoCount,
      dot: "bg-sky-500",
    },
  ];

  const visibleAlerts = alerts.filter(
    (alert) =>
      filter === "ALL" ||
      alert.severity === filter
  );

  const unreadCritical = alerts.some(
    (alert) =>
      alert.severity === "CRITICAL" &&
      isUnread(alert)
  );

  return (
    <>
      {/* Notification Bell */}

      <button
        type="button"
        onClick={openDrawer}
        disabled={!ready}
        title="FieldPay Watch"
        aria-label={
          `FieldPay Watch, ` +
          `${unreadCount} unread alerts`
        }
        className={cn(
          "relative flex h-10 w-10 shrink-0 items-center justify-center",

          "rounded-[10px] border",

          "transition-colors",

          open
            ? "border-sky-200 bg-paytm-light text-paytm-navy"
            : "border-line bg-white text-ink-secondary hover:bg-slate-50"
        )}
      >
        {unreadCount > 0 ? (
          <BellRing
            size={18}
            strokeWidth={1.8}
            className="text-paytm-navy"
          />
        ) : (
          <Bell
            size={18}
            strokeWidth={1.8}
          />
        )}

        {unreadCount > 0 && (
          <span
            className={cn(
              "absolute -top-1.5 -right-1.5",

              "flex h-[18px] min-w-[18px] items-center justify-center",

              "rounded-full px-1",

              "text-[10px] font-semibold text-white",

              "ring-2 ring-white",

              unreadCritical
                ? "bg-rose-500"
                : "bg-paytm-navy"
            )}
          >
            {unreadCount > 99
              ? "99+"
              : unreadCount}
          </span>
        )}
      </button>

      {/* Slide-over Drawer */}

      <dialog
        ref={dialogRef}
        aria-labelledby="fieldpay-watch-title"
        onCancel={(event) => {
          event.preventDefault();

          closeDrawer();
        }}
        onClick={(event) => {
          if (
            event.target === event.currentTarget
          ) {
            closeDrawer();
          }
        }}
        className={cn(
          "fixed inset-y-0 right-0 left-auto",

          "m-0 h-dvh max-h-dvh",

          "w-full max-w-[500px]",

          "border-0 bg-white p-0",

          "text-ink shadow-2xl",

          "backdrop:bg-slate-950/30",

          "backdrop:backdrop-blur-[2px]"
        )}
      >
        <div className="flex h-full flex-col">
          {/* Drawer Header */}

          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-paytm-light text-paytm-navy">
                <BellRing
                  size={20}
                  strokeWidth={1.8}
                />
              </div>

              <div>
                <h2
                  id="fieldpay-watch-title"
                  className="text-[16px] font-semibold tracking-[-0.02em] text-ink"
                >
                  FieldPay Watch
                </h2>

                <div className="mt-1 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />

                  <span className="text-[11px] text-ink-muted">
                    Daily fleet monitoring
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                title="Monitoring settings"
                aria-label="Monitoring settings"
                onClick={() => {
                  setDraftTime(scanTime);

                  setEditingSchedule(
                    (previous) => !previous
                  );
                }}
                className="rounded-lg p-2 text-ink-muted transition-colors hover:bg-slate-100"
              >
                <Settings2 size={18} />
              </button>

              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close FieldPay Watch"
                className="rounded-lg p-2 text-ink-muted transition-colors hover:bg-slate-100"
              >
                <X size={19} />
              </button>
            </div>
          </div>

          {/* Scrollable Content */}

          <div className="fieldpay-scroll min-h-0 flex-1 overflow-y-auto bg-canvas">
            <div className="p-4">
              {/* Monitoring Schedule */}

              <div className="rounded-2xl border border-line bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-ink-muted">
                      <Clock3 size={14} />

                      Daily scan
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setDraftTime(scanTime);

                        setEditingSchedule(true);
                      }}
                      className="mt-1 flex items-center gap-2 text-[20px] font-semibold tracking-[-0.03em] text-paytm-navy"
                    >
                      {formatWatchTime(scanTime)}

                      <span className="text-[11px] font-medium tracking-normal text-ink-muted">
                        IST
                      </span>

                      <Settings2
                        size={14}
                        className="text-ink-muted"
                      />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleScan}
                    disabled={isScanning || !ready}
                    className={cn(
                      "inline-flex h-10 items-center justify-center gap-2",

                      "rounded-xl bg-paytm-navy px-4",

                      "text-[13px] font-semibold text-white",

                      "transition-opacity hover:opacity-90",

                      "disabled:cursor-not-allowed disabled:opacity-50"
                    )}
                  >
                    <ScanLine
                      size={16}
                      className={
                        isScanning
                          ? "animate-pulse"
                          : ""
                      }
                    />

                    {isScanning
                      ? "Scanning..."
                      : "Run scan now"}
                  </button>
                </div>

                {/* Editable Time */}

                {editingSchedule && (
                  <div className="mt-4 rounded-xl border border-sky-100 bg-sky-50/50 p-3.5">
                    <label
                      htmlFor="watch-scan-time"
                      className="text-xs font-medium text-ink"
                    >
                      Choose daily monitoring time
                    </label>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input
                        id="watch-scan-time"
                        type="time"
                        value={draftTime}
                        onChange={(event) =>
                          setDraftTime(
                            event.target.value
                          )
                        }
                        className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-sky-400"
                      />

                      <button
                        type="button"
                        onClick={
                          handleSaveSchedule
                        }
                        disabled={!draftTime}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-paytm-navy px-3 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        <Check size={14} />

                        Save
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setEditingSchedule(
                            false
                          )
                        }
                        className="h-10 rounded-lg border border-line bg-white px-3 text-xs font-medium text-ink-secondary"
                      >
                        Cancel
                      </button>
                    </div>

                    <p className="mt-2 text-[11px] leading-4 text-ink-muted">
                      Automatic scans review the
                      previous day&apos;s spending
                      and current fleet conditions.
                      All times are in IST.
                    </p>
                  </div>
                )}

                {/* Last Scan */}

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                  <span className="text-xs text-ink-muted">
                    Last scan
                  </span>

                  <span className="text-xs font-medium text-ink">
                    {lastScan
                      ? `${formatShortDate(
                          lastScan.scannedAt
                        )} · ${formatTime(
                          lastScan.scannedAt
                        )}`
                      : "No scan yet"}
                  </span>
                </div>

                {lastScan && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-ink-muted">
                    <span>
                      {lastScan.driversScanned}
                      {" "}drivers
                    </span>

                    <span>·</span>

                    <span>
                      {lastScan.vehiclesScanned}
                      {" "}vehicles
                    </span>

                    <span>·</span>

                    <span>
                      {lastScan.transactionsScanned}
                      {" "}transactions
                    </span>
                  </div>
                )}
              </div>

              {/* Navigation */}

              <div className="mt-5 flex items-center justify-between gap-2 border-b border-line">
                <div className="flex items-center gap-5">
                  <button
                    type="button"
                    onClick={() =>
                      setTab("ALERTS")
                    }
                    className={cn(
                      "flex items-center gap-1.5 border-b-2 pb-3 text-[13px] font-semibold",

                      tab === "ALERTS"
                        ? "border-paytm-navy text-paytm-navy"
                        : "border-transparent text-ink-muted"
                    )}
                  >
                    <Bell size={15} />

                    Alerts

                    {alerts.length > 0 && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px]">
                        {alerts.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setTab("HISTORY")
                    }
                    className={cn(
                      "flex items-center gap-1.5 border-b-2 pb-3 text-[13px] font-semibold",

                      tab === "HISTORY"
                        ? "border-paytm-navy text-paytm-navy"
                        : "border-transparent text-ink-muted"
                    )}
                  >
                    <History size={15} />

                    History
                  </button>
                </div>

                {tab === "ALERTS" &&
                  unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllAsRead}
                      className="mb-3 inline-flex items-center gap-1 text-[11px] font-medium text-paytm-navy hover:underline"
                    >
                      <CheckCheck size={14} />

                      Mark all read
                    </button>
                  )}
              </div>

              {/* Alerts Tab */}

              {tab === "ALERTS" && (
                <>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {filters.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={
                          filter === item.id
                        }
                        onClick={() =>
                          setFilter(item.id)
                        }
                        className={cn(
                          "inline-flex items-center gap-1.5",

                          "rounded-full border px-3 py-2",

                          "text-[11px] font-medium",

                          "transition-colors",

                          filter === item.id
                            ? "border-paytm-navy bg-paytm-navy text-white"
                            : "border-line bg-white text-ink-secondary hover:bg-slate-50"
                        )}
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            item.dot
                          )}
                        />

                        {item.label}

                        <span>
                          {item.count}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Alert Cards */}

                  <div className="mt-4 space-y-3">
                    {visibleAlerts.map(
                      (alert) => (
                        <WatchAlertCard
                          key={alert.id}
                          alert={alert}
                          unread={isUnread(alert)}
                          onInvestigate={() =>
                            investigate(alert)
                          }
                          onDismiss={() =>
                            dismissAlert(alert)
                          }
                          onRead={() =>
                            markAsRead(alert)
                          }
                        />
                      )
                    )}
                  </div>

                  {/* Empty State */}

                  {visibleAlerts.length === 0 && (
                    <div className="mt-4 rounded-2xl border border-line bg-white px-5 py-10 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                        {lastScan ? (
                          <CheckCircle2
                            size={24}
                          />
                        ) : (
                          <ScanLine size={24} />
                        )}
                      </div>

                      <h3 className="mt-4 text-sm font-semibold text-ink">
                        {!lastScan
                          ? "Ready for your first scan"
                          : filter !== "ALL"
                            ? "No matching alerts"
                            : dismissedCount > 0
                              ? "All alerts dismissed"
                              : "No unusual activity detected"}
                      </h3>

                      <p className="mt-2 text-xs leading-5 text-ink-muted">
                        {!lastScan
                          ? "Run a fleet scan to check expenses, wallets, funding and outstanding proofs."
                          : "Your next scheduled scan will run a fresh set of checks."}
                      </p>
                    </div>
                  )}

                  {/* Restore Dismissed */}

                  {dismissedCount > 0 && (
                    <div className="mt-4 flex justify-center">
                      <button
                        type="button"
                        onClick={restoreDismissed}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-paytm-navy"
                      >
                        <RotateCcw size={13} />

                        Restore dismissed alerts (
                        {dismissedCount})
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* History Tab */}

              {tab === "HISTORY" && (
                <div className="mt-4 space-y-3">
                  {history.length === 0 ? (
                    <div className="rounded-2xl border border-line bg-white px-4 py-10 text-center">
                      <History
                        size={24}
                        className="mx-auto text-ink-muted"
                      />

                      <p className="mt-3 text-sm font-medium text-ink">
                        No scan history yet
                      </p>
                    </div>
                  ) : (
                    history.map((item, index) => (
                      <div
                        key={`${item.scannedAt}-${index}`}
                        className="rounded-xl border border-line bg-white p-4"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-[13px] font-semibold text-ink">
                            {formatShortDate(
                              item.scannedAt
                            )}
                            {" · "}
                            {formatTime(
                              item.scannedAt
                            )}
                          </p>

                          <span
                            className={cn(
                              "rounded-full px-2.5 py-1 text-[10px] font-medium",

                              item.mode ===
                                "AUTOMATIC"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-ink-secondary"
                            )}
                          >
                            {item.mode ===
                            "AUTOMATIC"
                              ? "Automatic"
                              : "Manual"}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
                          <span className="font-medium text-rose-600">
                            {item.criticalCount}
                            {" "}critical
                          </span>

                          <span className="text-amber-700">
                            {item.warningCount}
                            {" "}warnings
                          </span>

                          <span className="text-sky-700">
                            {item.infoCount}
                            {" "}info
                          </span>
                        </div>

                        <p className="mt-3 text-[11px] text-ink-muted">
                          {item.totalAlerts}
                          {" "}alerts detected
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Privacy Footer */}

          <div className="shrink-0 border-t border-line bg-white px-5 py-3">
            <div className="flex items-start gap-2">
              <ShieldCheck
                size={15}
                className="mt-0.5 shrink-0 text-emerald-600"
              />

              <p className="text-[11px] leading-4 text-ink-muted">
                Checks recorded fleet activity.
                No background GPS tracking.
                Financial estimates require owner
                review.
              </p>
            </div>

            <p className="mt-2 text-[10px] leading-4 text-ink-muted">
              Demo scans run while FieldPay is open
              and catch up when reopened.
            </p>
          </div>
        </div>
      </dialog>
    </>
  );
}