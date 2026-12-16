import type {
  FieldPayState,
  FleetHistoryRecord,
  TripRecord,
  Transaction,
  ExpenseCategory,
  ISODateTime,
  Money,
} from "./types";

import {
  SCHEMA_VERSION,
  DEMO_CONFIG,
} from "./constants";

import {
  nowISO,
  getISTDate,
  sumMoney,
} from "./utils";

import { createSeedFleet } from "./seedFleet";

import {
  createSeedHistory,
  calculateHistoricalFleetTotals,
} from "./seedHistory";

import { createSeedTransactions } from "./seedTransactions";

// ============================================================
// Historical Expense Categories
// ============================================================

type HistoryExpenseField =
  | "dieselSpend"
  | "tyresSparesSpend"
  | "repairSpend"
  | "bhattaSpend";

const CATEGORY_FIELD_MAP: Record<
  ExpenseCategory,
  HistoryExpenseField
> = {
  diesel: "dieselSpend",
  tyres_spares: "tyresSparesSpend",
  repair: "repairSpend",
  bhatta: "bhattaSpend",
};

// ============================================================
// Reconcile Detailed Transactions With Historical Expenses
// ============================================================

function reconcileHistoricalExpenses(
  history: FleetHistoryRecord[],
  transactions: Transaction[]
): FleetHistoryRecord[] {
  const records = history.map((record) => ({
    ...record,
    includedTransactionIds: [
      ...record.includedTransactionIds,
    ],
  }));

  const reservedAmounts = new Map<string, Money>();

  for (const transaction of transactions) {
    const transactionDate = getISTDate(
      transaction.transactionTime
    );

    const targetRecord = records.find(
      (record) =>
        record.vehicleId === transaction.vehicleId &&
        record.date === transactionDate
    );

    if (!targetRecord) {
      throw new Error(
        `Missing history for ${transaction.id}`
      );
    }

    const field =
      CATEGORY_FIELD_MAP[transaction.category];

    const reservationKey =
      `${targetRecord.id}-${field}`;

    const previouslyReserved =
      reservedAmounts.get(reservationKey) ?? 0;

    const requiredAmount =
      previouslyReserved + transaction.amount;

    reservedAmounts.set(
      reservationKey,
      requiredAmount
    );

    if (targetRecord[field] < requiredAmount) {
      let remaining =
        requiredAmount - targetRecord[field];

      const donorRecords = records
        .filter(
          (record) =>
            record.vehicleId ===
              transaction.vehicleId &&
            record.id !== targetRecord.id
        )
        .sort(
          (first, second) =>
            second[field] - first[field]
        );

      for (const donor of donorRecords) {
        if (remaining <= 0) {
          break;
        }

        const donorKey = `${donor.id}-${field}`;

        const reserved =
          reservedAmounts.get(donorKey) ?? 0;

        const available = Math.max(
          0,
          donor[field] - reserved
        );

        const transfer = Math.min(
          available,
          remaining
        );

        donor[field] -= transfer;
        targetRecord[field] += transfer;

        remaining -= transfer;
      }

      if (remaining > 0) {
        throw new Error(
          `Insufficient historical expense allocation for ${transaction.id}`
        );
      }
    }

    targetRecord.includedTransactionIds.push(
      transaction.id
    );
  }

  return records.map((record) => ({
    ...record,

    totalSpend: sumMoney([
      record.dieselSpend,
      record.tyresSparesSpend,
      record.repairSpend,
      record.bhattaSpend,
    ]),
  }));
}

// ============================================================
// Link Detailed Transactions With Trip History
// ============================================================

function linkTransactionsToTrips(
  trips: TripRecord[],
  transactions: Transaction[]
): TripRecord[] {
  return trips.map((trip) => {
    const linkedTransactions = transactions.filter(
      (transaction) =>
        transaction.vehicleId === trip.vehicleId &&
        getISTDate(transaction.transactionTime) ===
          trip.date
    );

    return {
      ...trip,

      linkedTransactionIds: linkedTransactions.map(
        (transaction) => transaction.id
      ),
    };
  });
}

// ============================================================
// Seed Data Validation
// ============================================================

function validateSeedData(
  state: FieldPayState
): void {
  const expectedHistoryCount =
    DEMO_CONFIG.FLEET_SIZE *
    DEMO_CONFIG.HISTORY_DAYS;

  if (
    state.drivers.length !==
    DEMO_CONFIG.FLEET_SIZE
  ) {
    throw new Error(
      "Invalid seeded driver count."
    );
  }

  if (
    state.vehicles.length !==
    DEMO_CONFIG.FLEET_SIZE
  ) {
    throw new Error(
      "Invalid seeded vehicle count."
    );
  }

  if (state.trips.length !== expectedHistoryCount) {
    throw new Error(
      "Incomplete trip history."
    );
  }

  if (
    state.fleetHistory.length !==
    expectedHistoryCount
  ) {
    throw new Error(
      "Incomplete fleet expense history."
    );
  }

  if (state.transactions.length !== 12) {
    throw new Error(
      "Expected 12 seeded audit transactions."
    );
  }

  const transactionIds = new Set(
    state.transactions.map(
      (transaction) => transaction.id
    )
  );

  if (
    transactionIds.size !==
    state.transactions.length
  ) {
    throw new Error(
      "Duplicate transaction IDs detected."
    );
  }

  // Validate driver and vehicle relationships.

  for (const driver of state.drivers) {
    const vehicleExists = state.vehicles.some(
      (vehicle) =>
        vehicle.id === driver.vehicleId
    );

    if (!vehicleExists) {
      throw new Error(
        `Vehicle missing for ${driver.name}`
      );
    }

    if (
      driver.wallet.balance < 0 ||
      driver.wallet.balance >
        driver.wallet.maximumBalance
    ) {
      throw new Error(
        `Invalid wallet balance for ${driver.name}`
      );
    }

    if (
      driver.wallet.driverId !== driver.id ||
      driver.policy.driverId !== driver.id
    ) {
      throw new Error(
        `Driver configuration mismatch for ${driver.name}`
      );
    }
  }

  // Validate the three verification buckets.

  const greenCount = state.transactions.filter(
    (transaction) =>
      transaction.verification?.bucket === "GREEN"
  ).length;

  const yellowCount = state.transactions.filter(
    (transaction) =>
      transaction.verification?.bucket === "YELLOW"
  ).length;

  const redCount = state.transactions.filter(
    (transaction) =>
      transaction.verification?.bucket === "RED"
  ).length;

  if (
    greenCount !== 6 ||
    yellowCount !== 3 ||
    redCount !== 3
  ) {
    throw new Error(
      `Unexpected verification distribution: ${greenCount} Green, ${yellowCount} Yellow, ${redCount} Red.`
    );
  }

  // Validate transaction-to-history relationships.

  const linkedIds = state.fleetHistory.flatMap(
    (record) => record.includedTransactionIds
  );

  for (const transaction of state.transactions) {
    const occurrences = linkedIds.filter(
      (id) => id === transaction.id
    ).length;

    if (occurrences !== 1) {
      throw new Error(
        `History reconciliation failed for ${transaction.id}`
      );
    }
  }

  // Validate historical expense calculations.

  for (const record of state.fleetHistory) {
    const calculatedTotal = sumMoney([
      record.dieselSpend,
      record.tyresSparesSpend,
      record.repairSpend,
      record.bhattaSpend,
    ]);

    if (calculatedTotal !== record.totalSpend) {
      throw new Error(
        `Expense mismatch in ${record.id}`
      );
    }

    if (
      record.dieselSpend < 0 ||
      record.tyresSparesSpend < 0 ||
      record.repairSpend < 0 ||
      record.bhattaSpend < 0
    ) {
      throw new Error(
        `Negative expense in ${record.id}`
      );
    }
  }

  // Validate fleet-wide diesel totals.

  const totals = calculateHistoricalFleetTotals(
    state.fleetHistory
  );

  const tripDieselTotal = sumMoney(
    state.trips.map((trip) => trip.dieselSpend)
  );

  if (tripDieselTotal !== totals.dieselSpend) {
    throw new Error(
      "Trip and fleet diesel totals do not match."
    );
  }
}

// ============================================================
// Main Demo State Factory
// ============================================================

export function createInitialState(
  reference: ISODateTime = nowISO()
): FieldPayState {
  const {
    merchant,
    drivers,
    vehicles,
  } = createSeedFleet(reference);

  const {
    trips,
    fleetHistory,
  } = createSeedHistory(
    drivers,
    vehicles,
    reference
  );

  const transactions = createSeedTransactions(
    drivers,
    vehicles,
    trips,
    reference
  );

  const reconciledHistory =
    reconcileHistoricalExpenses(
      fleetHistory,
      transactions
    );

  const linkedTrips = linkTransactionsToTrips(
    trips,
    transactions
  );

  const state: FieldPayState = {
    schemaVersion: SCHEMA_VERSION,

    merchant,

    drivers,
    vehicles,

    transactions,

    trips: linkedTrips,

    fleetHistory: reconciledHistory,

    fundingBatches: [],

    emergencyRequests: [],

    scheduledDeductions: [],

    policyHistory: [],

    operatingMode: "WALLET",

    initializedAt: reference,
    lastUpdatedAt: reference,
  };

  validateSeedData(state);

  return state;
}