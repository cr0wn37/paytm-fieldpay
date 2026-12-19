import type {
  FieldPayState,
  ISODateTime,
} from "./types";

import {
  selectDashboardMetrics,
  selectDriverSpendBreakdown,
  selectPendingReviews,
} from "./selectors";

import {
  previewMondayBatch,
  hasCompletedMondayBatch,
  getPendingDeductionAmount,
} from "./fundingEngine";

import {
  analyzeFleetFuel,
} from "./fuelAnalytics";

import {
  getDriverLifecycleStatus,
  isDriverOperational,
  getTotalPendingRecallAmount,
} from "./driverLifecycleEngine";

import {
  getDriverDailySpend,
} from "./policyEngine";

import {
  isEmergencyExpired,
} from "./walletEngine";

import {
  nowISO,
  sumMoney,
  toRupees,
  getISTDate,
  getWeekStart,
  addDays,
} from "./utils";

// ============================================================
// Live Fleet Snapshot
// All monetary amounts exposed by this snapshot are in rupees.
// Internal application calculations remain in paise.
// ============================================================

export function buildCopilotSnapshot(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
) {
  const metrics = selectDashboardMetrics(
    state,
    reference
  );

  const spending = selectDriverSpendBreakdown(
    state,
    reference
  );

  const fuelAnalytics = analyzeFleetFuel(
    state,
    reference
  );

  const pendingReviews =
    selectPendingReviews(state);

  const mondayBatch = previewMondayBatch(
    state,
    "IMPS",
    reference
  );

  const mondayCompleted =
    hasCompletedMondayBatch(
      state,
      reference
    );

  const activeDrivers =
    state.drivers.filter(
      isDriverOperational
    );

  const activeIds = new Set(
    activeDrivers.map(
      (driver) => driver.id
    )
  );

  const currentWeekStart =
    getWeekStart(reference);

  const today = getISTDate(reference);

  const historyStart = getISTDate(
    addDays(reference, -28)
  );

  // ==========================================================
  // Fleet Wallet Balances
  // ==========================================================

  const availableWalletPool = sumMoney(
    activeDrivers.map(
      (driver) => driver.wallet.balance
    )
  );

  const frozenWalletPool = sumMoney(
    state.drivers
      .filter(
        (driver) =>
          getDriverLifecycleStatus(driver) ===
          "FROZEN"
      )
      .map(
        (driver) => driver.wallet.balance
      )
  );

  const weeklyAllocation = sumMoney(
    activeDrivers.map(
      (driver) => driver.policy.weeklyBudget
    )
  );

  const pendingRecall =
    getTotalPendingRecallAmount(state);

  // ==========================================================
  // Weekly Spend
  // Avoid counting seeded transactions twice.
  // ==========================================================

  const historicalWeek =
    state.fleetHistory.filter(
      (record) =>
        record.date >= currentWeekStart &&
        record.date <= today
    );

  const liveWeek = state.transactions.filter(
    (transaction) => {
      const date = getISTDate(
        transaction.transactionTime
      );

      return (
        transaction.source === "LIVE_DEMO" &&
        date >= currentWeekStart &&
        date <= today
      );
    }
  );

  const weeklySpend =
    sumMoney(
      historicalWeek.map(
        (record) => record.totalSpend
      )
    ) +
    sumMoney(
      liveWeek.map(
        (transaction) => transaction.amount
      )
    );

  // ==========================================================
  // Driver Financial Intelligence
  // ==========================================================

  const drivers = state.drivers.map(
    (driver) => {
      const vehicle = state.vehicles.find(
        (item) =>
          item.id === driver.vehicleId
      );

      const driverSpend = spending.find(
        (item) =>
          item.driverId === driver.id
      );

      const fuel = fuelAnalytics.find(
        (item) =>
          item.driverId === driver.id
      );

      const fundingEntry =
        mondayBatch.entries.find(
          (item) =>
            item.driverId === driver.id
        );

      const reviews = pendingReviews.filter(
        (transaction) =>
          transaction.driverId === driver.id
      );

      const redFlags = reviews.filter(
        (transaction) =>
          transaction.verification?.bucket ===
          "RED"
      );

      const yellowFlags = reviews.filter(
        (transaction) =>
          transaction.verification?.bucket ===
          "YELLOW"
      );

      const pendingProofs =
        state.transactions.filter(
          (transaction) =>
            transaction.driverId === driver.id &&
            (
              transaction.status ===
                "PROOF_PENDING" ||
              transaction.status ===
                "QUEUED_OFFLINE" ||
              transaction.status ===
                "PROOF_REQUESTED" ||
              transaction.status ===
                "VERIFICATION_FAILED" ||
              transaction.status ===
                "OVERDUE"
            )
        );

      const dailySpend = getDriverDailySpend(
        driver.id,
        state.transactions
      );

      const driverWeeklySpend =
        sumMoney(
          historicalWeek
            .filter(
              (record) =>
                record.driverId === driver.id
            )
            .map(
              (record) => record.totalSpend
            )
        ) +
        sumMoney(
          liveWeek
            .filter(
              (transaction) =>
                transaction.driverId === driver.id
            )
            .map(
              (transaction) =>
                transaction.amount
            )
        );

      // --------------------------------------------------------
      // Previous 28 days of historical spending
      // --------------------------------------------------------

      const recentHistory =
        state.fleetHistory.filter(
          (record) =>
            record.driverId === driver.id &&
            record.date >= historyStart &&
            record.date < today
        );

      const historicalSpend = sumMoney(
        recentHistory.map(
          (record) => record.totalSpend
        )
      );

      const historicalDays = new Set(
        recentHistory.map(
          (record) => record.date
        )
      ).size;

      const averageWeeklySpend =
        historicalDays >= 14
          ? Math.round(
              (historicalSpend /
                historicalDays) *
                7
            )
          : null;

      // --------------------------------------------------------
      // Fuel Intelligence
      // --------------------------------------------------------

      const hasFuelData =
        fuel !== undefined &&
        fuel.totalDistanceKm > 0 &&
        fuel.totalDieselSpend > 0 &&
        fuel.status !== "INSUFFICIENT_DATA";

      const expectedCostPerKm =
        fuel?.peerAverageCostPerKm ??
        fuel?.baselineCostPerKm ??
        null;

      const estimatedExcessFuelSpend =
        hasFuelData &&
        fuel &&
        expectedCostPerKm !== null
          ? Math.max(
              0,
              Math.round(
                fuel.totalDieselSpend -
                  expectedCostPerKm *
                    fuel.totalDistanceKm
              )
            )
          : null;

      const pendingDeduction =
        getPendingDeductionAmount(
          state,
          driver.id
        );

      const operational =
        activeIds.has(driver.id);

      const pendingRecallAmount =
        driver.lifecycle?.recallHistory
          .filter(
            (recall) =>
              recall.status === "PENDING"
          )
          .reduce(
            (total, recall) =>
              total + recall.amount,
            0
          ) ?? 0;

      return {
        id: driver.id,

        name: driver.name,

        vehicleNumber:
          vehicle?.vehicleNumber ?? null,

        vehicleModel:
          vehicle?.model ?? null,

        fleetNumber:
          vehicle?.fleetNumber ?? null,

        route:
          vehicle?.route ?? null,

        status:
          getDriverLifecycleStatus(driver),

        operational,

        wallet: {
          balance: toRupees(
            driver.wallet.balance
          ),

          weeklyBudget: toRupees(
            driver.policy.weeklyBudget
          ),

          dailyLimit: toRupees(
            driver.policy.dailySpendCap
          ),

          dailySpent: toRupees(dailySpend),

          dailyRemaining: toRupees(
            Math.max(
              0,
              driver.policy.dailySpendCap -
                dailySpend
            )
          ),

          maxDieselFill: toRupees(
            driver.policy.maxSingleDieselFill
          ),

          bhattaLimit: toRupees(
            driver.policy.dailyBhattaCap
          ),
        },

        spending: {
          currentWeek:
            toRupees(driverWeeklySpend),

          last30Days:
            toRupees(
              driverSpend?.totalSpend ?? 0
            ),

          diesel:
            toRupees(
              driverSpend?.diesel ?? 0
            ),

          tyresAndSpares:
            toRupees(
              driverSpend?.tyresSpares ?? 0
            ),

          repairs:
            toRupees(
              driverSpend?.repair ?? 0
            ),

          bhatta:
            toRupees(
              driverSpend?.bhatta ?? 0
            ),

          historicalDays,

          averageWeeklySpend:
            averageWeeklySpend !== null
              ? toRupees(averageWeeklySpend)
              : null,
        },

        funding: {
          eligible:
            operational &&
            fundingEntry !== undefined &&
            fundingEntry.status !== "SKIPPED",

          requiredTopUp:
            operational && !mondayCompleted
              ? toRupees(
                  fundingEntry
                    ?.actualFundedAmount ?? 0
                )
              : 0,

          scheduledDeduction:
            toRupees(pendingDeduction),

          appliedDeduction:
            !mondayCompleted
              ? toRupees(
                  fundingEntry
                    ?.deductionAmount ?? 0
                )
              : 0,

          pendingRecall:
            toRupees(pendingRecallAmount),
        },

        fuel:
          hasFuelData && fuel
            ? {
                actualCostPerKm:
                  toRupees(
                    fuel.averageCostPerKm
                  ),

                expectedCostPerKm:
                  expectedCostPerKm !== null
                    ? toRupees(
                        expectedCostPerKm
                      )
                    : null,

                comparisonSource:
                  fuel.peerAverageCostPerKm !==
                  null
                    ? "PEER_VEHICLES"
                    : "VEHICLE_CLASS",

                distanceKm:
                  fuel.totalDistanceKm,

                driftPercentage:
                  fuel.driftPercentage,

                status: fuel.status,

                estimatedExcessSpend:
                  estimatedExcessFuelSpend !==
                  null
                    ? toRupees(
                        estimatedExcessFuelSpend
                      )
                    : null,
              }
            : null,

        audit: {
          redFlags: redFlags.length,

          yellowFlags: yellowFlags.length,

          pendingProofs:
            pendingProofs.length,

          overdueProofs:
            pendingProofs.filter(
              (transaction) =>
                transaction.status ===
                "OVERDUE"
            ).length,

          pendingReviewIds:
            reviews
              .slice(0, 10)
              .map(
                (transaction) =>
                  transaction.id
              ),
        },
      };
    }
  );

  // ==========================================================
  // Review Evidence
  // ==========================================================

  const reviewEvidence = pendingReviews
    .slice()
    .sort(
      (first, second) =>
        Date.parse(second.transactionTime) -
        Date.parse(first.transactionTime)
    )
    .slice(0, 20)
    .map((transaction) => ({
      transactionId: transaction.id,

      driverId: transaction.driverId,

      date: getISTDate(
        transaction.transactionTime
      ),

      merchant:
        transaction.merchantName.slice(0, 100),

      category: transaction.category,

      paidAmount: toRupees(
        transaction.amount
      ),

      bucket:
        transaction.verification?.bucket ??
        null,

      receiptAmount:
        transaction.verification
          ?.extractedAmountPaise != null
          ? toRupees(
              transaction.verification
                .extractedAmountPaise
            )
          : null,

      amountDifference:
        transaction.verification
          ?.amountDifference != null
          ? toRupees(
              transaction.verification
                .amountDifference
            )
          : null,

      duplicateReceipt:
        transaction.verification
          ?.duplicateDetected ?? false,

      reasons:
        transaction.verification?.reasons
          .slice(0, 3)
          .map((reason) =>
            reason.slice(0, 200)
          ) ?? [],

      ownerResolution:
        transaction.ownerResolution,
    }));

  // ==========================================================
  // Emergency Requests
  // ==========================================================

  const emergencyRequests =
    state.emergencyRequests
      .filter(
        (request) =>
          request.status === "PENDING" &&
          !isEmergencyExpired(
            request,
            reference
          )
      )
      .map((request) => ({
        requestId: request.id,

        driverId: request.driverId,

        amount: toRupees(
          request.paymentRequest.amount
        ),

        category:
          request.paymentRequest.category,

        requestedAt: request.requestedAt,
      }));

  // ==========================================================
  // Historical Fuel Impact
  // This is an estimate, not confirmed fraud.
  // ==========================================================

  const estimatedFuelExcessPaise =
    fuelAnalytics
      .filter(
        (vehicle) =>
          vehicle.status === "FLAGGED" &&
          vehicle.totalDistanceKm > 0
      )
      .reduce((total, vehicle) => {
        const baseline =
          vehicle.peerAverageCostPerKm ??
          vehicle.baselineCostPerKm;

        const excess = Math.max(
          0,
          Math.round(
            vehicle.totalDieselSpend -
              baseline *
                vehicle.totalDistanceKm
          )
        );

        return total + excess;
      }, 0);

  // ==========================================================
  // Final Grounded Snapshot
  // ==========================================================

  return {
    capturedAt: reference,

    currency: "INR" as const,

    monetaryUnit: "RUPEES" as const,

    operatingMode: state.operatingMode,

    merchant: {
      id: state.merchant.id,

      businessName:
        state.merchant.businessName,

      ownerName:
        state.merchant.ownerName,

      city: state.merchant.city,
    },

    fleet: {
      totalDrivers: state.drivers.length,

      activeDrivers: activeDrivers.length,

      verificationPending: drivers.filter(
        (driver) =>
          driver.status ===
          "VERIFICATION_PENDING"
      ).length,

      frozenDrivers: drivers.filter(
        (driver) =>
          driver.status === "FROZEN"
      ).length,

      recallPendingDrivers: drivers.filter(
        (driver) =>
          driver.status === "RECALL_PENDING"
      ).length,

      offboardedDrivers: drivers.filter(
        (driver) =>
          driver.status === "OFFBOARDED"
      ).length,
    },

    financials: {
      monthlyFleetSpend: toRupees(
        metrics.monthlyFleetSpend
      ),

      currentWeekSpend:
        toRupees(weeklySpend),

      availableWalletPool:
        toRupees(availableWalletPool),

      frozenWalletPool:
        toRupees(frozenWalletPool),

      pendingRecall:
        toRupees(pendingRecall),

      businessBankBalance:
        toRupees(
          state.merchant.bankAccount
            .availableBalance
        ),

      weeklyAllocation:
        toRupees(weeklyAllocation),

      potentialRecoverableITC:
        toRupees(
          metrics.potentialRecoverableItc
        ),

      estimatedFlaggedFuelExcess:
        toRupees(
          estimatedFuelExcessPaise
        ),
    },

    mondayFunding: {
      fundingWeek:
        mondayBatch.fundingWeek,

      alreadyCompleted:
        mondayCompleted,

      requiredBankDebit:
        mondayCompleted
          ? 0
          : toRupees(
              mondayBatch.totalFundedAmount
            ),

      approvedDeductions:
        mondayCompleted
          ? 0
          : toRupees(
              mondayBatch.totalDeductions
            ),

      walletsToFund:
        mondayCompleted
          ? 0
          : mondayBatch.entries.filter(
              (entry) =>
                entry.actualFundedAmount > 0
            ).length,

      sufficientBankBalance:
        mondayBatch.totalFundedAmount <=
        state.merchant.bankAccount
          .availableBalance,
    },

    reviewSummary: {
      redFlags: metrics.redCount,

      yellowFlags: metrics.yellowCount,

      pendingProofs:
        metrics.pendingProofCount,

      pendingEmergencyRequests:
        emergencyRequests.length,
    },

    drivers,

    reviewEvidence,

    emergencyRequests,
  };
}

// ============================================================
// Shared Snapshot Type
// ============================================================

export type CopilotSnapshot = ReturnType<
  typeof buildCopilotSnapshot
>;