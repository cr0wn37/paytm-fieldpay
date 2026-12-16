import {
  describe,
  expect,
  it,
} from "vitest";

import type {
  PaymentRequest,
} from "../lib/types";

import {
  createInitialState,
} from "../lib/seedData";

import {
  debitWallet,
  creditWallet,
  processWalletPayment,
  requestEmergencyUnlock,
  resolveEmergencyUnlock,
  getTotalWalletBalance,
} from "../lib/walletEngine";

import {
  validatePayment,
} from "../lib/policyEngine";

import {
  previewMondayBatch,
  runMondayBatch,
  scheduleDeduction,
} from "../lib/fundingEngine";

import {
  toPaise,
  addHours,
} from "../lib/utils";

import {
  WALLET_LIMITS,
} from "../lib/constants";

// ============================================================
// Test Configuration
// ============================================================

const REFERENCE = "2026-12-16T08:45:00.000Z";

function createTestPayment(
  overrides: Partial<PaymentRequest> = {}
): PaymentRequest {
  return {
    id: "TEST-PAY-001",

    driverId: "DRV-003",
    vehicleId: "VEH-003",

    merchantName: "Bhiwandi Fuel Station",
    merchantCity: "Bhiwandi",

    amount: toPaise(1500),

    category: "diesel",
    paymentRail: "UPI_QR",

    simulatedTime: "DAYTIME",
    transactionTime: REFERENCE,

    emergencyRequestId: null,

    ...overrides,
  };
}

// ============================================================
// Seed Data Tests
// ============================================================

describe("FieldPay initial state", () => {
  it("creates five drivers and five vehicles", () => {
    const state = createInitialState(REFERENCE);

    expect(state.drivers).toHaveLength(5);
    expect(state.vehicles).toHaveLength(5);
  });

  it("creates 150 historical trip records", () => {
    const state = createInitialState(REFERENCE);

    expect(state.trips).toHaveLength(150);
    expect(state.fleetHistory).toHaveLength(150);
  });

  it("creates the correct verification distribution", () => {
    const state = createInitialState(REFERENCE);

    const buckets = state.transactions.map(
      (transaction) =>
        transaction.verification?.bucket
    );

    expect(
      buckets.filter((bucket) => bucket === "GREEN")
    ).toHaveLength(6);

    expect(
      buckets.filter((bucket) => bucket === "YELLOW")
    ).toHaveLength(3);

    expect(
      buckets.filter((bucket) => bucket === "RED")
    ).toHaveLength(3);
  });

  it("calculates the initial fleet wallet balance", () => {
    const state = createInitialState(REFERENCE);

    expect(
      getTotalWalletBalance(state.drivers)
    ).toBe(toPaise(24520));
  });
});

// ============================================================
// Wallet Balance Tests
// ============================================================

describe("Wallet balance operations", () => {
  it("debits a valid wallet payment", () => {
    const state = createInitialState(REFERENCE);

    const wallet = state.drivers[2].wallet;

    const updated = debitWallet(
      wallet,
      toPaise(1500)
    );

    expect(updated.balance).toBe(toPaise(3600));

    expect(wallet.balance).toBe(toPaise(5100));
  });

  it("rejects insufficient balance", () => {
    const state = createInitialState(REFERENCE);

    const wallet = state.drivers[2].wallet;

    expect(() =>
      debitWallet(wallet, toPaise(6000))
    ).toThrow("Insufficient wallet balance.");
  });

  it("rejects negative debit amounts", () => {
    const state = createInitialState(REFERENCE);

    expect(() =>
      debitWallet(
        state.drivers[2].wallet,
        toPaise(-100)
      )
    ).toThrow();
  });

  it("credits an eligible wallet", () => {
    const state = createInitialState(REFERENCE);

    const updated = creditWallet(
      state.drivers[2].wallet,
      toPaise(6500),
      REFERENCE
    );

    expect(updated.balance).toBe(toPaise(11600));
  });

  it("prevents exceeding the wallet balance cap", () => {
    const state = createInitialState(REFERENCE);

    expect(() =>
      creditWallet(
        state.drivers[2].wallet,
        WALLET_LIMITS.MAX_BALANCE,
        REFERENCE
      )
    ).toThrow();
  });
});

// ============================================================
// Payment Rail Tests
// ============================================================

describe("Two-rail checkout", () => {
  it("allows a ₹2,000 UPI payment", () => {
    const state = createInitialState(REFERENCE);

    const result = processWalletPayment(
      state,
      createTestPayment({
        amount: toPaise(2000),
      }),
      REFERENCE
    );

    expect(result.success).toBe(true);
  });

  it("rejects UPI above ₹2,000", () => {
    const state = createInitialState(REFERENCE);

    const validation = validatePayment(
      state.drivers[2],

      createTestPayment({
        amount: toPaise(2500),
      }),

      state.transactions
    );

    expect(validation.allowed).toBe(false);

    expect(validation.requiresRailSwitch).toBe(true);
  });

  it("allows a ₹3,500 RuPay diesel payment", () => {
    const state = createInitialState(REFERENCE);

    const result = processWalletPayment(
      state,

      createTestPayment({
        amount: toPaise(3500),
        paymentRail: "RUPAY_CARD",
      }),

      REFERENCE
    );

    expect(result.success).toBe(true);

    if (!result.success) {
      throw new Error(result.message);
    }

    expect(
      result.transaction.walletBalanceAfter
    ).toBe(toPaise(1600));

    expect(result.transaction.status).toBe(
      "PROOF_PENDING"
    );
  });

  it("prevents duplicate payment execution", () => {
    const state = createInitialState(REFERENCE);

    const payment = createTestPayment();

    const first = processWalletPayment(
      state,
      payment,
      REFERENCE
    );

    if (!first.success) {
      throw new Error(first.message);
    }

    const second = processWalletPayment(
      first.state,
      payment,
      REFERENCE
    );

    expect(second.success).toBe(false);
  });

  it("creates a 24-hour proof deadline", () => {
    const state = createInitialState(REFERENCE);

    const result = processWalletPayment(
      state,
      createTestPayment(),
      REFERENCE
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    expect(result.transaction.proofDeadline).toBe(
      addHours(REFERENCE, 24)
    );
  });
});

// ============================================================
// Policy Enforcement Tests
// ============================================================

describe("Spending guardrails", () => {
  it("blocks diesel above the per-fill limit", () => {
    const state = createInitialState(REFERENCE);

    const validation = validatePayment(
      state.drivers[2],

      createTestPayment({
        amount: toPaise(3800),
        paymentRail: "RUPAY_CARD",
      }),

      state.transactions
    );

    expect(
      validation.violations.some(
        (item) =>
          item.code === "DIESEL_CAP_EXCEEDED"
      )
    ).toBe(true);
  });

  it("blocks bhatta above ₹400", () => {
    const state = createInitialState(REFERENCE);

    const validation = validatePayment(
      state.drivers[2],

      createTestPayment({
        category: "bhatta",
        amount: toPaise(450),
      }),

      state.transactions
    );

    expect(
      validation.violations.some(
        (item) =>
          item.code === "BHATTA_CAP_EXCEEDED"
      )
    ).toBe(true);
  });

  it("blocks diesel at 11:45 PM IST", () => {
    const state = createInitialState(REFERENCE);

    const validation = validatePayment(
      state.drivers[2],

      createTestPayment({
        simulatedTime: "LATE_NIGHT",
        transactionTime:
          "2026-12-16T18:15:00.000Z",
      }),

      state.transactions
    );

    expect(
      validation.violations.some(
        (item) =>
          item.code === "NIGHT_CATEGORY_BLOCKED"
      )
    ).toBe(true);
  });

  it("allows roadside repairs at night", () => {
    const state = createInitialState(REFERENCE);

    const validation = validatePayment(
      state.drivers[2],

      createTestPayment({
        category: "repair",
        amount: toPaise(850),
        simulatedTime: "LATE_NIGHT",
        transactionTime:
          "2026-12-16T18:15:00.000Z",
      }),

      state.transactions
    );

    expect(validation.allowed).toBe(true);
  });

  it("enforces cumulative daily spending", () => {
    const state = createInitialState(REFERENCE);

    const first = processWalletPayment(
      state,

      createTestPayment({
        amount: toPaise(3000),
        paymentRail: "RUPAY_CARD",
      }),

      REFERENCE
    );

    if (!first.success) {
      throw new Error(first.message);
    }

    const second = processWalletPayment(
      first.state,

      createTestPayment({
        id: "TEST-PAY-002",
        amount: toPaise(1500),
      }),

      REFERENCE
    );

    expect(second.success).toBe(false);

    if (!second.success) {
      expect(
        second.violations.some(
          (item) =>
            item.code === "DAILY_CAP_EXCEEDED"
        )
      ).toBe(true);
    }
  });
});

// ============================================================
// Emergency Unlock Tests
// ============================================================

describe("Emergency unlocks", () => {
  it("supports a one-time ₹4,500 tyre emergency", () => {
    const state = createInitialState(REFERENCE);

    const payment = createTestPayment({
      category: "tyres_spares",
      amount: toPaise(4500),
      paymentRail: "RUPAY_CARD",
    });

    const request = requestEmergencyUnlock(
      state,
      payment,
      "Rear tyre burst on the highway.",
      REFERENCE
    );

    if (!request.success) {
      throw new Error(request.message);
    }

    expect(request.request.status).toBe("PENDING");

    const approval = resolveEmergencyUnlock(
      request.state,
      request.request.id,
      "APPROVED",
      REFERENCE
    );

    if (!approval.success) {
      throw new Error(approval.message);
    }

    const approvedPayment = {
      ...payment,
      emergencyRequestId: approval.request.id,
    };

    const result = processWalletPayment(
      approval.state,
      approvedPayment,
      REFERENCE
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    expect(
      result.state.drivers[2].wallet.balance
    ).toBe(toPaise(600));

    expect(
      result.state.emergencyRequests[0].status
    ).toBe("CONSUMED");

    const reuse = processWalletPayment(
      result.state,
      approvedPayment,
      REFERENCE
    );

    expect(reuse.success).toBe(false);
  });

  it("rejects an expired emergency approval", () => {
    const state = createInitialState(REFERENCE);

    const payment = createTestPayment({
      category: "tyres_spares",
      amount: toPaise(4500),
      paymentRail: "RUPAY_CARD",
    });

    const request = requestEmergencyUnlock(
      state,
      payment,
      "Emergency tyre replacement.",
      REFERENCE
    );

    if (!request.success) {
      throw new Error(request.message);
    }

    const approval = resolveEmergencyUnlock(
      request.state,
      request.request.id,
      "APPROVED",
      REFERENCE
    );

    if (!approval.success) {
      throw new Error(approval.message);
    }

    const result = processWalletPayment(
      approval.state,
      {
        ...payment,
        emergencyRequestId: approval.request.id,
      },
      addHours(REFERENCE, 1)
    );

    expect(result.success).toBe(false);
  });

  it("prevents emergency overrides for insufficient funds", () => {
    const state = createInitialState(REFERENCE);

    const result = requestEmergencyUnlock(
      state,

      createTestPayment({
        category: "repair",
        amount: toPaise(7000),
        paymentRail: "RUPAY_CARD",
      }),

      "Emergency engine repair.",
      REFERENCE
    );

    expect(result.success).toBe(false);
  });
});

// ============================================================
// Monday Funding Tests
// ============================================================

describe("Monday batch funding", () => {
  it("calculates smart top-ups for all five wallets", () => {
    const state = createInitialState(REFERENCE);

    const batch = previewMondayBatch(
      state,
      "IMPS",
      REFERENCE
    );

    expect(batch.entries).toHaveLength(5);

    expect(batch.totalScheduledAmount).toBe(
      toPaise(9980)
    );

    expect(batch.totalFundedAmount).toBe(
      toPaise(9980)
    );

    expect(batch.totalDeductions).toBe(0);

    expect(
      batch.entries.map(
        (entry) => entry.actualFundedAmount
      )
    ).toEqual([
      toPaise(1650),
      toPaise(1880),
      toPaise(1400),
      toPaise(2350),
      toPaise(2700),
    ]);
  });

  it("credits wallets up to their weekly targets", () => {
    const state = createInitialState(REFERENCE);

    const result = runMondayBatch(
      state,
      "IMPS",
      REFERENCE
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    expect(
      getTotalWalletBalance(result.state.drivers)
    ).toBe(toPaise(34500));

    for (const driver of result.state.drivers) {
      expect(driver.wallet.balance).toBe(
        driver.policy.weeklyBudget
      );
    }
  });

  it("debits only the required top-up from the merchant account", () => {
    const state = createInitialState(REFERENCE);

    const initialBankBalance =
      state.merchant.bankAccount.availableBalance;

    const result = runMondayBatch(
      state,
      "IMPS",
      REFERENCE
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    expect(
      result.state.merchant.bankAccount.availableBalance
    ).toBe(
      initialBankBalance - toPaise(9980)
    );

    expect(
      initialBankBalance -
        result.state.merchant.bankAccount.availableBalance
    ).toBe(result.batch.totalFundedAmount);
  });

  it("prevents duplicate Monday funding", () => {
    const state = createInitialState(REFERENCE);

    const first = runMondayBatch(
      state,
      "IMPS",
      REFERENCE
    );

    if (!first.success) {
      throw new Error(first.message);
    }

    const second = runMondayBatch(
      first.state,
      "IMPS",
      REFERENCE
    );

    expect(second.success).toBe(false);
  });

  it("applies the ₹600 mismatch deduction against the required top-up", () => {
    const state = createInitialState(REFERENCE);

    const deduction = scheduleDeduction(
      state,
      "TXN-1010",
      toPaise(600),
      "Receipt amount differs from payment by ₹600.",
      REFERENCE
    );

    if (!deduction.success) {
      throw new Error(deduction.message);
    }

    const funding = runMondayBatch(
      deduction.state,
      "IMPS",
      REFERENCE
    );

    if (!funding.success) {
      throw new Error(funding.message);
    }

    expect(
      funding.batch.totalDeductions
    ).toBe(toPaise(600));

    expect(
      funding.batch.totalFundedAmount
    ).toBe(toPaise(9380));

    expect(
      funding.batch.entries[2].actualFundedAmount
    ).toBe(toPaise(800));

    expect(
      funding.state.drivers[2].wallet.balance
    ).toBe(toPaise(5900));

    expect(
      funding.state.scheduledDeductions[0].status
    ).toBe("APPLIED");

    expect(
      funding.state.scheduledDeductions[0]
        .remainingAmount
    ).toBe(0);
  });

  it("rejects funding with insufficient bank balance", () => {
    const state = createInitialState(REFERENCE);

    state.merchant.bankAccount.availableBalance =
      toPaise(1000);

    const result = runMondayBatch(
      state,
      "IMPS",
      REFERENCE
    );

    expect(result.success).toBe(false);

    expect(
      state.merchant.bankAccount.availableBalance
    ).toBe(toPaise(1000));
  });

  it("preserves balances above the weekly target", () => {
    const state = createInitialState(REFERENCE);

    state.drivers[0].wallet.balance =
      toPaise(199000);

    const result = runMondayBatch(
      state,
      "IMPS",
      REFERENCE
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    expect(
      result.state.drivers[0].wallet.balance
    ).toBe(toPaise(199000));

    expect(
      result.batch.entries[0].actualFundedAmount
    ).toBe(0);
  });

  it("does not top up a wallet already at its weekly target", () => {
    const state = createInitialState(REFERENCE);

    state.drivers[0].wallet.balance =
      state.drivers[0].policy.weeklyBudget;

    const batch = previewMondayBatch(
      state,
      "IMPS",
      REFERENCE
    );

    expect(
      batch.entries[0].actualFundedAmount
    ).toBe(0);

    expect(
      batch.entries[0].resultingBalance
    ).toBe(toPaise(5500));

    expect(batch.totalFundedAmount).toBe(
      toPaise(8330)
    );
  });

  it("funds an empty wallet with its full weekly budget", () => {
    const state = createInitialState(REFERENCE);

    state.drivers[0].wallet.balance = 0;

    const batch = previewMondayBatch(
      state,
      "IMPS",
      REFERENCE
    );

    expect(
      batch.entries[0].actualFundedAmount
    ).toBe(toPaise(5500));

    expect(
      batch.entries[0].resultingBalance
    ).toBe(toPaise(5500));
  });

  it("respects the maximum wallet balance during funding", () => {
    const state = createInitialState(REFERENCE);

    state.drivers[0].wallet.balance =
      toPaise(199000);

    state.drivers[0].policy.weeklyBudget =
      WALLET_LIMITS.MAX_BALANCE;

    const result = runMondayBatch(
      state,
      "IMPS",
      REFERENCE
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    expect(
      result.state.drivers[0].wallet.balance
    ).toBe(WALLET_LIMITS.MAX_BALANCE);

    expect(
      result.batch.entries[0].actualFundedAmount
    ).toBe(toPaise(1000));
  });

  it("carries forward deductions exceeding the required top-up", () => {
    const state = createInitialState(REFERENCE);

    // Ramesh needs only ₹300 to reach ₹6,500.

    state.drivers[2].wallet.balance =
      toPaise(6200);

    const deduction = scheduleDeduction(
      state,
      "TXN-1010",
      toPaise(600),
      "Receipt mismatch adjustment.",
      REFERENCE
    );

    if (!deduction.success) {
      throw new Error(deduction.message);
    }

    const result = runMondayBatch(
      deduction.state,
      "IMPS",
      REFERENCE
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    expect(
      result.batch.entries[2].actualFundedAmount
    ).toBe(0);

    expect(
      result.batch.entries[2].deductionAmount
    ).toBe(toPaise(300));

    expect(
      result.state.drivers[2].wallet.balance
    ).toBe(toPaise(6200));

    expect(
      result.state.scheduledDeductions[0].status
    ).toBe("PARTIALLY_APPLIED");

    expect(
      result.state.scheduledDeductions[0]
        .remainingAmount
    ).toBe(toPaise(300));
  });

  it("prevents unnecessary funding when all weekly targets are met", () => {
    const state = createInitialState(REFERENCE);

    for (const driver of state.drivers) {
      driver.wallet.balance =
        driver.policy.weeklyBudget;
    }

    const batch = previewMondayBatch(
      state,
      "IMPS",
      REFERENCE
    );

    expect(batch.totalFundedAmount).toBe(0);

    const result = runMondayBatch(
      state,
      "IMPS",
      REFERENCE
    );

    expect(result.success).toBe(false);
  });
});