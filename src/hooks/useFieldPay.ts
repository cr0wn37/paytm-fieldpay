"use client";

import {
  useContext,
  useMemo,
} from "react";

import {
  FieldPayContext,
  type FieldPayContextValue,
} from "../context/FieldPayContext";

import {
  getDriverDailySpend,
  getDriverMonthlySpend,
  getDailyCategorySpend,
  getRemainingDailySpend,
} from "../lib/policyEngine";

import {
  getPendingDeductionAmount,
  getTotalPendingDeductions,
  previewMondayBatch,
  hasCompletedMondayBatch,
} from "../lib/fundingEngine";

import {
  getTotalWalletBalance,
} from "../lib/walletEngine";

import {
  analyzeFleetFuel,
} from "../lib/fuelAnalytics";

import {
  calculateTaxSummary,
} from "../lib/taxEngine";

import type {
  Transaction,
  VerificationBucket,
} from "../lib/types";

// ============================================================
// Main Context Hook
// ============================================================

export function useFieldPay(): FieldPayContextValue {
  const context = useContext(FieldPayContext);

  if (!context) {
    throw new Error(
      "useFieldPay must be used inside FieldPayProvider."
    );
  }

  return context;
}

// ============================================================
// Selected Driver
// ============================================================

export function useSelectedDriver() {
  const { state, ui } = useFieldPay();

  return useMemo(() => {
    const driver =
      state.drivers.find(
        (item) => item.id === ui.selectedDriverId
      ) ?? state.drivers[0];

    if (!driver) {
      throw new Error(
        "No driver is available."
      );
    }

    const vehicle = state.vehicles.find(
      (item) => item.id === driver.vehicleId
    );

    if (!vehicle) {
      throw new Error(
        "Selected driver's vehicle is missing."
      );
    }

    return {
      driver,
      vehicle,

      wallet: driver.wallet,
      policy: driver.policy,
    };
  }, [
    state.drivers,
    state.vehicles,
    ui.selectedDriverId,
  ]);
}

// ============================================================
// Selected Driver Wallet Statistics
// ============================================================

export function useDriverWallet() {
  const { state } = useFieldPay();

  const {
    driver,
    vehicle,
    wallet,
    policy,
  } = useSelectedDriver();

  return useMemo(() => {
    const dailySpend = getDriverDailySpend(
      driver.id,
      state.transactions
    );

    const monthlySpend = getDriverMonthlySpend(
      driver.id,
      state.transactions
    );

    const dailyBhattaSpend = getDailyCategorySpend(
      driver.id,
      "bhatta",
      state.transactions
    );

    const remainingDailySpend =
      getRemainingDailySpend(
        driver,
        state.transactions
      );

    const pendingDeduction =
      getPendingDeductionAmount(
        state,
        driver.id
      );

    return {
      driver,
      vehicle,
      wallet,
      policy,

      balance: wallet.balance,

      dailySpend,
      monthlySpend,

      dailyBhattaSpend,

      remainingDailySpend,

      remainingBhatta: Math.max(
        0,
        policy.dailyBhattaCap - dailyBhattaSpend
      ),

      remainingMonthlySpend: Math.max(
        0,
        wallet.proposedMonthlyDebitCap -
          monthlySpend
      ),

      pendingDeduction,
    };
  }, [
    state,
    driver,
    vehicle,
    wallet,
    policy,
  ]);
}

// ============================================================
// Selected Driver Transactions
// ============================================================

export function useDriverTransactions() {
  const { state } = useFieldPay();

  const { driver } = useSelectedDriver();

  return useMemo(
    () =>
      state.transactions
        .filter(
          (transaction) =>
            transaction.driverId === driver.id
        )
        .sort(
          (first, second) =>
            new Date(
              second.transactionTime
            ).getTime() -
            new Date(
              first.transactionTime
            ).getTime()
        ),

    [state.transactions, driver.id]
  );
}

// ============================================================
// Driver Proof Queue
// ============================================================

export function useProofQueue() {
  const transactions = useDriverTransactions();

  return useMemo(() => {
    const pending = transactions.filter(
      (transaction) =>
        transaction.status === "PROOF_PENDING"
    );

    const offline = transactions.filter(
      (transaction) =>
        transaction.status === "QUEUED_OFFLINE"
    );

    const verifying = transactions.filter(
      (transaction) =>
        transaction.status === "VERIFYING"
    );

    const failed = transactions.filter(
      (transaction) =>
        transaction.status ===
        "VERIFICATION_FAILED"
    );

    const overdue = transactions.filter(
      (transaction) =>
        transaction.status === "OVERDUE"
    );

    const requested = transactions.filter(
      (transaction) =>
        transaction.status === "PROOF_REQUESTED"
    );

    const all = transactions
      .filter(
        (transaction) =>
          transaction.status !== "VERIFIED"
      )
      .sort(
        (first, second) =>
          new Date(
            first.proofDeadline
          ).getTime() -
          new Date(
            second.proofDeadline
          ).getTime()
      );

    return {
      all,

      pending,
      offline,
      verifying,
      failed,
      overdue,
      requested,

      totalCount: all.length,

      actionRequiredCount:
        pending.length +
        failed.length +
        overdue.length +
        requested.length,
    };
  }, [transactions]);
}

// ============================================================
// Selected Audit Transaction
// ============================================================

export function useSelectedTransaction() {
  const { state, ui } = useFieldPay();

  return useMemo(() => {
    if (!ui.selectedTransactionId) {
      return null;
    }

    const transaction = state.transactions.find(
      (item) =>
        item.id === ui.selectedTransactionId
    );

    if (!transaction) {
      return null;
    }

    const driver = state.drivers.find(
      (item) => item.id === transaction.driverId
    );

    const vehicle = state.vehicles.find(
      (item) => item.id === transaction.vehicleId
    );

    return {
      transaction,

      driver: driver ?? null,
      vehicle: vehicle ?? null,

      verification: transaction.verification,
      evidence: transaction.evidence,
    };
  }, [
    state.transactions,
    state.drivers,
    state.vehicles,
    ui.selectedTransactionId,
  ]);
}

// ============================================================
// Pending Owner Reviews
// ============================================================

export function requiresOwnerReview(
  transaction: Transaction
): boolean {
  const bucket =
    transaction.verification?.bucket;

  const reviewBucket =
    bucket === "YELLOW" ||
    bucket === "RED";

  const unresolved =
    transaction.ownerResolution === "PENDING" ||
    transaction.ownerResolution ===
      "UNDER_REVIEW";

  return (
    transaction.status === "VERIFIED" &&
    reviewBucket &&
    unresolved
  );
}

export function useOwnerReviews() {
  const { state } = useFieldPay();

  return useMemo(() => {
    const all = state.transactions.filter(
      requiresOwnerReview
    );

    const yellow = all.filter(
      (transaction) =>
        transaction.verification?.bucket ===
        "YELLOW"
    );

    const red = all.filter(
      (transaction) =>
        transaction.verification?.bucket === "RED"
    );

    return {
      all,
      yellow,
      red,

      totalCount: all.length,
      yellowCount: yellow.length,
      redCount: red.length,
    };
  }, [state.transactions]);
}

// ============================================================
// Owner Audit Transactions
// ============================================================

export function useAuditTransactions() {
  const { state } = useFieldPay();

  return useMemo(() => {
    const all = state.transactions
      .filter(
        (transaction) =>
          transaction.verification !== null
      )
      .sort(
        (first, second) =>
          new Date(
            second.transactionTime
          ).getTime() -
          new Date(
            first.transactionTime
          ).getTime()
      );

    function byBucket(
      bucket: VerificationBucket
    ): Transaction[] {
      return all.filter(
        (transaction) =>
          transaction.verification?.bucket ===
          bucket
      );
    }

    const green = byBucket("GREEN");
    const yellow = byBucket("YELLOW");
    const red = byBucket("RED");

    return {
      all,
      green,
      yellow,
      red,

      totalCount: all.length,
      greenCount: green.length,
      yellowCount: yellow.length,
      redCount: red.length,
    };
  }, [state.transactions]);
}

// ============================================================
// Emergency Requests
// ============================================================

export function useEmergencyRequests() {
  const { state, ui } = useFieldPay();

  return useMemo(() => {
    const pending =
      state.emergencyRequests.filter(
        (request) =>
          request.status === "PENDING"
      );

    const approved =
      state.emergencyRequests.filter(
        (request) =>
          request.status === "APPROVED"
      );

    const driverRequests =
      state.emergencyRequests.filter(
        (request) =>
          request.driverId === ui.selectedDriverId
      );

    const activeDriverRequest =
      driverRequests.find(
        (request) =>
          request.status === "PENDING" ||
          request.status === "APPROVED"
      ) ?? null;

    return {
      all: state.emergencyRequests,

      pending,
      approved,

      driverRequests,
      activeDriverRequest,

      pendingCount: pending.length,
    };
  }, [
    state.emergencyRequests,
    ui.selectedDriverId,
  ]);
}

// ============================================================
// Funding Summary
// ============================================================

export function useFundingSummary() {
  const { state } = useFieldPay();

  return useMemo(() => {
    const preview = previewMondayBatch(state);

    return {
      preview,

      totalWalletBalance:
        getTotalWalletBalance(state.drivers),

      bankBalance:
        state.merchant.bankAccount.availableBalance,

      totalPendingDeductions:
        getTotalPendingDeductions(state),

      alreadyFunded:
        hasCompletedMondayBatch(state),

      lastBatch:
        state.fundingBatches[0] ?? null,

      canFund:
        state.operatingMode === "WALLET" &&
        !hasCompletedMondayBatch(state) &&
        preview.status !== "SKIPPED" &&
        preview.totalFundedAmount <=
          state.merchant.bankAccount.availableBalance,
    };
  }, [state]);
}

// ============================================================
// Fleet Fuel Analytics
// ============================================================

export function useFuelAnalytics() {
  const { state } = useFieldPay();

  return useMemo(() => {
    const vehicles = analyzeFleetFuel(state);

    const flagged = vehicles.filter(
      (vehicle) => vehicle.status === "FLAGGED"
    );

    const elevated = vehicles.filter(
      (vehicle) => vehicle.status === "ELEVATED"
    );

    const normal = vehicles.filter(
      (vehicle) => vehicle.status === "NORMAL"
    );

    return {
      vehicles,

      flagged,
      elevated,
      normal,

      flaggedCount: flagged.length,

      highestDrift:
        [...vehicles].sort(
          (first, second) =>
            (second.driftPercentage ?? -Infinity) -
            (first.driftPercentage ?? -Infinity)
        )[0] ?? null,
    };
  }, [state]);
}

// ============================================================
// GST Summary
// ============================================================

export function useTaxSummary() {
  const { state } = useFieldPay();

  return useMemo(
    () => calculateTaxSummary(state.transactions),
    [state.transactions]
  );
}