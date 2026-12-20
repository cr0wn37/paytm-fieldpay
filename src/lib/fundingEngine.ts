import type {
  FieldPayState,
  FundingBatch,
  FundingEntry,
  FundingRail,
  ScheduledDeduction,
  Driver,
  ISODateTime,
  Money,
  ResolutionRecord,
} from "./types";

import {
  generateId,
  getNextMonday,
  isValidMoney,
  nowISO,
  sumMoney,
} from "./utils";

import {
  creditWallet,
  getWalletAvailableCapacity,
} from "./walletEngine";

// ============================================================
// Funding Result Types
// ============================================================

export type FundingOperationResult =
  | {
      success: true;
      state: FieldPayState;
      batch: FundingBatch;
    }
  | {
      success: false;
      message: string;
    };

export type DeductionOperationResult =
  | {
      success: true;
      state: FieldPayState;
      deduction: ScheduledDeduction;
    }
  | {
      success: false;
      message: string;
    };

// ============================================================
// Pending Deductions
// ============================================================

export function getPendingDeductions(
  state: FieldPayState,
  driverId: string
): ScheduledDeduction[] {
  return state.scheduledDeductions.filter(
    (deduction) =>
      deduction.driverId === driverId &&
      (
        deduction.status === "SCHEDULED" ||
        deduction.status === "PARTIALLY_APPLIED"
      ) &&
      deduction.remainingAmount > 0
  );
}

export function getPendingDeductionAmount(
  state: FieldPayState,
  driverId: string
): Money {
  return sumMoney(
    getPendingDeductions(state, driverId).map(
      (deduction) => deduction.remainingAmount
    )
  );
}

export function getTotalPendingDeductions(
  state: FieldPayState
): Money {
  return sumMoney(
    state.drivers.map((driver) =>
      getPendingDeductionAmount(state, driver.id)
    )
  );
}

// ============================================================
// Schedule Next Monday Deduction
// ============================================================

export function scheduleDeduction(
  state: FieldPayState,
  transactionId: string,
  amount: Money,
  reason: string,
  reference: ISODateTime = nowISO()
): DeductionOperationResult {
  const transaction = state.transactions.find(
    (item) => item.id === transactionId
  );

  if (!transaction) {
    return {
      success: false,
      message: "Transaction not found.",
    };
  }

  if (
    transaction.verification?.bucket !== "RED"
  ) {
    return {
      success: false,
      message:
        "Only flagged transactions are eligible for deductions.",
    };
  }

  if (
    transaction.ownerResolution !== "PENDING" &&
    transaction.ownerResolution !== "UNDER_REVIEW"
  ) {
    return {
      success: false,
      message:
        "This transaction has already been resolved.",
    };
  }

  if (
    !isValidMoney(amount) ||
    amount <= 0 ||
    amount > transaction.amount
  ) {
    return {
      success: false,
      message:
        "Deduction must be greater than zero and cannot exceed the payment amount.",
    };
  }

  if (!reason.trim()) {
    return {
      success: false,
      message: "A deduction reason is required.",
    };
  }

  const existingDeduction =
    state.scheduledDeductions.some(
      (deduction) =>
        deduction.transactionId === transactionId &&
        deduction.status !== "CANCELLED"
    );

  if (existingDeduction) {
    return {
      success: false,
      message:
        "A deduction already exists for this transaction.",
    };
  }

  const deduction: ScheduledDeduction = {
    id: generateId("DED"),

    driverId: transaction.driverId,
    transactionId,

    amount,
    remainingAmount: amount,

    reason: reason.trim(),

    status: "SCHEDULED",

    scheduledAt: reference,
    appliedAt: null,
    fundingBatchId: null,
  };

  const resolution: ResolutionRecord = {
    id: generateId("RES"),

    transactionId,

    action: "DEDUCTION_SCHEDULED",

    note: reason.trim(),
    adjustmentAmount: amount,

    resolvedAt: reference,
  };

  return {
    success: true,

    deduction,

    state: {
      ...state,

      scheduledDeductions: [
        ...state.scheduledDeductions,
        deduction,
      ],

      transactions: state.transactions.map(
        (item) =>
          item.id === transactionId
            ? {
                ...item,

                ownerResolution:
                  "DEDUCTION_SCHEDULED" as const,

                resolutionHistory: [
                  ...item.resolutionHistory,
                  resolution,
                ],

                updatedAt: reference,
              }
            : item
      ),

      lastUpdatedAt: reference,
    },
  };
}

// ============================================================
// Funding Entry Preview
// ============================================================

function createFundingEntry(
  state: FieldPayState,
  driver: Driver
): FundingEntry {
  const wallet = driver.wallet;

  const weeklyBudget =
    driver.policy.weeklyBudget;

  const baseEntry: FundingEntry = {
    id: `ENTRY-${driver.id}`,

    driverId: driver.id,

    walletId: wallet.id,

    previousBalance: wallet.balance,

    scheduledAmount: 0,

    deductionAmount: 0,

    actualFundedAmount: 0,

    resultingBalance: wallet.balance,

    status: "SKIPPED",

    reason: null,
  };

  // Driver and wallet eligibility

  if (!driver.isActive || !wallet.isActive) {
    return {
      ...baseEntry,
      reason: "Driver or wallet is inactive.",
    };
  }

  if (wallet.kycStatus !== "FULL_KYC_VERIFIED") {
    return {
      ...baseEntry,
      reason: "Full KYC verification pending.",
    };
  }

  // Validate financial inputs

  if (
    !isValidMoney(weeklyBudget) ||
    weeklyBudget < 0
  ) {
    return {
      ...baseEntry,
      reason: "Invalid weekly budget.",
    };
  }

  if (
    !isValidMoney(wallet.balance) ||
    wallet.balance < 0
  ) {
    return {
      ...baseEntry,
      reason: "Invalid wallet balance.",
    };
  }

  // Smart Top-Up
  // Weekly budget represents the target balance.

  const requiredTopUp = Math.max(
    0,
    weeklyBudget - wallet.balance
  );

  // Preserve existing balances at or above target.

  if (requiredTopUp === 0) {
    return {
      ...baseEntry,

      status: "SUCCESS",

      reason:
        wallet.balance > weeklyBudget
          ? "Existing balance exceeds weekly target. No top-up required."
          : "Weekly target already met. No top-up required.",
    };
  }

  // Wallet balance capacity check

  const availableCapacity =
    getWalletAvailableCapacity(wallet);

  if (availableCapacity <= 0) {
    return {
      ...baseEntry,

      scheduledAmount: requiredTopUp,

      reason: "Wallet balance limit reached.",
    };
  }

  const eligibleAmount = Math.min(
    requiredTopUp,
    availableCapacity
  );

  // Apply pending owner-approved deductions

  const pendingDeductions =
    getPendingDeductionAmount(
      state,
      driver.id
    );

  const deductionAmount = Math.min(
    pendingDeductions,
    eligibleAmount
  );

  // Remaining deductions carry forward automatically.

  const actualFundedAmount = Math.max(
    0,
    eligibleAmount - deductionAmount
  );

  const resultingBalance =
    wallet.balance + actualFundedAmount;

  const capacityRestricted =
    eligibleAmount < requiredTopUp;

  let reason: string | null = null;

  if (capacityRestricted) {
    reason =
      "Top-up adjusted to stay within wallet balance limit.";
  } else if (
    deductionAmount > 0 &&
    actualFundedAmount === 0
  ) {
    reason =
      "Scheduled deductions fully offset this week's top-up.";
  } else if (deductionAmount > 0) {
    reason =
      "Top-up adjusted for scheduled deductions.";
  } else if (wallet.balance > 0) {
    reason =
      "Existing wallet balance adjusted against weekly target.";
  }

  return {
    ...baseEntry,

    scheduledAmount: requiredTopUp,

    deductionAmount,

    actualFundedAmount,

    resultingBalance,

    status: capacityRestricted
      ? "PARTIAL"
      : "SUCCESS",

    reason,
  };
}

// ============================================================
// Monday Batch Preview
// ============================================================

export function previewMondayBatch(
  state: FieldPayState,
  rail: FundingRail = "IMPS",
  reference: ISODateTime = nowISO()
): FundingBatch {
  const fundingWeek = getNextMonday(reference);

  const entries = state.drivers.map(
    (driver) => createFundingEntry(state, driver)
  );

  const totalScheduledAmount = sumMoney(
    entries.map((entry) => entry.scheduledAmount)
  );

  const totalDeductions = sumMoney(
    entries.map((entry) => entry.deductionAmount)
  );

  const totalFundedAmount = sumMoney(
    entries.map((entry) => entry.actualFundedAmount)
  );

  const hasEligibleEntries = entries.some(
    (entry) =>
      entry.status === "SUCCESS" ||
      entry.status === "PARTIAL"
  );

  const hasPartialEntries = entries.some(
    (entry) => entry.status !== "SUCCESS"
  );

  return {
    id: `BATCH-${fundingWeek}`,

    merchantId: state.merchant.id,

    fundingRail: rail,
    fundingWeek,

    entries,

    totalScheduledAmount,
    totalDeductions,
    totalFundedAmount,

    status: !hasEligibleEntries
      ? "SKIPPED"
      : hasPartialEntries
        ? "PARTIAL"
        : "SUCCESS",

    createdAt: reference,
  };
}

// ============================================================
// Duplicate Batch Protection
// ============================================================

export function hasCompletedMondayBatch(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
): boolean {
  const fundingWeek = getNextMonday(reference);

  return state.fundingBatches.some(
    (batch) =>
      batch.fundingWeek === fundingWeek &&
      (
        batch.status === "SUCCESS" ||
        batch.status === "PARTIAL"
      )
  );
}

export type MondayEdits = ReadonlyMap<string, Money>;

export function parseMondayAmount(
  raw: string
): Money | undefined {
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) {
    return undefined;
  }

  const [whole, fraction = ""] = raw.split(".");

  const paise =
    Number(whole) * 100 +
    Number(fraction.padEnd(2, "0"));

  return Number.isSafeInteger(paise)
    ? paise
    : undefined;
}

export function mondayReviewKey(
  batch: FundingBatch
): string {
  return JSON.stringify([
    batch.merchantId,
    batch.fundingWeek,
    batch.fundingRail,

    batch.entries.map((entry) => [
      entry.driverId,
      entry.walletId,
      entry.previousBalance,
      entry.scheduledAmount,
      entry.deductionAmount,
      entry.actualFundedAmount,
      entry.status,
    ]),
  ]);
}

export function reviewMondayTopUps(
  state: FieldPayState,
  base: FundingBatch,
  edits: MondayEdits
): {
  batch: FundingBatch;
  error: string | null;
} {
  if (edits.size === 0) {
    return {
      batch: base,
      error: null,
    };
  }

  const entries = [...base.entries];

  for (const [driverId, netAmount] of edits) {
    const index = entries.findIndex(
      (entry) => entry.driverId === driverId
    );

    const entry = entries[index];

    const driver = state.drivers.find(
      (item) => item.id === driverId
    );

    if (
      !entry ||
      !driver ||
      !driver.isActive ||
      !driver.wallet.isActive ||
      driver.wallet.id !== entry.walletId ||
      entry.status === "SKIPPED" ||
      driver.wallet.kycStatus !== "FULL_KYC_VERIFIED"
    ) {
      return {
        batch: base,
        error:
          "A wallet is no longer eligible. Review the batch again.",
      };
    }

    if (
      !Number.isSafeInteger(netAmount) ||
      netAmount < 0
    ) {
      return {
        batch: base,
        error: "Enter a valid top-up amount.",
      };
    }

    // Explicit ₹0 skips funding and preserves deductions.

    if (netAmount === 0) {
      entries[index] = {
        ...entry,

        scheduledAmount: 0,
        deductionAmount: 0,
        actualFundedAmount: 0,

        resultingBalance: entry.previousBalance,

        status: "SKIPPED",

        reason:
          "Skipped by owner. Pending deductions carry forward.",
      };

      continue;
    }

    if (netAmount === entry.actualFundedAmount) {
      continue;
    }

    // The edited amount is the final wallet credit.

    const grossAmount =
      netAmount + entry.deductionAmount;

    const capacity =
      getWalletAvailableCapacity(driver.wallet);

    if (
      !Number.isSafeInteger(grossAmount) ||
      grossAmount > capacity
    ) {
      return {
        batch: base,
        error:
          `${driver.name}'s top-up exceeds the wallet capacity after adjustments.`,
      };
    }

    entries[index] = {
      ...entry,

      scheduledAmount: grossAmount,

      actualFundedAmount: netAmount,

      resultingBalance:
        entry.previousBalance + netAmount,

      status: "SUCCESS",

      reason: "One-time owner-adjusted top-up.",
    };
  }

  const totalScheduledAmount = sumMoney(
    entries.map((entry) => entry.scheduledAmount)
  );

  const totalDeductions = sumMoney(
    entries.map((entry) => entry.deductionAmount)
  );

  const totalFundedAmount = sumMoney(
    entries.map((entry) => entry.actualFundedAmount)
  );

  if (
    !Number.isSafeInteger(totalScheduledAmount) ||
    !Number.isSafeInteger(totalDeductions) ||
    !Number.isSafeInteger(totalFundedAmount)
  ) {
    return {
      batch: base,
      error: "Invalid batch total.",
    };
  }

  return {
    error: null,

    batch: {
      ...base,

      entries,

      totalScheduledAmount,
      totalDeductions,
      totalFundedAmount,

      status: entries.every(
        (entry) => entry.status === "SKIPPED"
      )
        ? "SKIPPED"
        : entries.some(
              (entry) => entry.status !== "SUCCESS"
            )
          ? "PARTIAL"
          : "SUCCESS",
    },
  };
}

// ============================================================
// Execute Monday Batch Funding
// ============================================================

export function runMondayBatch(
  state: FieldPayState,
  rail: FundingRail = "IMPS",
  reference: ISODateTime = nowISO(),
  edits: MondayEdits = new Map(),
  reviewedKey?: string
): FundingOperationResult {
  if (state.operatingMode !== "WALLET") {
    return {
      success: false,
      message:
        "Wallet funding is unavailable in shadow mode.",
    };
  }

  if (hasCompletedMondayBatch(state, reference)) {
    return {
      success: false,
      message:
        "This Monday's funding batch has already been processed.",
    };
  }

 const base = previewMondayBatch(
  state,
  rail,
  reference
);

if (
  reviewedKey !== undefined &&
  reviewedKey !== mondayReviewKey(base)
) {
  return {
    success: false,
    message:
      "Wallet balances or funding details changed. Reopen the batch to review it.",
  };
}

const { batch, error } = reviewMondayTopUps(
  state,
  base,
  edits
);

if (error) {
  return {
    success: false,
    message: error,
  };
}

  if (batch.status === "SKIPPED") {
  return {
    success: false,
    message:
      "No eligible driver wallets are available for funding.",
  };
}

if (
  batch.totalFundedAmount === 0 &&
  batch.totalDeductions === 0
) {
  return {
    success: false,
    message:
      "No top-up is required for eligible wallets. Existing balances are unchanged.",
  };
}

  const bankBalance =
    state.merchant.bankAccount.availableBalance;

  if (batch.totalFundedAmount > bankBalance) {
    return {
      success: false,
      message:
        "Insufficient business bank account balance.",
    };
  }

  // ----------------------------------------------------------
  // Credit Driver Wallets
  // ----------------------------------------------------------

  const updatedDrivers = state.drivers.map(
    (driver): Driver => {
      const entry = batch.entries.find(
        (item) => item.driverId === driver.id
      );

      if (
        !entry ||
        entry.status === "SKIPPED" ||
        entry.actualFundedAmount <= 0
      ) {
        return driver;
      }

      return {
        ...driver,

        wallet: creditWallet(
          driver.wallet,
          entry.actualFundedAmount,
          reference
        ),
      };
    }
  );

  // ----------------------------------------------------------
  // Apply Scheduled Deductions
  // ----------------------------------------------------------

  const remainingByDriver = new Map<string, Money>();

  for (const entry of batch.entries) {
    remainingByDriver.set(
      entry.driverId,
      entry.deductionAmount
    );
  }

  const updatedDeductions =
    state.scheduledDeductions.map(
      (deduction): ScheduledDeduction => {
        if (
          deduction.status !== "SCHEDULED" &&
          deduction.status !== "PARTIALLY_APPLIED"
        ) {
          return deduction;
        }

        const available =
          remainingByDriver.get(
            deduction.driverId
          ) ?? 0;

        if (available <= 0) {
          return deduction;
        }

        const appliedAmount = Math.min(
          available,
          deduction.remainingAmount
        );

        const remainingAmount =
          deduction.remainingAmount - appliedAmount;

        remainingByDriver.set(
          deduction.driverId,
          available - appliedAmount
        );

        return {
          ...deduction,

          remainingAmount,

          status:
            remainingAmount === 0
              ? "APPLIED"
              : "PARTIALLY_APPLIED",

          appliedAt: reference,
          fundingBatchId: batch.id,
        };
      }
    );

  // ----------------------------------------------------------
  // Update Transaction Resolution History
  // ----------------------------------------------------------

  const updatedTransactions =
    state.transactions.map((transaction) => {
      const deduction = updatedDeductions.find(
        (item) =>
          item.transactionId === transaction.id &&
          item.fundingBatchId === batch.id &&
          item.status === "APPLIED"
      );

      if (!deduction) {
        return transaction;
      }

      const resolution: ResolutionRecord = {
        id: generateId("RES"),

        transactionId: transaction.id,

        action: "DEDUCTION_APPLIED",

        note: "Adjustment applied during Monday funding.",

        adjustmentAmount: deduction.amount,

        resolvedAt: reference,
      };

      return {
        ...transaction,

        ownerResolution:
          "DEDUCTION_APPLIED" as const,

        resolutionHistory: [
          ...transaction.resolutionHistory,
          resolution,
        ],

        updatedAt: reference,
      };
    });

  // ----------------------------------------------------------
  // Update Merchant Bank Account
  // ----------------------------------------------------------

  const updatedMerchant = {
    ...state.merchant,

    bankAccount: {
      ...state.merchant.bankAccount,

      availableBalance:
        bankBalance - batch.totalFundedAmount,
    },
  };

  return {
    success: true,

    batch,

    state: {
      ...state,

      merchant: updatedMerchant,

      drivers: updatedDrivers,

      transactions: updatedTransactions,

      scheduledDeductions: updatedDeductions,

      fundingBatches: [
        batch,
        ...state.fundingBatches,
      ],

      lastUpdatedAt: reference,
    },
  };
}