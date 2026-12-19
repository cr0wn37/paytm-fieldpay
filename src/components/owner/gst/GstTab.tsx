"use client";

import {
  useMemo,
  useState,
} from "react";

import {
  Download,
  FileSpreadsheet,
  ReceiptText,
  FileCheck2,
  AlertCircle,
  ChevronRight,
  CheckCircle2,
  ShieldCheck,
  ArrowUpRight,
  Wallet,
  CalendarDays,
  IndianRupee,
} from "lucide-react";

import {
  useFieldPay,
  useTaxSummary,
} from "../../../hooks/useFieldPay";

import {
  selectDriverSpendBreakdown,
  selectCategoryDistribution,
  selectMonthlyFleetSpend,
} from "../../../lib/selectors";

import {
  getTransactionITC,
  isClearedForAccounting,
  calculateTaxSummary,
} from "../../../lib/taxEngine";

import {
  formatCurrency,
  formatDate,
  getISTDate,
  sumMoney,
  toRupees,
  cn,
} from "../../../lib/utils";

import {
  CATEGORY_LABELS,
} from "../../../lib/constants";

import type {
  FieldPayState,
  Transaction,
} from "../../../lib/types";

import { Button } from "../../ui/Button";

import { Badge } from "../../ui/Badge";

import { Modal } from "../../ui/Modal";

// ============================================================
// CSV Configuration
// ============================================================

type ExportMode = "ALL" | "CLEARED";

const CSV_HEADERS = [
  "Transaction_Date",
  "Payment_Time_IST",
  "Proof_Submitted_At_IST",
  "AI_Verified_At_IST",
  "Transaction_ID",
  "Driver_Name",
  "Vehicle_No",
  "Merchant",
  "Category",
  "Payment_Rail",
  "Amount_INR",
  "Tax_Classification",
  "GSTIN",
  "Recoverable_ITC_INR",
  "Triage_Bucket",
  "Owner_Resolution",
  "DPDP_Audio_Purged",
] as const;


// ============================================================
// CSV Cell Escaping & Formula Protection
// ============================================================

function escapeCsvCell(
  value: string | number | null | undefined
): string {
  if (value === null || value === undefined) {
    return '""';
  }

  let text = String(value);

  if (
    typeof value === "string" &&
    /^[\s]*[=+\-@]/.test(text)
  ) {
    text = `'${text}`;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

// ============================================================
// Accounting timestamp formatting — Indian Standard Time
// ============================================================

const ledgerDateFormatter =
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

const ledgerTimeFormatter =
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

function formatLedgerDate(
  timestamp: string | null | undefined
): string {
  if (!timestamp) {
    return "";
  }

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return ledgerDateFormatter
    .format(date)
    .replaceAll("/", "-");
}

function formatLedgerTime(
  timestamp: string | null | undefined
): string {
  if (!timestamp) {
    return "";
  }

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return ledgerTimeFormatter.format(date);
}

function formatLedgerDateTime(
  timestamp: string | null | undefined
): string {
  const date = formatLedgerDate(timestamp);

  const time = formatLedgerTime(timestamp);

  if (!date || !time) {
    return "";
  }

  return `${date} ${time}`;
}

// ============================================================
// Generate Accounting CSV
// ============================================================

function generateLedgerCSV(
  state: FieldPayState,
  transactions: Transaction[]
): string {
  const drivers = new Map(
    state.drivers.map((driver) => [
      driver.id,
      driver,
    ])
  );

  const vehicles = new Map(
    state.vehicles.map((vehicle) => [
      vehicle.id,
      vehicle,
    ])
  );

  const rows = transactions.map((transaction) => {
    const driver = drivers.get(
      transaction.driverId
    );

    const vehicle = vehicles.get(
      transaction.vehicleId
    );

    const verification =
      transaction.verification;

    const assessment =
      verification?.taxAssessment;

    const audit =
      verification?.dpdpAudit;

    const audioStatus = !audit
      ? "NOT_VERIFIED"
      : !audit.audioProvided
        ? "NOT_PROVIDED"
        : audit.audioPurgedAt
          ? "YES"
          : "NO";

    return [
      formatLedgerDate(
        transaction.transactionTime
      ),

      formatLedgerTime(
        transaction.transactionTime
      ),

      formatLedgerDateTime(
        transaction.evidence?.submittedAt
      ),

      formatLedgerDateTime(
        verification?.verifiedAt
      ),

      transaction.id,

      driver?.name ?? "",

      vehicle?.vehicleNumber ?? "",

      transaction.merchantName,

      CATEGORY_LABELS[transaction.category],

      transaction.paymentRail,

      toRupees(transaction.amount).toFixed(2),

      assessment?.classification ??
        "PENDING_VERIFICATION",

      assessment?.gstin ?? "",

      toRupees(
        getTransactionITC(transaction)
      ).toFixed(2),

      verification?.bucket ?? transaction.status,

      transaction.ownerResolution,

      audioStatus,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  const header = CSV_HEADERS
    .map(escapeCsvCell)
    .join(",");

  return [
    header,
    ...rows,
  ].join("\r\n");
}

// ============================================================
// Download CSV
// ============================================================

function downloadLedgerCSV(
  state: FieldPayState,
  transactions: Transaction[],
  mode: ExportMode
): void {
  const csv = generateLedgerCSV(
    state,
    transactions
  );

  const blob = new Blob(
    ["\uFEFF", csv],
    {
      type: "text/csv;charset=utf-8;",
    }
  );

  const url = URL.createObjectURL(blob);

  const anchor = document.createElement("a");

  anchor.href = url;

  anchor.download =
    `FieldPay_${mode === "CLEARED"
      ? "Cleared_Ledger"
      : "Full_Audit"
    }_${getISTDate()}.csv`;

  document.body.appendChild(anchor);

  anchor.click();

  anchor.remove();

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

// ============================================================
// Export Confirmation Modal
// ============================================================

function ExportModal({
  onClose,
}: {
  onClose: () => void;
}) {
  const {
    state,
    showToast,
  } = useFieldPay();

  const [mode, setMode] =
    useState<ExportMode>("CLEARED");

  const transactions = useMemo(() => {
    const selected =
      mode === "CLEARED"
        ? state.transactions.filter(
            isClearedForAccounting
          )
        : state.transactions;

    return [...selected].sort(
      (first, second) =>
        new Date(
          first.transactionTime
        ).getTime() -
        new Date(
          second.transactionTime
        ).getTime()
    );
  }, [mode, state.transactions]);

  const totalAmount = sumMoney(
    transactions.map(
      (transaction) => transaction.amount
    )
  );

  const totalITC = sumMoney(
    transactions.map(getTransactionITC)
  );

  const excludedCount =
    state.transactions.length -
    transactions.length;

  function handleDownload() {
    try {
      downloadLedgerCSV(
        state,
        transactions,
        mode
      );

      showToast(
        "SUCCESS",
        "Ledger exported",
        `${transactions.length} transactions exported successfully.`
      );

      onClose();
    } catch {
      showToast(
        "ERROR",
        "Export failed",
        "Unable to generate the CSV file."
      );
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Export Tally / Zoho CSV"
      description="Choose the records to include in your accounting export."
      icon={<FileSpreadsheet size={20} />}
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
            disabled={transactions.length === 0}
            onClick={handleDownload}
            leftIcon={<Download size={16} />}
          >
            Download CSV
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="space-y-3">
          {[
            {
              id: "CLEARED" as const,

              title: "Cleared expenses",

              description:
                "Include auto-cleared and owner-approved transactions.",

              count: state.transactions.filter(
                isClearedForAccounting
              ).length,
            },
            {
              id: "ALL" as const,

              title: "Complete audit ledger",

              description:
                "Include flagged, pending and unresolved transactions with their current status.",

              count: state.transactions.length,
            },
          ].map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={mode === option.id}
              onClick={() => setMode(option.id)}
              className={cn(
                "flex w-full items-start gap-3",

                "rounded-xl border p-4",

                "text-left transition-colors",

                mode === option.id
                  ? "border-sky-300 bg-sky-50/60"
                  : "border-line bg-white hover:bg-slate-50"
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex h-4 w-4 shrink-0",

                  "items-center justify-center",

                  "rounded-full border",

                  mode === option.id
                    ? "border-paytm-blue"
                    : "border-slate-300"
                )}
              >
                {mode === option.id && (
                  <span className="h-2 w-2 rounded-full bg-paytm-blue" />
                )}
              </span>

              <span className="flex-1">
                <span className="block text-[13px] font-semibold text-ink">
                  {option.title}
                </span>

                <span className="mt-1 block text-xs leading-5 text-ink-muted">
                  {option.description}
                </span>
              </span>

              <Badge
                variant="neutral"
                size="sm"
              >
                {option.count}
              </Badge>
            </button>
          ))}
        </div>

        <div className="space-y-3 rounded-xl bg-slate-50 p-4">
          <div className="flex justify-between text-[13px]">
            <span className="text-ink-muted">
              Transactions
            </span>

            <span className="font-semibold text-ink">
              {transactions.length}
            </span>
          </div>

          <div className="flex justify-between text-[13px]">
            <span className="text-ink-muted">
              Total expense value
            </span>

            <span className="amount font-medium text-ink">
              {formatCurrency(totalAmount, true)}
            </span>
          </div>

          <div className="flex justify-between text-[13px]">
            <span className="text-ink-muted">
              Potential ITC
            </span>

            <span className="amount font-semibold text-emerald-700">
              {formatCurrency(totalITC, true)}
            </span>
          </div>

          <div className="flex justify-between text-[13px]">
            <span className="text-ink-muted">
              Time zone
            </span>

            <span className="font-medium text-ink">
              IST (UTC+05:30)
            </span>
          </div>

          <div className="flex justify-between border-t border-line pt-3 text-[13px]">
            <span className="text-ink-muted">
              File format
            </span>

            <span className="font-medium text-ink">
              CSV · UTF-8
            </span>
          </div>
        </div>

        {mode === "CLEARED" &&
          excludedCount > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 p-3.5">
              <AlertCircle
                size={16}
                className="mt-0.5 shrink-0 text-amber-600"
              />

              <p className="text-xs leading-5 text-amber-800">
                {excludedCount} transactions awaiting
                clearance or adjustment are excluded
                from this export.
              </p>
            </div>
          )}

        <p className="text-xs leading-5 text-ink-muted">
          Includes 17 ledger columns with payment,
          proof submission and AI verification
          timestamps in IST. Map the CSV fields to
          your accounting software&apos;s import
          configuration.
        </p>
      </div>
    </Modal>
  );
}

// ============================================================
// Tax Summary Cards
// ============================================================

function TaxSummaryCards() {
  const { state } = useFieldPay();

  const summary = useTaxSummary();

  const taxableValue = sumMoney(
    state.transactions
      .filter(
        (transaction) =>
          isClearedForAccounting(transaction) &&
          transaction.verification?.taxAssessment
            .classification === "GST_ELIGIBLE"
      )
      .map(
        (transaction) =>
          transaction.verification?.taxAssessment
            .taxableAmount ?? 0
      )
  );

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Non-GST Summary */}

      <section className="fieldpay-card p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
            <ReceiptText
              size={21}
              strokeWidth={1.8}
            />
          </div>

          <Badge
            variant="neutral"
            size="sm"
          >
            No ITC assigned
          </Badge>
        </div>

        <h3 className="mt-5 text-[13px] font-medium text-ink-muted">
          Non-credit expenses
        </h3>

        <p className="amount mt-1.5 text-[30px] font-semibold tracking-[-0.04em] text-ink">
          {formatCurrency(summary.nonGstSpend)}
        </p>

        <p className="mt-1 text-xs text-ink-muted">
          {summary.nonGstCount} transactions · Diesel
          and driver bhatta
        </p>

        <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
          <span className="text-[13px] text-ink-muted">
            Input tax credit
          </span>

          <span className="amount text-lg font-semibold text-ink">
            ₹0
          </span>
        </div>
      </section>

      {/* GST Summary */}

      <section className="fieldpay-card p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <FileCheck2
              size={21}
              strokeWidth={1.8}
            />
          </div>

          <Badge
            variant="success"
            size="sm"
            dot
          >
            GST invoices
          </Badge>
        </div>

        <h3 className="mt-5 text-[13px] font-medium text-ink-muted">
          GST-eligible expenses
        </h3>

        <p className="amount mt-1.5 text-[30px] font-semibold tracking-[-0.04em] text-ink">
          {formatCurrency(summary.gstEligibleSpend)}
        </p>

        <p className="mt-1 text-xs text-ink-muted">
          {summary.gstEligibleCount} invoices ·{" "}
          {formatCurrency(taxableValue, true)}
          {" "}taxable value
        </p>

        <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
          <span className="text-[13px] text-ink-muted">
            Potential recoverable ITC
          </span>

          <span className="amount text-lg font-semibold text-emerald-700">
            {formatCurrency(
              summary.potentialRecoverableItc,
              true
            )}
          </span>
        </div>
      </section>
    </div>
  );
}

// ============================================================
// Expense Distribution
// ============================================================

function ExpenseDistribution() {
  const { state } = useFieldPay();

  const categories = useMemo(
    () => selectCategoryDistribution(state),
    [state]
  );

  const totalSpend = useMemo(
    () => selectMonthlyFleetSpend(state),
    [state]
  );

  const colors = {
    diesel: "#002970",
    tyres_spares: "#00BAF2",
    repair: "#7C9BC8",
    bhatta: "#A8CFDE",
  };

  return (
    <section className="fieldpay-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="section-title">
            Where the fleet spends
          </h2>

          <p className="section-description mt-1">
            Expense distribution across all vehicles
          </p>
        </div>

        <div className="text-right">
          <p className="text-xs text-ink-muted">
            Total fleet spend
          </p>

          <p className="amount mt-1 text-xl font-semibold text-ink">
            {formatCurrency(totalSpend)}
          </p>
        </div>
      </div>

      <div className="mt-6 flex h-3 w-full gap-1 overflow-hidden rounded-full bg-slate-100">
        {categories.map((category) => (
          <div
            key={category.category}
            title={`${category.label}: ${formatCurrency(
              category.amount
            )}`}
            className="h-full transition-all duration-300"
            style={{
              flexGrow: category.amount,

              flexBasis: 0,

              backgroundColor:
                colors[category.category],
            }}
          />
        ))}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-5 xl:grid-cols-4">
        {categories.map((category) => (
          <div key={category.category}>
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                style={{
                  backgroundColor:
                    colors[category.category],
                }}
              />

              <span className="text-xs text-ink-muted">
                {category.label}
              </span>
            </div>

            <p className="amount mt-2 text-[18px] font-semibold text-ink">
              {formatCurrency(category.amount)}
            </p>

            <p className="mt-0.5 text-[11px] text-ink-muted">
              {category.percentage.toFixed(1)}%
              {" "}of total spend
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

// ============================================================
// Per-Driver Expense Breakdown
// ============================================================

function DriverBreakdown() {
  const {
    state,
    setOwnerTab,
  } = useFieldPay();

  const drivers = useMemo(
    () => selectDriverSpendBreakdown(state),
    [state]
  );

  const totals = {
    diesel: sumMoney(
      drivers.map((driver) => driver.diesel)
    ),

    tyresSpares: sumMoney(
      drivers.map((driver) => driver.tyresSpares)
    ),

    repair: sumMoney(
      drivers.map((driver) => driver.repair)
    ),

    bhatta: sumMoney(
      drivers.map((driver) => driver.bhatta)
    ),

    totalSpend: sumMoney(
      drivers.map((driver) => driver.totalSpend)
    ),

    flaggedCount: drivers.reduce(
      (total, driver) =>
        total + driver.flaggedCount,
      0
    ),
  };

  return (
    <section className="fieldpay-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-6">
        <div>
          <h2 className="section-title">
            Driver expense breakdown
          </h2>

          <p className="section-description mt-1">
            Spending by vehicle and expense category
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOwnerTab("audit")}
          className="flex items-center gap-1.5 text-xs font-medium text-paytm-blue hover:underline"
        >
          View audit ledger

          <ArrowUpRight size={14} />
        </button>
      </div>

      <div className="fieldpay-scroll overflow-x-auto border-t border-line">
        <table className="w-full min-w-[850px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line bg-slate-50">
              {[
                "Driver & van",
                "Diesel",
                "Tyres / Spares",
                "Repair",
                "Bhatta",
                "Total",
                "Flagged",
              ].map((label, index) => (
                <th
                  key={label}
                  className={cn(
                    "whitespace-nowrap px-4 py-3.5",

                    "text-[11px] font-semibold tracking-wide",

                    "text-ink-muted uppercase",

                    index === 0
                      ? "pl-6 text-left"
                      : "text-right",

                    index === 6 && "pr-6"
                  )}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-line">
            {drivers.map((driver) => (
              <tr
                key={driver.driverId}
                className="transition-colors hover:bg-slate-50"
              >
                <td className="whitespace-nowrap py-4 pr-4 pl-6">
                  <p className="text-[13px] font-semibold text-ink">
                    {driver.driverName}
                  </p>

                  <p className="mt-1 text-[11px] text-ink-muted">
                    {driver.vehicleNumber}
                  </p>
                </td>

                {[
                  driver.diesel,
                  driver.tyresSpares,
                  driver.repair,
                  driver.bhatta,
                ].map((amount, index) => (
                  <td
                    key={index}
                    className="amount whitespace-nowrap px-4 py-4 text-right text-[13px] text-ink-secondary"
                  >
                    {formatCurrency(amount)}
                  </td>
                ))}

                <td className="amount whitespace-nowrap px-4 py-4 text-right text-sm font-semibold text-ink">
                  {formatCurrency(driver.totalSpend)}
                </td>

                <td className="py-4 pr-6 pl-4 text-right">
                  {driver.flaggedCount > 0 ? (
                    <Badge
                      variant="danger"
                      size="sm"
                    >
                      {driver.flaggedCount} flagged
                    </Badge>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                      <CheckCircle2 size={13} />

                      Clear
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>

          <tfoot>
            <tr className="border-t border-line bg-slate-50">
              <td className="py-4 pr-4 pl-6 text-[13px] font-semibold text-ink">
                Fleet total
              </td>

              {[
                totals.diesel,
                totals.tyresSpares,
                totals.repair,
                totals.bhatta,
                totals.totalSpend,
              ].map((amount, index) => (
                <td
                  key={index}
                  className="amount whitespace-nowrap px-4 py-4 text-right text-[13px] font-semibold text-ink"
                >
                  {formatCurrency(amount)}
                </td>
              ))}

              <td className="py-4 pr-6 pl-4 text-right text-[13px] font-semibold">
                {totals.flaggedCount}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

// ============================================================
// Detailed Accounting Coverage
// ============================================================

function AccountingCoverage() {
  const {
    state,
    setOwnerTab,
  } = useFieldPay();

  const clearedTransactions =
    state.transactions.filter(
      isClearedForAccounting
    );

  const pendingTransactions =
    state.transactions.filter(
      (transaction) =>
        !isClearedForAccounting(transaction)
    );

  const clearedAmount = sumMoney(
    clearedTransactions.map(
      (transaction) => transaction.amount
    )
  );

  const pendingAmount = sumMoney(
    pendingTransactions.map(
      (transaction) => transaction.amount
    )
  );

  const taxSummary = calculateTaxSummary(
    state.transactions
  );

  return (
    <section className="fieldpay-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-paytm-light text-paytm-navy">
          <Wallet size={19} />
        </div>

        <div>
          <h2 className="section-title">
            Accounting readiness
          </h2>

          <p className="section-description mt-1">
            Based on individual expense records
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-xs text-ink-muted">
            Cleared for export
          </p>

          <p className="amount mt-2 text-xl font-semibold text-ink">
            {formatCurrency(clearedAmount)}
          </p>

          <p className="mt-1 text-xs text-emerald-700">
            {clearedTransactions.length} transactions
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-xs text-ink-muted">
            Awaiting clearance
          </p>

          <p className="amount mt-2 text-xl font-semibold text-ink">
            {formatCurrency(pendingAmount)}
          </p>

          <p className="mt-1 text-xs text-amber-700">
            {pendingTransactions.length} transactions
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-xs text-ink-muted">
            GST details to review
          </p>

          <p className="amount mt-2 text-xl font-semibold text-ink">
            {formatCurrency(
              taxSummary.gstReviewSpend
            )}
          </p>

          <p className="mt-1 text-xs text-ink-muted">
            {taxSummary.gstReviewCount} transactions
          </p>
        </div>
      </div>

      {pendingTransactions.length > 0 && (
        <button
          type="button"
          onClick={() => setOwnerTab("audit")}
          className="mt-4 flex items-center gap-1 text-xs font-medium text-paytm-blue hover:underline"
        >
          Review outstanding expenses

          <ChevronRight size={14} />
        </button>
      )}
    </section>
  );
}

// ============================================================
// Main GST & Tally Dashboard
// ============================================================

export default function GstTab() {
  const { state } = useFieldPay();

  const [exportOpen, setExportOpen] =
    useState(false);

  return (
    <>
      <div className="space-y-5">
        {/* Dashboard Header */}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-[19px] font-semibold tracking-[-0.03em] text-ink">
              GST & accounting
            </h2>

            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <CalendarDays size={14} />

              <span>
                Updated {formatDate(
                  state.lastUpdatedAt
                )}
              </span>

              <span>·</span>

              <span>
                {state.transactions.length} detailed
                transactions
              </span>
            </div>
          </div>

          <Button
            onClick={() => setExportOpen(true)}
            leftIcon={
              <Download
                size={17}
                strokeWidth={1.8}
              />
            }
          >
            Export Tally / Zoho CSV
          </Button>
        </div>

        {/* Tax Summary */}

        <TaxSummaryCards />

        {/* Fleet Category Distribution */}

        <ExpenseDistribution />

        {/* Driver Spend Table */}

        <DriverBreakdown />

        {/* Accounting Status */}

        <AccountingCoverage />

        {/* Accounting Information */}

        <div className="flex items-start gap-3 rounded-xl border border-line bg-white p-4">
          <ShieldCheck
            size={18}
            className="mt-0.5 shrink-0 text-emerald-600"
          />

          <div className="space-y-2">
            <p className="text-xs leading-5 text-ink-secondary">
              The fleet breakdown includes 30 days of
              historical spending. Tax calculations
              and CSV exports use individually recorded
              transactions with supporting evidence.
            </p>

            <p className="text-xs leading-5 text-ink-muted">
              GSTIN format and invoice details are
              checked automatically. Potential ITC
              remains subject to accounting review.
            </p>
          </div>
        </div>

        {/* Merchant Details */}

        <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-2">
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <IndianRupee size={14} />

            <span>
              All amounts in INR
            </span>
          </div>

          <p className="text-xs text-ink-muted">
            Merchant GSTIN:{" "}
            <span className="font-medium text-ink-secondary">
              {state.merchant.gstin}
            </span>
          </p>
        </div>
      </div>

      {exportOpen && (
        <ExportModal
          onClose={() => setExportOpen(false)}
        />
      )}
    </>
  );
}