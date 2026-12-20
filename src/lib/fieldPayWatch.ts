import type {
  FieldPayState,
  VehicleFuelAnalytics,
  ISODateTime,
  Money,
  OwnerTab,
} from "./types";

import {
  formatCurrency,
  formatPercentage,
  getISTDate,
  addDays,
  nowISO,
  sumMoney,
} from "./utils";

import {
  selectPendingReviews,
  selectRecentLiveTransactions,
  selectRecentFleetHistory,
} from "./selectors";

import {
  previewMondayBatch,
  hasCompletedMondayBatch,
} from "./fundingEngine";

import {
  isDriverOperational,
} from "./driverLifecycleEngine";

import {
  calculateTaxSummary,
} from "./taxEngine";

// ============================================================
// FieldPay Watch — Alert Types
// ============================================================

export type WatchSeverity =
  | "CRITICAL"
  | "WARNING"
  | "INFO";

export type WatchCategory =
  | "FUEL"
  | "DRIVER"
  | "WALLET"
  | "AUDIT"
  | "FLEET"
  | "GST"
  | "FUNDING";

export interface WatchAlert {
  id: string;

  category: WatchCategory;

  severity: WatchSeverity;

  title: string;

  description: string;

  recommendation: string;

  financialImpact?: Money;

  driverId?: string;

  transactionId?: string;

  vehicleId?: string;

  targetTab: OwnerTab;

  detectedAt: ISODateTime;
}

export interface WatchScanResult {
  scannedAt: ISODateTime;

  alerts: WatchAlert[];

  criticalCount: number;

  warningCount: number;

  infoCount: number;

  driversScanned: number;

  transactionsScanned: number;

  vehiclesScanned: number;
}

// ============================================================
// Monitoring Thresholds
// ============================================================

export const WATCH_CONFIG = {
  LOW_BALANCE_PERCENT: 15,

  IDLE_WALLET_DAYS: 7,

  REPEATED_FLAGS: 2,

  FLAG_LOOKBACK_DAYS: 7,

  FREQUENT_DIESEL_COUNT: 3,

  FREQUENT_DIESEL_HOURS: 4,

  DRIVER_SPEND_SPIKE_PERCENT: 40,

  FLEET_SPEND_SPIKE_PERCENT: 25,

  MIN_HISTORY_DAYS: 7,

  MIN_SPEND_FOR_COMPARISON: 50000,

  DAILY_SCAN_HOUR_IST: 8,
} as const;

// ============================================================
// Main Monitoring Engine
// ============================================================

export function runFieldPayWatch(
  state: FieldPayState,
  fuelAnalytics: VehicleFuelAnalytics[],
  reference: ISODateTime = nowISO(),
  reviewPreviousDay = false
): WatchScanResult {
  const alerts: WatchAlert[] = [];

  const now = new Date(reference).getTime();

  const today = getISTDate(reference);

  const spendingDate = reviewPreviousDay
    ? getISTDate(addDays(reference, -1))
    : today;

  const spendingLabel = reviewPreviousDay
    ? "Yesterday's"
    : "Today's";

  const activeDrivers = state.drivers.filter(
    isDriverOperational
  );

  const walletMode =
    state.operatingMode === "WALLET";

  const recentTransactions =
    state.transactions.filter(
      (transaction) =>
        new Date(
          transaction.transactionTime
        ).getTime() <= now
    );

  const pendingReviews =
    selectPendingReviews(state).filter(
      (transaction) =>
        new Date(
          transaction.transactionTime
        ).getTime() <= now
    );

  const recentHistory =
    selectRecentFleetHistory(
      state,
      reference
    );

  const liveTransactions =
    selectRecentLiveTransactions(
      state,
      reference
    ).filter(
      (transaction) =>
        new Date(
          transaction.transactionTime
        ).getTime() <= now
    );

  function addAlert(
    alert: Omit<WatchAlert, "detectedAt">
  ) {
    alerts.push({
      ...alert,
      detectedAt: reference,
    });
  }

  // ==========================================================
  // 1. Fuel Efficiency Monitoring
  // ==========================================================

  for (const vehicle of fuelAnalytics) {
    const driver = activeDrivers.find(
      (item) =>
        item.id === vehicle.driverId &&
        item.vehicleId === vehicle.vehicleId
    );

    if (
      !driver ||
      vehicle.driftPercentage === null ||
      vehicle.status === "INSUFFICIENT_DATA" ||
      vehicle.status === "NORMAL"
    ) {
      continue;
    }

    const baseline =
      vehicle.peerAverageCostPerKm ??
      vehicle.baselineCostPerKm;

    const estimatedExcess = Math.max(
      0,
      Math.round(
        vehicle.totalDieselSpend -
          baseline * vehicle.totalDistanceKm
      )
    );

    addAlert({
      id: `fuel-drift-${vehicle.vehicleId}`,

      category: "FUEL",

      severity:
        vehicle.status === "FLAGGED"
          ? "CRITICAL"
          : "WARNING",

      title: `Higher fuel costs · ${driver.name}`,

      description:
        `${vehicle.vehicleNumber} is spending ` +
        `${formatCurrency(
          vehicle.averageCostPerKm,
          true
        )}/km against an expected ` +
        `${formatCurrency(baseline, true)}/km. ` +
        `Fuel cost is ${formatPercentage(
          vehicle.driftPercentage
        )} above baseline.`,

      recommendation:
        "Review diesel receipts, route conditions and vehicle maintenance.",

      financialImpact: estimatedExcess,

      driverId: driver.id,

      vehicleId: vehicle.vehicleId,

      targetTab: "overview",
    });
  }

  // ==========================================================
  // 2. Daily Spending History
  // Avoid double-counting seeded transactions.
  // ==========================================================

  const dailySpend = new Map<
    string,
    Map<string, Money>
  >();

  const fleetDailySpend =
    new Map<string, Money>();

  function recordSpend(
    driverId: string,
    date: string,
    amount: Money
  ) {
    const driverDays =
      dailySpend.get(driverId) ??
      new Map<string, Money>();

    driverDays.set(
      date,
      (driverDays.get(date) ?? 0) + amount
    );

    dailySpend.set(driverId, driverDays);

    fleetDailySpend.set(
      date,
      (fleetDailySpend.get(date) ?? 0) +
        amount
    );
  }

  for (const record of recentHistory) {
    recordSpend(
      record.driverId,
      record.date,
      record.totalSpend
    );
  }

  for (const transaction of liveTransactions) {
    recordSpend(
      transaction.driverId,
      getISTDate(transaction.transactionTime),
      transaction.amount
    );
  }

  function spendingBaseline(
    days: Map<string, Money>
  ): Money | null {
    const previousDays = [...days.entries()]
      .filter(
        ([date, amount]) =>
          date < spendingDate && amount > 0
      )
      .map(([, amount]) => amount);

    if (
      previousDays.length <
      WATCH_CONFIG.MIN_HISTORY_DAYS
    ) {
      return null;
    }

    return Math.round(
      sumMoney(previousDays) /
        previousDays.length
    );
  }

  // ==========================================================
  // 3. Individual Driver Monitoring
  // ==========================================================

  for (const driver of activeDrivers) {
    const driverTransactions =
      recentTransactions.filter(
        (transaction) =>
          transaction.driverId === driver.id
      );

    const driverDays =
      dailySpend.get(driver.id) ??
      new Map<string, Money>();

    const todaySpend =
      driverDays.get(spendingDate) ?? 0;

    const averageSpend =
      spendingBaseline(driverDays);

    // --------------------------------------------------------
    // 3A. Unusual daily spending
    // --------------------------------------------------------

    if (
      averageSpend !== null &&
      averageSpend > 0 &&
      todaySpend >=
        WATCH_CONFIG.MIN_SPEND_FOR_COMPARISON
    ) {
      const increase =
        ((todaySpend - averageSpend) /
          averageSpend) *
        100;

      if (
        increase >=
        WATCH_CONFIG.DRIVER_SPEND_SPIKE_PERCENT
      ) {
        addAlert({
          id: `driver-spike-${driver.id}-${spendingDate}`,

          category: "DRIVER",

          severity: "WARNING",

          title: `Spending spike · ${driver.name}`,

          description:
            `${spendingLabel} spending was ` +
            `${formatCurrency(todaySpend)}, ` +
            `${increase.toFixed(1)}% above the ` +
            `usual active-day average of ` +
            `${formatCurrency(averageSpend)}.`,

          recommendation:
            "Check whether additional deliveries, repairs or route changes explain the increase.",

          financialImpact:
            todaySpend - averageSpend,

          driverId: driver.id,

          targetTab: "audit",
        });
      }
    }

    // --------------------------------------------------------
    // 3B. Repeated flagged expenses
    // --------------------------------------------------------

    const flagStart = new Date(
      addDays(
        reference,
        -WATCH_CONFIG.FLAG_LOOKBACK_DAYS
      )
    ).getTime();

    const repeatedFlags = pendingReviews.filter(
      (transaction) =>
        transaction.driverId === driver.id &&
        transaction.verification?.bucket ===
          "RED" &&
        new Date(
          transaction.transactionTime
        ).getTime() >= flagStart
    );

    if (
      repeatedFlags.length >=
      WATCH_CONFIG.REPEATED_FLAGS
    ) {
      const flaggedAmount = sumMoney(
        repeatedFlags.map(
          (transaction) => transaction.amount
        )
      );

      addAlert({
        id: `repeated-flags-${driver.id}`,

        category: "DRIVER",

        severity: "CRITICAL",

        title: `Repeated flags · ${driver.name}`,

        description:
          `${repeatedFlags.length} unresolved ` +
          `flagged expenses worth ` +
          `${formatCurrency(flaggedAmount)} ` +
          `in the last 7 days.`,

        recommendation:
          "Review the flagged receipts together and request clarification where needed.",

        driverId: driver.id,

        transactionId: repeatedFlags[0].id,

        targetTab: "audit",
      });
    }

    // --------------------------------------------------------
    // 3C. Frequent diesel purchases
    // --------------------------------------------------------

    const dieselTransactions =
      driverTransactions
        .filter(
          (transaction) =>
            transaction.category === "diesel" &&
            new Date(
              transaction.transactionTime
            ).getTime() >=
              now - 24 * 60 * 60 * 1000
        )
        .sort(
          (first, second) =>
            new Date(
              first.transactionTime
            ).getTime() -
            new Date(
              second.transactionTime
            ).getTime()
        );

    const dieselWindow =
      WATCH_CONFIG.FREQUENT_DIESEL_HOURS *
      60 *
      60 *
      1000;

    for (
      let index = 0;
      index <=
      dieselTransactions.length -
        WATCH_CONFIG.FREQUENT_DIESEL_COUNT;
      index++
    ) {
      const group = dieselTransactions.slice(
        index,
        index +
          WATCH_CONFIG.FREQUENT_DIESEL_COUNT
      );

      const firstTime = new Date(
        group[0].transactionTime
      ).getTime();

      const lastTime = new Date(
        group[group.length - 1].transactionTime
      ).getTime();

      if (lastTime - firstTime <= dieselWindow) {
        const total = sumMoney(
          group.map(
            (transaction) => transaction.amount
          )
        );

        addAlert({
          id: `diesel-frequency-${driver.id}-${group[0].id}`,

          category: "FUEL",

          severity: "WARNING",

          title:
            `Frequent diesel fills · ${driver.name}`,

          description:
            `${group.length} diesel purchases ` +
            `worth ${formatCurrency(total)} ` +
            `within 4 hours.`,

          recommendation:
            "Check the fuel receipts and odometer readings for these purchases.",

          driverId: driver.id,

          transactionId: group[0].id,

          targetTab: "audit",
        });

        break;
      }
    }

    // --------------------------------------------------------
    // 3D. Low wallet balance
    // --------------------------------------------------------

    const budget = driver.policy.weeklyBudget;

    const balance = driver.wallet.balance;

    if (walletMode && budget > 0) {
      const remainingPercent =
        (balance / budget) * 100;

      if (
        remainingPercent <=
        WATCH_CONFIG.LOW_BALANCE_PERCENT
      ) {
        addAlert({
          id: `low-balance-${driver.id}`,

          category: "WALLET",

          severity:
            balance === 0
              ? "CRITICAL"
              : "WARNING",

          title:
            `Low wallet balance · ${driver.name}`,

          description:
            `${formatCurrency(balance)} remaining ` +
            `against a weekly allocation of ` +
            `${formatCurrency(budget)}.`,

          recommendation:
            "Review upcoming deliveries and fund the wallet if necessary.",

          driverId: driver.id,

          targetTab: "policies",
        });
      }
    }

    // --------------------------------------------------------
    // 3E. Idle wallet funds
    // --------------------------------------------------------

    const idleStart = getISTDate(
      addDays(
        reference,
        -WATCH_CONFIG.IDLE_WALLET_DAYS
      )
    );

    const hasRecentActivity =
      [...driverDays.entries()].some(
        ([date, amount]) =>
          date >= idleStart &&
          date <= today &&
          amount > 0
      );

    const lastFundedAt =
      driver.wallet.lastFundedAt;

    if (
      walletMode &&
      balance > 0 &&
      lastFundedAt !== null &&
      getISTDate(lastFundedAt) < idleStart &&
      !hasRecentActivity
    ) {
      addAlert({
        id: `idle-wallet-${driver.id}`,

        category: "WALLET",

        severity: "INFO",

        title:
          `Unused wallet funds · ${driver.name}`,

        description:
          `${formatCurrency(balance)} remains ` +
          `in the wallet with no recorded ` +
          `spending for at least 7 days.`,

        recommendation:
          "Check whether the driver is on leave or requires a smaller weekly allocation.",

        driverId: driver.id,

        targetTab: "policies",
      });
    }
  }

  // ==========================================================
  // 4. Overdue Expense Proofs
  // ==========================================================

  const overdueProofs =
    recentTransactions.filter((transaction) => {
      if (!transaction.proofRequired) {
        return false;
      }

      if (
        transaction.status !== "PROOF_PENDING" &&
        transaction.status !== "PROOF_REQUESTED" &&
        transaction.status !== "OVERDUE"
      ) {
        return false;
      }

      return (
        new Date(
          transaction.proofDeadline
        ).getTime() < now
      );
    });

  if (overdueProofs.length > 0) {
    const totalOverdue = sumMoney(
      overdueProofs.map(
        (transaction) => transaction.amount
      )
    );

    const affectedDrivers = new Set(
      overdueProofs.map(
        (transaction) => transaction.driverId
      )
    ).size;

    addAlert({
      id: "overdue-proofs",

      category: "AUDIT",

      severity: "CRITICAL",

      title: "Expense proofs overdue",

      description:
        `${overdueProofs.length} overdue receipts ` +
        `worth ${formatCurrency(totalOverdue)} ` +
        `across ${affectedDrivers} drivers.`,

      recommendation:
        "Follow up with the affected drivers for pending receipts.",

      targetTab: "audit",
    });
  }

  // ==========================================================
  // 5. Duplicate Receipt Detection
  // ==========================================================

  const duplicates = pendingReviews.filter(
    (transaction) =>
      transaction.verification
        ?.duplicateDetected === true
  );

  if (duplicates.length > 0) {
    const amount = sumMoney(
      duplicates.map(
        (transaction) => transaction.amount
      )
    );

    addAlert({
      id: "duplicate-receipts",

      category: "AUDIT",

      severity: "CRITICAL",

      title: "Possible duplicate receipts",

      description:
        `${duplicates.length} unresolved duplicate ` +
        `receipt alerts involving ` +
        `${formatCurrency(amount)}.`,

      recommendation:
        "Compare the original payments before approving these expenses.",

      transactionId: duplicates[0].id,

      targetTab: "audit",
    });
  }

  // ==========================================================
  // 6. Pending Expense Investigations
  // ==========================================================

  const redFlags = pendingReviews.filter(
    (transaction) =>
      transaction.verification?.bucket === "RED"
  );

  const yellowFlags = pendingReviews.filter(
    (transaction) =>
      transaction.verification?.bucket === "YELLOW"
  );

  if (pendingReviews.length > 0) {
    addAlert({
      id: "pending-investigations",

      category: "AUDIT",

      severity:
        redFlags.length > 0
          ? "WARNING"
          : "INFO",

      title: "Expenses awaiting review",

      description:
        `${redFlags.length} flagged expenses and ` +
        `${yellowFlags.length} quick checks ` +
        `are awaiting your review.`,

      recommendation:
        "Resolve pending expenses before the next funding cycle.",

      targetTab: "audit",
    });
  }

  // ==========================================================
  // 7. Fleet-Wide Spending Spike
  // ==========================================================

  const fleetBaseline =
    spendingBaseline(fleetDailySpend);

  const todayFleetSpend =
    fleetDailySpend.get(spendingDate) ?? 0;

  if (
    fleetBaseline !== null &&
    fleetBaseline > 0 &&
    todayFleetSpend >=
      WATCH_CONFIG.MIN_SPEND_FOR_COMPARISON
  ) {
    const increase =
      ((todayFleetSpend - fleetBaseline) /
        fleetBaseline) *
      100;

    if (
      increase >=
      WATCH_CONFIG.FLEET_SPEND_SPIKE_PERCENT
    ) {
      addAlert({
        id: `fleet-spike-${spendingDate}`,

        category: "FLEET",

        severity: "WARNING",

        title: "Fleet spending above average",

        description:
          `${spendingLabel} fleet spending reached ` +
          `${formatCurrency(todayFleetSpend)}, ` +
          `${increase.toFixed(1)}% above the ` +
          `usual active-day average of ` +
          `${formatCurrency(fleetBaseline)}.`,

        recommendation:
          "Review category-wise spending and identify unusual expenses.",

        financialImpact:
          todayFleetSpend - fleetBaseline,

        targetTab: "overview",
      });
    }
  }

  // ==========================================================
  // 8. Monday Funding Readiness
  // ==========================================================

  if (
    walletMode &&
    !hasCompletedMondayBatch(
      state,
      reference
    )
  ) {
    const batch = previewMondayBatch(
      state,
      "IMPS",
      reference
    );

    const availableBankBalance =
      state.merchant.bankAccount.availableBalance;

    if (
      batch.totalFundedAmount >
      availableBankBalance
    ) {
      const shortfall =
        batch.totalFundedAmount -
        availableBankBalance;

      addAlert({
        id: `funding-shortfall-${batch.fundingWeek}`,

        category: "FUNDING",

        severity: "CRITICAL",

        title: "Monday funding shortfall",

        description:
          `The upcoming batch requires ` +
          `${formatCurrency(
            batch.totalFundedAmount
          )}, but only ` +
          `${formatCurrency(
            availableBankBalance
          )} is available.`,

        recommendation:
          "Add funds to the merchant account or adjust individual top-ups.",

        financialImpact: shortfall,

        targetTab: "overview",
      });
    }

    const pendingDeductions = sumMoney(
      state.scheduledDeductions
        .filter(
          (deduction) =>
            deduction.status === "SCHEDULED" ||
            deduction.status ===
              "PARTIALLY_APPLIED"
        )
        .map(
          (deduction) =>
            deduction.remainingAmount
        )
    );

    const carriedForward = Math.max(
      0,
      pendingDeductions -
        batch.totalDeductions
    );

    if (carriedForward > 0) {
      addAlert({
        id: `pending-deductions-${batch.fundingWeek}`,

        category: "FUNDING",

        severity: "INFO",

        title: "Adjustments carrying forward",

        description:
          `${formatCurrency(carriedForward)} ` +
          `in scheduled deductions cannot be ` +
          `fully applied in the upcoming batch.`,

        recommendation:
          "Review outstanding adjustments before processing Monday funding.",

        targetTab: "overview",
      });
    }
  }

  // ==========================================================
  // 9. GST and Accounting Monitoring
  // ==========================================================

  const taxSummary = calculateTaxSummary(
    recentTransactions
  );

  if (taxSummary.gstReviewCount > 0) {
    addAlert({
      id: "gst-review",

      category: "GST",

      severity: "INFO",

      title: "GST invoices awaiting review",

      description:
        `${taxSummary.gstReviewCount} expenses ` +
        `worth ${formatCurrency(
          taxSummary.gstReviewSpend
        )} require accounting review.`,

      recommendation:
        "Check invoice details and GSTIN before including eligible credits in the ledger.",

      targetTab: "gst",
    });
  }

  // ==========================================================
  // 10. Failed Expense Verifications
  // ==========================================================

  const failedVerifications =
    recentTransactions.filter(
      (transaction) =>
        transaction.status ===
        "VERIFICATION_FAILED"
    );

  if (failedVerifications.length > 0) {
    addAlert({
      id: "verification-failed",

      category: "AUDIT",

      severity: "WARNING",

      title: "Receipt verification incomplete",

      description:
        `${failedVerifications.length} receipts ` +
        `could not be verified successfully.`,

      recommendation:
        "Ask the affected drivers to retry proof submission.",

      targetTab: "audit",
    });
  }

  // ==========================================================
  // 11. Prioritise Alerts
  // ==========================================================

  const priority: Record<
    WatchSeverity,
    number
  > = {
    CRITICAL: 0,
    WARNING: 1,
    INFO: 2,
  };

  alerts.sort(
    (first, second) =>
      priority[first.severity] -
        priority[second.severity] ||
      first.title.localeCompare(second.title)
  );

  return {
    scannedAt: reference,

    alerts,

    criticalCount: alerts.filter(
      (alert) =>
        alert.severity === "CRITICAL"
    ).length,

    warningCount: alerts.filter(
      (alert) =>
        alert.severity === "WARNING"
    ).length,

    infoCount: alerts.filter(
      (alert) =>
        alert.severity === "INFO"
    ).length,

    driversScanned: activeDrivers.length,

    transactionsScanned:
      recentTransactions.length,

    vehiclesScanned: fuelAnalytics.length,
  };
}