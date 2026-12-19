import type {
  FieldPayState,
  DashboardMetrics,
  DriverSpendBreakdown,
  Transaction,
  ExpenseCategory,
  VerificationBucket,
  ISODateTime,
  Money,
} from "./types";

import {
  getTotalWalletBalance,
  isEmergencyExpired,
} from "./walletEngine";

import {
  getTotalPendingDeductions,
} from "./fundingEngine";

import {
  calculateTaxSummary,
  getTransactionITC,
} from "./taxEngine";

import {
  addDays,
  getISTDate,
  normalizeText,
  nowISO,
  sumMoney,
} from "./utils";

import {
  CATEGORY_LABELS,
  DEMO_CONFIG,
  SUBSCRIPTION,
} from "./constants";

import {
  isDriverOperational,
} from "./driverLifecycleEngine";
// ============================================================
// Rolling Fleet History
// ============================================================

export function selectRecentFleetHistory(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
) {
  const startDate = getISTDate(
    addDays(
      reference,
      -DEMO_CONFIG.HISTORY_DAYS
    )
  );

  const endDate = getISTDate(reference);

  return state.fleetHistory.filter(
    (record) =>
      record.date >= startDate &&
      record.date <= endDate
  );
}

// ============================================================
// Recent Live Demo Transactions
// ============================================================

export function selectRecentLiveTransactions(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
): Transaction[] {
  const startDate = getISTDate(
    addDays(
      reference,
      -DEMO_CONFIG.HISTORY_DAYS
    )
  );

  const endDate = getISTDate(reference);

  const includedIds = new Set(
    state.fleetHistory.flatMap(
      (record) => record.includedTransactionIds
    )
  );

  return state.transactions.filter(
    (transaction) => {
      const date = getISTDate(
        transaction.transactionTime
      );

      return (
        transaction.source === "LIVE_DEMO" &&
        !includedIds.has(transaction.id) &&
        date >= startDate &&
        date <= endDate
      );
    }
  );
}

// ============================================================
// Total Fleet Spending
// ============================================================

export function selectMonthlyFleetSpend(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
): Money {
  const historicalSpend = sumMoney(
    selectRecentFleetHistory(
      state,
      reference
    ).map((record) => record.totalSpend)
  );

  const liveSpend = sumMoney(
    selectRecentLiveTransactions(
      state,
      reference
    ).map((transaction) => transaction.amount)
  );

  return historicalSpend + liveSpend;
}

// ============================================================
// Owner Review Detection
// ============================================================

export function needsOwnerReview(
  transaction: Transaction
): boolean {
  const bucket =
    transaction.verification?.bucket;

  return (
    transaction.status === "VERIFIED" &&
    (
      bucket === "YELLOW" ||
      bucket === "RED"
    ) &&
    (
      transaction.ownerResolution === "PENDING" ||
      transaction.ownerResolution === "UNDER_REVIEW"
    )
  );
}

export function selectPendingReviews(
  state: FieldPayState
): Transaction[] {
  return state.transactions.filter(
    needsOwnerReview
  );
}

// ============================================================
// Main Dashboard KPIs
// ============================================================

export function selectDashboardMetrics(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
): DashboardMetrics {
  const pendingReviews =
    selectPendingReviews(state);

  const greenCount = state.transactions.filter(
    (transaction) =>
      transaction.status === "VERIFIED" &&
      transaction.verification?.bucket === "GREEN"
  ).length;

  const yellowCount = pendingReviews.filter(
    (transaction) =>
      transaction.verification?.bucket === "YELLOW"
  ).length;

  const redCount = pendingReviews.filter(
    (transaction) =>
      transaction.verification?.bucket === "RED"
  ).length;

  const pendingProofCount =
    state.transactions.filter(
      (transaction) =>
        transaction.status !== "VERIFIED"
    ).length;

  const pendingEmergencyCount =
    state.emergencyRequests.filter(
      (request) =>
        request.status === "PENDING" &&
        !isEmergencyExpired(request, reference)
    ).length;

  const taxSummary = calculateTaxSummary(
    state.transactions
  );

  return {
    monthlyFleetSpend: selectMonthlyFleetSpend(
      state,
      reference
    ),

    totalWalletBalance:
      getTotalWalletBalance(
        state.drivers.filter(
          isDriverOperational
        )
      ),

    greenCount,
    yellowCount,
    redCount,

    pendingProofCount,

    pendingReviewCount:
      pendingReviews.length,

    pendingEmergencyCount,

    potentialRecoverableItc:
      taxSummary.potentialRecoverableItc,

    scheduledDeductions:
      getTotalPendingDeductions(state),

    activeDriverCount:
      state.drivers.filter(
        isDriverOperational
      ).length,
  };
}

// ============================================================
// Driver-Specific Spend Breakdown
// ============================================================

export function selectDriverSpendBreakdown(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
): DriverSpendBreakdown[] {
  const history = selectRecentFleetHistory(
    state,
    reference
  );

  const liveTransactions =
    selectRecentLiveTransactions(
      state,
      reference
    );

  const startDate = getISTDate(
    addDays(
      reference,
      -DEMO_CONFIG.HISTORY_DAYS
    )
  );

  const endDate = getISTDate(reference);

  return state.drivers.map((driver) => {
    const vehicle = state.vehicles.find(
      (item) => item.id === driver.vehicleId
    );

    const driverHistory = history.filter(
      (record) => record.driverId === driver.id
    );

    const driverLiveTransactions =
      liveTransactions.filter(
        (transaction) =>
          transaction.driverId === driver.id
      );

    const detailedTransactions =
      state.transactions.filter(
        (transaction) => {
          const date = getISTDate(
            transaction.transactionTime
          );

          return (
            transaction.driverId === driver.id &&
            date >= startDate &&
            date <= endDate
          );
        }
      );

    function liveCategorySpend(
      category: ExpenseCategory
    ): Money {
      return sumMoney(
        driverLiveTransactions
          .filter(
            (transaction) =>
              transaction.category === category
          )
          .map(
            (transaction) => transaction.amount
          )
      );
    }

    const diesel =
      sumMoney(
        driverHistory.map(
          (record) => record.dieselSpend
        )
      ) + liveCategorySpend("diesel");

    const tyresSpares =
      sumMoney(
        driverHistory.map(
          (record) => record.tyresSparesSpend
        )
      ) + liveCategorySpend("tyres_spares");

    const repair =
      sumMoney(
        driverHistory.map(
          (record) => record.repairSpend
        )
      ) + liveCategorySpend("repair");

    const bhatta =
      sumMoney(
        driverHistory.map(
          (record) => record.bhattaSpend
        )
      ) + liveCategorySpend("bhatta");

    const totalSpend = sumMoney([
      diesel,
      tyresSpares,
      repair,
      bhatta,
    ]);

    const flaggedCount =
      detailedTransactions.filter(
        (transaction) =>
          needsOwnerReview(transaction) &&
          transaction.verification?.bucket === "RED"
      ).length;

    const potentialRecoverableItc = sumMoney(
      detailedTransactions.map(
        getTransactionITC
      )
    );

    return {
      driverId: driver.id,
      driverName: driver.name,

      vehicleId: driver.vehicleId,

      vehicleNumber:
        vehicle?.vehicleNumber ?? "Unassigned",

      diesel,
      tyresSpares,
      repair,
      bhatta,

      totalSpend,

      transactionCount:
        detailedTransactions.length,

      flaggedCount,

      potentialRecoverableItc,
    };
  });
}

// ============================================================
// Audit Search and Filters
// ============================================================

export interface AuditFilters {
  bucket?: VerificationBucket | "ALL";

  driverId?: string;

  search?: string;

  unresolvedOnly?: boolean;
}

export function selectAuditTransactions(
  state: FieldPayState,
  filters: AuditFilters = {}
): Transaction[] {
  const search = normalizeText(
    filters.search ?? ""
  );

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

  return state.transactions
    .filter((transaction) => {
      if (!transaction.verification) {
        return false;
      }

      if (
        filters.bucket &&
        filters.bucket !== "ALL" &&
        transaction.verification.bucket !==
          filters.bucket
      ) {
        return false;
      }

      if (
        filters.driverId &&
        filters.driverId !== "ALL" &&
        transaction.driverId !== filters.driverId
      ) {
        return false;
      }

      if (
        filters.unresolvedOnly &&
        !needsOwnerReview(transaction)
      ) {
        return false;
      }

      if (!search) {
        return true;
      }

      const driver = drivers.get(
        transaction.driverId
      );

      const vehicle = vehicles.get(
        transaction.vehicleId
      );

      const searchableText = normalizeText(
        [
          transaction.id,
          transaction.merchantName,
          transaction.merchantCity,

          driver?.name ?? "",

          vehicle?.vehicleNumber ?? "",
          vehicle?.model ?? "",

          CATEGORY_LABELS[
            transaction.category
          ],

          transaction.paymentRail,

          transaction.verification.summary,

          transaction.verification.extraction
            .gstin ?? "",

          transaction.verification.extraction
            .voiceTranscriptEnglish ?? "",

          transaction.verification.extraction
            .voiceTranscriptOriginal ?? "",

          String(transaction.amount / 100),
        ].join(" ")
      );

      return searchableText.includes(search);
    })
    .sort(
      (first, second) =>
        new Date(
          second.transactionTime
        ).getTime() -
        new Date(
          first.transactionTime
        ).getTime()
    );
}

// ============================================================
// Expense Category Distribution
// ============================================================

export function selectCategoryDistribution(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
) {
  const breakdown =
    selectDriverSpendBreakdown(
      state,
      reference
    );

  const diesel = sumMoney(
    breakdown.map((driver) => driver.diesel)
  );

  const tyresSpares = sumMoney(
    breakdown.map(
      (driver) => driver.tyresSpares
    )
  );

  const repair = sumMoney(
    breakdown.map((driver) => driver.repair)
  );

  const bhatta = sumMoney(
    breakdown.map((driver) => driver.bhatta)
  );

  const totalSpend = sumMoney([
    diesel,
    tyresSpares,
    repair,
    bhatta,
  ]);

  function percentage(amount: Money): number {
    if (totalSpend <= 0) {
      return 0;
    }

    return Number(
      ((amount / totalSpend) * 100).toFixed(1)
    );
  }

  return [
    {
      category: "diesel" as const,
      label: CATEGORY_LABELS.diesel,
      amount: diesel,
      percentage: percentage(diesel),
    },

    {
      category: "tyres_spares" as const,
      label: CATEGORY_LABELS.tyres_spares,
      amount: tyresSpares,
      percentage: percentage(tyresSpares),
    },

    {
      category: "repair" as const,
      label: CATEGORY_LABELS.repair,
      amount: repair,
      percentage: percentage(repair),
    },

    {
      category: "bhatta" as const,
      label: CATEGORY_LABELS.bhatta,
      amount: bhatta,
      percentage: percentage(bhatta),
    },
  ];
}

// ============================================================
// Subscription ROI
// ============================================================

export function selectSubscriptionROI(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
) {
  const monthlySpend = selectMonthlyFleetSpend(
    state,
    reference
  );

  const subscriptionCost =
    state.merchant.subscription.monthlyPrice ??
    SUBSCRIPTION.MONTHLY_PRICE;

  const breakEvenPercentage =
    monthlySpend > 0
      ? (subscriptionCost / monthlySpend) * 100
      : null;

  const scheduledRecovery = sumMoney(
    state.scheduledDeductions
      .filter(
        (deduction) =>
          deduction.status !== "CANCELLED"
      )
      .map(
        (deduction) => deduction.remainingAmount
      )
  );

  const realizedRecovery = sumMoney(
    state.scheduledDeductions
      .filter(
        (deduction) =>
          deduction.status !== "CANCELLED"
      )
      .map(
        (deduction) =>
          deduction.amount -
          deduction.remainingAmount
      )
  );

  return {
    monthlySpend,

    subscriptionCost,

    breakEvenPercentage,

    scheduledRecovery,

    realizedRecovery,

    subscriptionCovered:
      realizedRecovery >= subscriptionCost,
  };
}

// ============================================================
// Fleet Wallet Summary
// ============================================================

export function selectWalletSummary(
  state: FieldPayState
) {
  const operationalDrivers =
    state.drivers.filter(
      isDriverOperational
    );

  const availableBalance =
    getTotalWalletBalance(
      operationalDrivers
    );

  const totalWeeklyBudget = sumMoney(
    operationalDrivers.map(
      (driver) => driver.policy.weeklyBudget
    )
  );

  const verifiedDrivers =
    operationalDrivers.filter(
      (driver) =>
        driver.wallet.kycStatus ===
        "FULL_KYC_VERIFIED"
    ).length;

  const activeWallets =
    operationalDrivers.length;

  return {
    availableBalance,

    totalWeeklyBudget,

    verifiedDrivers,

    activeWallets,

    pendingDeductions:
      getTotalPendingDeductions(state),

    bankBalance:
      state.merchant.bankAccount.availableBalance,
  };
}