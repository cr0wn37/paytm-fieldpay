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

import * as Lifecycle from "../lib/driverLifecycleEngine";

import type {
  AddDriverInput as LifecycleDriverInput,
} from "../lib/types";

import {
  selectWalletSummary as lifecycleWalletSummary,
} from "../lib/selectors";

import {
  buildCopilotSnapshot,
} from "../lib/copilotSnapshot";

import {
  buildCopilotIntelligence,
  calculateFinancialImpact,
  getFleetAttention,
  recommendMondayFunding,
  simulateBudgetChange,
  simulateDriverOffboarding,
} from "../lib/copilotEngine";

import {
  COPILOT_CONFIG,
  createCopilotContext,
  getCopilotHistory,
  updateCopilotContext,
  validateCopilotQuestion,
  type CopilotMessage,
} from "../lib/copilotSession";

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

  it("supports one-time custom Monday top-ups", () => {
  const state = createInitialState(REFERENCE);

  const bankBalance =
    state.merchant.bankAccount.availableBalance;

  const edits = new Map([
    ["DRV-001", 0],
    ["DRV-002", toPaise(1000)],
    ["DRV-003", toPaise(2000)],
  ]);

  const result = runMondayBatch(
    state,
    "IMPS",
    REFERENCE,
    edits
  );

  if (!result.success) {
    throw new Error(result.message);
  }

  expect(
    result.batch.totalFundedAmount
  ).toBe(toPaise(8050));

  expect(
    result.state.merchant.bankAccount.availableBalance
  ).toBe(bankBalance - toPaise(8050));

  expect(
    result.state.drivers[0].wallet.balance
  ).toBe(toPaise(3850));

  expect(
    result.state.drivers[2].wallet.balance
  ).toBe(toPaise(7100));

  expect(
    result.state.drivers[2].policy.weeklyBudget
  ).toBe(toPaise(6500));

  const duplicate = runMondayBatch(
    result.state,
    "IMPS",
    REFERENCE,
    edits
  );

  expect(duplicate.success).toBe(false);
});

it("rejects invalid custom funding amounts", () => {
  const state = createInitialState(REFERENCE);

  for (const amount of [
    -1,
    0.5,
    NaN,
    Infinity,
    toPaise(200000),
  ]) {
    const result = runMondayBatch(
      state,
      "IMPS",
      REFERENCE,
      new Map([["DRV-003", amount]])
    );

    expect(result.success).toBe(false);
  }

  state.merchant.bankAccount.availableBalance =
    toPaise(9980);

  const insufficient = runMondayBatch(
    state,
    "IMPS",
    REFERENCE,
    new Map([
      ["DRV-003", toPaise(1401)],
    ])
  );

  expect(insufficient.success).toBe(false);

  const staleReview = runMondayBatch(
    state,
    "IMPS",
    REFERENCE,
    new Map(),
    "outdated-review"
  );

  expect(staleReview.success).toBe(false);
});

it("preserves deductions during custom funding", () => {
  const state = createInitialState(REFERENCE);

  const deduction = scheduleDeduction(
    state,
    "TXN-1010",
    toPaise(600),
    "Receipt mismatch.",
    REFERENCE
  );

  if (!deduction.success) {
    throw new Error(deduction.message);
  }

  // Skip Ramesh this week.

  const skipped = runMondayBatch(
    deduction.state,
    "IMPS",
    REFERENCE,
    new Map([["DRV-003", 0]])
  );

  if (!skipped.success) {
    throw new Error(skipped.message);
  }

  expect(
    skipped.state.scheduledDeductions[0]
      .remainingAmount
  ).toBe(toPaise(600));

  expect(
    skipped.batch.totalDeductions
  ).toBe(0);

  // Custom net credit with deduction.

  const funded = runMondayBatch(
    deduction.state,
    "IMPS",
    REFERENCE,
    new Map([
      ["DRV-003", toPaise(700)],
    ])
  );

  if (!funded.success) {
    throw new Error(funded.message);
  }

  expect(
    funded.batch.totalDeductions
  ).toBe(toPaise(600));

  expect(
    funded.state.drivers[2].wallet.balance
  ).toBe(toPaise(5800));

  expect(
    funded.batch.totalFundedAmount
  ).toBe(toPaise(9280));
});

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

// ============================================================
// Driver Lifecycle Tests
// ============================================================

describe("Driver onboarding and offboarding", () => {
  const sampleDriver: LifecycleDriverInput = {
    name: "Akash More",

    phoneNumber: "9000000006",

    vehicleNumber: "MH-04-FP-6006",

    vehicleClass: "BOLERO_PICKUP",

    weeklyBudget: toPaise(6500),

    dailySpendCap: toPaise(4000),

    preferredLanguage: "mr",
  };

  const fingerprint = "a".repeat(64);

  function createPendingDriver() {
    const state = createInitialState(REFERENCE);

    const result = Lifecycle.registerDriver(
      state,
      sampleDriver,
      fingerprint,
      REFERENCE
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    return result;
  }

  function createVerifiedDriver() {
    const pending = createPendingDriver();

    const verified =
      Lifecycle.verifyDriverOnboarding(
        pending.state,
        {
          driverId: pending.driver.id,

          dpdpConsent: true,

          corporateRecallConsent: true,
        },
        REFERENCE
      );

    if (!verified.success) {
      throw new Error(verified.message);
    }

    return verified;
  }

  function freezeRamesh() {
    const state = createInitialState(REFERENCE);

    const result =
      Lifecycle.freezeDriverWallet(
        state,
        "DRV-003",
        REFERENCE
      );

    if (!result.success) {
      throw new Error(result.message);
    }

    return result;
  }

  function initiateRameshRecall() {
    const frozen = freezeRamesh();

    const result =
      Lifecycle.initiateDriverOffboarding(
        frozen.state,
        {
          driverId: "DRV-003",

          reason: "Driver left employment",

          acknowledgePendingFlags: true,
        },
        REFERENCE
      );

    if (!result.success) {
      throw new Error(result.message);
    }

    return result;
  }

  // ----------------------------------------------------------
  // 1. Registration
  // ----------------------------------------------------------

  it("registers a new driver with an inactive wallet", () => {
    const result = createPendingDriver();

    expect(result.state.drivers).toHaveLength(6);

    expect(result.state.vehicles).toHaveLength(6);

    expect(result.driver.wallet.balance).toBe(0);

    expect(result.driver.isActive).toBe(false);

    expect(result.driver.wallet.isActive).toBe(
      false
    );

    expect(result.driver.wallet.kycStatus).toBe(
      "KYC_PENDING"
    );

    expect(result.driver.lifecycle?.status).toBe(
      "VERIFICATION_PENDING"
    );
  });

  // ----------------------------------------------------------
  // 2. Duplicate Vehicle
  // ----------------------------------------------------------

  it("rejects duplicate vehicle registrations", () => {
    const state = createInitialState(REFERENCE);

    const result = Lifecycle.registerDriver(
      state,
      {
        ...sampleDriver,

        vehicleNumber: "mh04dk4821",
      },
      fingerprint,
      REFERENCE
    );

    expect(result.success).toBe(false);
  });

  // ----------------------------------------------------------
  // 3. Duplicate Mobile Number
  // ----------------------------------------------------------

  it("rejects an existing driver phone fingerprint", () => {
    const pending = createPendingDriver();

    const result = Lifecycle.registerDriver(
      pending.state,
      {
        ...sampleDriver,

        name: "Another Driver",

        vehicleNumber: "MH-04-FP-6007",
      },
      fingerprint,
      REFERENCE
    );

    expect(result.success).toBe(false);
  });

  // ----------------------------------------------------------
  // 4. Invalid Budget
  // ----------------------------------------------------------

  it("rejects a daily cap above the weekly budget", () => {
    const state = createInitialState(REFERENCE);

    const result = Lifecycle.registerDriver(
      state,
      {
        ...sampleDriver,

        dailySpendCap: toPaise(8000),
      },
      fingerprint,
      REFERENCE
    );

    expect(result.success).toBe(false);
  });

  // ----------------------------------------------------------
  // 5. Verification & Consent
  // ----------------------------------------------------------

  it("activates a driver after simulated verification and consent", () => {
    const result = createVerifiedDriver();

    expect(result.driver.isActive).toBe(true);

    expect(result.driver.wallet.isActive).toBe(
      true
    );

    expect(result.driver.wallet.kycStatus).toBe(
      "FULL_KYC_VERIFIED"
    );

    expect(
      result.driver.lifecycle?.consent.dpdpConsent
    ).toBe(true);

    expect(
      result.driver.lifecycle?.consent
        .corporateRecallConsent
    ).toBe(true);

    expect(
      Lifecycle.isDriverOperational(
        result.driver
      )
    ).toBe(true);
  });

  // ----------------------------------------------------------
  // 6. Missing Consent
  // ----------------------------------------------------------

  it("prevents activation without driver privacy consent", () => {
    const pending = createPendingDriver();

    const result =
      Lifecycle.verifyDriverOnboarding(
        pending.state,
        {
          driverId: pending.driver.id,

          dpdpConsent: false,

          corporateRecallConsent: true,
        },
        REFERENCE
      );

    expect(result.success).toBe(false);
  });

  // ----------------------------------------------------------
  // 7. Pending Driver Funding
  // ----------------------------------------------------------

  it("blocks funding before verification", () => {
    const pending = createPendingDriver();

    const result =
      Lifecycle.fundNewDriverWallet(
        pending.state,
        pending.driver.id,
        toPaise(5000),
        REFERENCE
      );

    expect(result.success).toBe(false);
  });

  // ----------------------------------------------------------
  // 8. Custom Initial Funding
  // ----------------------------------------------------------

  it("funds a custom amount without changing the weekly budget", () => {
    const verified = createVerifiedDriver();

    const initialBankBalance =
      verified.state.merchant.bankAccount
        .availableBalance;

    const result =
      Lifecycle.fundNewDriverWallet(
        verified.state,
        verified.driver.id,
        toPaise(5000),
        REFERENCE
      );

    if (!result.success) {
      throw new Error(result.message);
    }

    expect(result.driver.wallet.balance).toBe(
      toPaise(5000)
    );

    expect(result.driver.policy.weeklyBudget).toBe(
      toPaise(6500)
    );

    expect(
      result.state.merchant.bankAccount
        .availableBalance
    ).toBe(
      initialBankBalance - toPaise(5000)
    );

    const batch = previewMondayBatch(
      result.state,
      "IMPS",
      REFERENCE
    );

    const entry = batch.entries.find(
      (item) =>
        item.driverId === verified.driver.id
    );

    expect(entry?.actualFundedAmount).toBe(
      toPaise(1500)
    );
  });

  // ----------------------------------------------------------
  // 9. Duplicate Initial Funding
  // ----------------------------------------------------------

  it("prevents duplicate initial wallet funding", () => {
    const verified = createVerifiedDriver();

    const first =
      Lifecycle.fundNewDriverWallet(
        verified.state,
        verified.driver.id,
        toPaise(7200),
        REFERENCE
      );

    if (!first.success) {
      throw new Error(first.message);
    }

    const second =
      Lifecycle.fundNewDriverWallet(
        first.state,
        verified.driver.id,
        toPaise(7200),
        REFERENCE
      );

    expect(second.success).toBe(false);

    expect(first.driver.wallet.balance).toBe(
      toPaise(7200)
    );
  });

  // ----------------------------------------------------------
  // 10. Frozen Wallet
  // ----------------------------------------------------------

  it("freezes a driver and rejects both payment rails", () => {
    const frozen = freezeRamesh();

    expect(frozen.driver.isActive).toBe(false);

    expect(frozen.driver.wallet.isActive).toBe(
      false
    );

    expect(frozen.driver.lifecycle?.status).toBe(
      "FROZEN"
    );

    expect(frozen.driver.wallet.balance).toBe(
      toPaise(5100)
    );

    for (const rail of [
      "UPI_QR",
      "RUPAY_CARD",
    ] as const) {
      const result = processWalletPayment(
        frozen.state,
        {
          id: `PAY-FROZEN-${rail}`,

          driverId: frozen.driver.id,

          vehicleId: frozen.driver.vehicleId,

          merchantName: "Demo Repair Shop",

          merchantCity: "Thane",

          amount: toPaise(500),

          category: "repair",

          paymentRail: rail,

          simulatedTime: "DAYTIME",

          transactionTime: REFERENCE,

          emergencyRequestId: null,
        },
        REFERENCE
      );

      expect(result.success).toBe(false);

      if (!result.success) {
        expect(
          result.violations.some(
            (violation) =>
              violation.code ===
                "WALLET_INACTIVE" &&
              !violation.canRequestEmergencyUnlock
          )
        ).toBe(true);
      }
    }
  });

  // ----------------------------------------------------------
  // 11. Monday Funding Eligibility
  // ----------------------------------------------------------

  it("excludes frozen wallets from Monday funding", () => {
    const frozen = freezeRamesh();

    const batch = previewMondayBatch(
      frozen.state,
      "IMPS",
      REFERENCE
    );

    const entry = batch.entries.find(
      (item) =>
        item.driverId === "DRV-003"
    );

    expect(entry?.actualFundedAmount).toBe(0);

    expect(entry?.status).toBe("SKIPPED");

    expect(batch.totalFundedAmount).toBe(
      toPaise(8580)
    );
  });

  // ----------------------------------------------------------
  // 12. Outstanding Flag Protection
  // ----------------------------------------------------------

  it("requires acknowledgement of unresolved expenses", () => {
    const frozen = freezeRamesh();

    const result =
      Lifecycle.initiateDriverOffboarding(
        frozen.state,
        {
          driverId: "DRV-003",

          reason: "Contract completed",

          acknowledgePendingFlags: false,
        },
        REFERENCE
      );

    expect(result.success).toBe(false);
  });

  // ----------------------------------------------------------
  // 13. Recall Consent Protection
  // ----------------------------------------------------------

  it("rejects corporate recall without recorded consent", () => {
    const frozen = freezeRamesh();

    const driver = frozen.state.drivers.find(
      (item) => item.id === "DRV-003"
    );

    if (!driver?.lifecycle) {
      throw new Error(
        "Missing lifecycle record."
      );
    }

    driver.lifecycle.consent
      .corporateRecallConsent = false;

    const result =
      Lifecycle.initiateDriverOffboarding(
        frozen.state,
        {
          driverId: "DRV-003",

          reason: "Contract completed",

          acknowledgePendingFlags: true,
        },
        REFERENCE
      );

    expect(result.success).toBe(false);
  });

  // ----------------------------------------------------------
  // 14. Pending Recall
  // ----------------------------------------------------------

  it("moves unused funds into pending recall without crediting the bank early", () => {
    const result = initiateRameshRecall();

    expect(result.driver.wallet.balance).toBe(0);

    expect(
      result.driver.lifecycle?.status
    ).toBe("RECALL_PENDING");

    expect(
      Lifecycle.getTotalPendingRecallAmount(
        result.state
      )
    ).toBe(toPaise(5100));

    expect(
      result.state.merchant.bankAccount
        .availableBalance
    ).toBe(toPaise(485750));
  });

  // ----------------------------------------------------------
  // 15. Recall Settlement & Audit Preservation
  // ----------------------------------------------------------

  it("settles recall and preserves historical transactions", () => {
    const pending = initiateRameshRecall();

    const historicalTransactions =
      pending.state.transactions.map(
        (transaction) => transaction.id
      );

    const result =
      Lifecycle.settleDriverRecall(
        pending.state,
        "DRV-003",
        REFERENCE
      );

    if (!result.success) {
      throw new Error(result.message);
    }

    expect(
      result.state.merchant.bankAccount
        .availableBalance
    ).toBe(toPaise(490850));

    expect(
      result.driver.lifecycle?.status
    ).toBe("OFFBOARDED");

    expect(
      Lifecycle.getTotalPendingRecallAmount(
        result.state
      )
    ).toBe(0);

    expect(
      result.state.transactions.map(
        (transaction) => transaction.id
      )
    ).toEqual(historicalTransactions);

    const summary =
      lifecycleWalletSummary(result.state);

    expect(summary.activeWallets).toBe(4);

    expect(summary.availableBalance).toBe(
      toPaise(19420)
    );
  });

  // ----------------------------------------------------------
  // 16. Duplicate Settlement Protection
  // ----------------------------------------------------------

  it("prevents double crediting the merchant during recall settlement", () => {
    const pending = initiateRameshRecall();

    const first =
      Lifecycle.settleDriverRecall(
        pending.state,
        "DRV-003",
        REFERENCE
      );

    if (!first.success) {
      throw new Error(first.message);
    }

    const second =
      Lifecycle.settleDriverRecall(
        first.state,
        "DRV-003",
        REFERENCE
      );

    expect(second.success).toBe(false);

    expect(
      first.state.merchant.bankAccount
        .availableBalance
    ).toBe(toPaise(490850));
  });
});

// ============================================================
// FieldPay AI — Financial intelligence
// ============================================================

describe("Copilot financial intelligence", () => {
  it("reads all five seeded drivers", () => {
    const state = createInitialState(REFERENCE);

    const snapshot = buildCopilotSnapshot(
      state,
      REFERENCE
    );

    expect(snapshot.drivers).toHaveLength(5);

    expect(snapshot.fleet.activeDrivers).toBe(5);
  });

  it("calculates the correct wallet pool in rupees", () => {
    const state = createInitialState(REFERENCE);

    const snapshot = buildCopilotSnapshot(
      state,
      REFERENCE
    );

    expect(
      snapshot.financials.availableWalletPool
    ).toBe(24520);
  });

  it("reads the correct merchant bank balance", () => {
    const state = createInitialState(REFERENCE);

    const snapshot = buildCopilotSnapshot(
      state,
      REFERENCE
    );

    expect(
      snapshot.financials.businessBankBalance
    ).toBe(485750);
  });

  it("identifies unresolved red and yellow expenses", () => {
    const state = createInitialState(REFERENCE);

    const snapshot = buildCopilotSnapshot(
      state,
      REFERENCE
    );

    expect(snapshot.reviewSummary.redFlags).toBe(3);

    expect(
      snapshot.reviewSummary.yellowFlags
    ).toBe(3);
  });

  it("ranks Ramesh as the highest priority driver", () => {
    const state = createInitialState(REFERENCE);

    const snapshot = buildCopilotSnapshot(
      state,
      REFERENCE
    );

    const attention = getFleetAttention(snapshot);

    expect(attention.length).toBeGreaterThan(0);

    expect(attention[0].driverId).toBe("DRV-003");

    expect(attention[0].priority).toBe("HIGH");
  });

  it("updates wallet intelligence after a balance change", () => {
    const state = createInitialState(REFERENCE);

    state.drivers[2].wallet.balance =
      toPaise(3100);

    const snapshot = buildCopilotSnapshot(
      state,
      REFERENCE
    );

    expect(
      snapshot.financials.availableWalletPool
    ).toBe(22520);
  });

  it("does not mutate fleet state during analysis", () => {
    const state = createInitialState(REFERENCE);

    const original = structuredClone(state);

    buildCopilotIntelligence(
      state,
      REFERENCE
    );

    expect(state).toEqual(original);
  });
});

// ============================================================
// Monday recommendation accuracy
// ============================================================

describe("Copilot Monday funding", () => {
  it("recommends the correct fleet allocation", () => {
    const state = createInitialState(REFERENCE);

    const snapshot = buildCopilotSnapshot(
      state,
      REFERENCE
    );

    const funding =
      recommendMondayFunding(snapshot);

    expect(funding.totalWeeklyBudget).toBe(34500);

    expect(
      funding.totalRecommendedFunding
    ).toBe(9980);

    expect(
      funding.existingWalletBalance
    ).toBe(24520);

    expect(funding.eligibleDrivers).toBe(5);
  });

  it("recommends the correct individual top-ups", () => {
    const state = createInitialState(REFERENCE);

    const intelligence =
      buildCopilotIntelligence(
        state,
        REFERENCE
      );

    const recommendations =
      intelligence.mondayRecommendation
        .recommendations;

    const expected: Record<string, number> = {
      "DRV-001": 1650,
      "DRV-002": 1880,
      "DRV-003": 1400,
      "DRV-004": 2350,
      "DRV-005": 2700,
    };

    for (const item of recommendations) {
      expect(item.recommendedTopUp).toBe(
        expected[item.driverId]
      );
    }
  });

  it("matches the existing Monday funding engine", () => {
    const state = createInitialState(REFERENCE);

    const batch = previewMondayBatch(
      state,
      "IMPS",
      REFERENCE
    );

    const intelligence =
      buildCopilotIntelligence(
        state,
        REFERENCE
      );

    expect(
      toPaise(
        intelligence.mondayRecommendation
          .totalRecommendedFunding
      )
    ).toBe(batch.totalFundedAmount);
  });

  it("does not automatically deduct unresolved flags", () => {
    const state = createInitialState(REFERENCE);

    const intelligence =
      buildCopilotIntelligence(
        state,
        REFERENCE
      );

    const ramesh =
      intelligence.mondayRecommendation
        .recommendations.find(
          (item) => item.driverId === "DRV-003"
        );

    expect(ramesh).toBeDefined();

    expect(ramesh?.approvedDeduction).toBe(0);

    expect(ramesh?.recommendedTopUp).toBe(1400);

    expect(ramesh?.requiresReview).toBe(true);
  });

  it("applies only approved mismatch deductions", () => {
    const state = createInitialState(REFERENCE);

    const deduction = scheduleDeduction(
      state,
      "TXN-1010",
      toPaise(600),
      "Approved receipt mismatch deduction.",
      REFERENCE
    );

    if (!deduction.success) {
      throw new Error(deduction.message);
    }

    const intelligence =
      buildCopilotIntelligence(
        deduction.state,
        REFERENCE
      );

    expect(
      intelligence.mondayRecommendation
        .totalApprovedDeductions
    ).toBe(600);

    expect(
      intelligence.mondayRecommendation
        .totalRecommendedFunding
    ).toBe(9380);
  });

  it("does not recommend extra funding above weekly target", () => {
    const state = createInitialState(REFERENCE);

    state.drivers[2].wallet.balance =
      toPaise(8000);

    const intelligence =
      buildCopilotIntelligence(
        state,
        REFERENCE
      );

    const ramesh =
      intelligence.mondayRecommendation
        .recommendations.find(
          (item) => item.driverId === "DRV-003"
        );

    expect(ramesh?.recommendedTopUp).toBe(0);
  });

  it("detects insufficient merchant bank balance", () => {
    const state = createInitialState(REFERENCE);

    state.merchant.bankAccount.availableBalance =
      toPaise(1000);

    const intelligence =
      buildCopilotIntelligence(
        state,
        REFERENCE
      );

    expect(
      intelligence.mondayRecommendation
        .bankShortfall
    ).toBe(8980);

    expect(
      intelligence.mondayRecommendation
        .canProceed
    ).toBe(false);
  });

  it("prevents funding recommendations from proceeding in shadow mode", () => {
    const state = createInitialState(REFERENCE);

    state.operatingMode = "SHADOW";

    const intelligence =
      buildCopilotIntelligence(
        state,
        REFERENCE
      );

    expect(
      intelligence.mondayRecommendation
        .canProceed
    ).toBe(false);
  });
});

// ============================================================
// What-if budget simulations
// ============================================================

describe("Copilot budget simulations", () => {
  it("reduces Ramesh's weekly budget by 20%", () => {
    const state = createInitialState(REFERENCE);

    const result = simulateBudgetChange(
      state,
      {
        driverId: "DRV-003",
        mode: "REDUCE_PERCENT",
        value: 20,
      },
      REFERENCE
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    if (
      result.simulation.type !==
      "BUDGET_SIMULATION"
    ) {
      throw new Error("Incorrect simulation type");
    }

    expect(result.simulation.currentBudget).toBe(6500);

    expect(result.simulation.proposedBudget).toBe(5200);

    expect(
      result.simulation.proposedMondayTopUp
    ).toBe(100);

    expect(
      result.simulation.fundingDifference
    ).toBe(1300);

    expect(
      result.simulation.proposedFleetFunding
    ).toBe(8680);
  });

  it("supports an exact weekly budget", () => {
    const state = createInitialState(REFERENCE);

    const result = simulateBudgetChange(
      state,
      {
        driverId: "DRV-003",
        mode: "SET_AMOUNT",
        value: 7500,
      },
      REFERENCE
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    if (
      result.simulation.type !==
      "BUDGET_SIMULATION"
    ) {
      throw new Error("Incorrect simulation type");
    }

    expect(
      result.simulation.proposedMondayTopUp
    ).toBe(2400);

    expect(
      result.simulation.fundingDifference
    ).toBe(-1000);
  });

  it("preserves wallet funds when budget is reduced below balance", () => {
    const state = createInitialState(REFERENCE);

    const result = simulateBudgetChange(
      state,
      {
        driverId: "DRV-003",
        mode: "SET_AMOUNT",
        value: 4500,
      },
      REFERENCE
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    if (
      result.simulation.type !==
      "BUDGET_SIMULATION"
    ) {
      throw new Error("Incorrect simulation type");
    }

    expect(
      result.simulation.proposedMondayTopUp
    ).toBe(0);

    expect(
      result.simulation.projectedWalletBalance
    ).toBe(5100);
  });

  it("rejects an invalid driver ID", () => {
    const state = createInitialState(REFERENCE);

    const result = simulateBudgetChange(
      state,
      {
        driverId: "DRV-999",
        mode: "SET_AMOUNT",
        value: 5000,
      },
      REFERENCE
    );

    expect(result.success).toBe(false);
  });

  it("rejects negative budgets", () => {
    const state = createInitialState(REFERENCE);

    const result = simulateBudgetChange(
      state,
      {
        driverId: "DRV-003",
        mode: "SET_AMOUNT",
        value: -5000,
      },
      REFERENCE
    );

    expect(result.success).toBe(false);
  });

  it("rejects reductions of 100 percent", () => {
    const state = createInitialState(REFERENCE);

    const result = simulateBudgetChange(
      state,
      {
        driverId: "DRV-003",
        mode: "REDUCE_PERCENT",
        value: 100,
      },
      REFERENCE
    );

    expect(result.success).toBe(false);
  });

  it("rejects budgets exceeding maximum wallet balance", () => {
    const state = createInitialState(REFERENCE);

    const result = simulateBudgetChange(
      state,
      {
        driverId: "DRV-003",
        mode: "SET_AMOUNT",
        value: 250000,
      },
      REFERENCE
    );

    expect(result.success).toBe(false);
  });

  it("never changes actual wallet or policy during simulation", () => {
    const state = createInitialState(REFERENCE);

    const original = structuredClone(state);

    simulateBudgetChange(
      state,
      {
        driverId: "DRV-003",
        mode: "REDUCE_PERCENT",
        value: 20,
      },
      REFERENCE
    );

    expect(state).toEqual(original);
  });
});

// ============================================================
// Offboarding simulations
// ============================================================

describe("Copilot offboarding simulations", () => {
  it("estimates Ramesh's balance recall", () => {
    const state = createInitialState(REFERENCE);

    const result = simulateDriverOffboarding(
      state,
      "DRV-003",
      REFERENCE
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    if (
      result.simulation.type !==
      "OFFBOARDING_SIMULATION"
    ) {
      throw new Error("Incorrect simulation type");
    }

    expect(
      result.simulation.estimatedRecallAmount
    ).toBe(5100);

    expect(
      result.simulation.avoidedMondayFunding
    ).toBe(1400);

    expect(
      result.simulation.projectedMondayFunding
    ).toBe(8580);

    expect(
      result.simulation.unresolvedRedFlags
    ).toBe(2);

    expect(
      result.simulation.simulationOnly
    ).toBe(true);
  });

  it("does not freeze wallets or modify accounting records", () => {
    const state = createInitialState(REFERENCE);

    const original = structuredClone(state);

    simulateDriverOffboarding(
      state,
      "DRV-003",
      REFERENCE
    );

    expect(state).toEqual(original);

    expect(state.drivers[2].wallet.isActive).toBe(true);
  });

  it("rejects nonexistent drivers", () => {
    const state = createInitialState(REFERENCE);

    const result = simulateDriverOffboarding(
      state,
      "DRV-999",
      REFERENCE
    );

    expect(result.success).toBe(false);
  });
});

// ============================================================
// Fuel financial impact
// ============================================================

describe("Copilot fuel financial impact", () => {
  it("identifies Ramesh's unusual fuel expenditure", () => {
    const state = createInitialState(REFERENCE);

    const snapshot = buildCopilotSnapshot(
      state,
      REFERENCE
    );

    const impact =
      calculateFinancialImpact(snapshot);

    const ramesh = impact.fuelBreakdown.find(
      (item) => item.driverId === "DRV-003"
    );

    expect(ramesh).toBeDefined();

    expect(ramesh?.flagged).toBe(true);

    expect(
      ramesh?.actualCostPerKm
    ).toBeCloseTo(12.1, 1);

    expect(
      ramesh?.expectedCostPerKm
    ).toBeCloseTo(9.35, 2);

    expect(
      ramesh?.driftPercentage
    ).toBeCloseTo(29.4, 1);

    expect(
      ramesh?.estimatedExcessSpend
    ).toBeGreaterThan(0);
  });

  it("never reports negative estimated excess spending", () => {
    const state = createInitialState(REFERENCE);

    const snapshot = buildCopilotSnapshot(
      state,
      REFERENCE
    );

    const impact =
      calculateFinancialImpact(snapshot);

    for (const item of impact.fuelBreakdown) {
      expect(
        item.estimatedExcessSpend
      ).toBeGreaterThanOrEqual(0);

      expect(
        item.excessCostPerKm
      ).toBeGreaterThanOrEqual(0);
    }
  });
});

// ============================================================
// Conversation memory and usage configuration
// ============================================================

describe("Copilot conversation management", () => {
  it("limits conversation history to six messages", () => {
    const messages: CopilotMessage[] =
      Array.from(
        { length: 20 },
        (_, index) => ({
          id: `MSG-${index}`,

          role:
            index % 2 === 0
              ? "user"
              : "assistant",

          content: `Message ${index}`,

          createdAt: REFERENCE,
        })
      );

    const history =
      getCopilotHistory(messages);

    expect(history).toHaveLength(6);

    expect(history[0].content).toBe(
      "Message 14"
    );

    expect(history[5].content).toBe(
      "Message 19"
    );
  });

  it("remembers the currently discussed driver", () => {
    const context = updateCopilotContext(
      createCopilotContext(),
      "FUEL_ANALYSIS",
      "DRV-003",
      "en",
      ["DRV-001", "DRV-003"]
    );

    expect(
      context.focusedDriverId
    ).toBe("DRV-003");
  });

  it("clears driver focus for fleet-wide wallet questions", () => {
    const first = updateCopilotContext(
      createCopilotContext(),
      "FUEL_ANALYSIS",
      "DRV-003",
      "en",
      ["DRV-003"]
    );

    const second = updateCopilotContext(
      first,
      "WALLET_BALANCE",
      null,
      "en",
      ["DRV-003"]
    );

    expect(
      second.focusedDriverId
    ).toBeNull();
  });

  it("rejects empty questions", () => {
    expect(
      validateCopilotQuestion("   ")
    ).not.toBeNull();
  });

  it("rejects excessively long questions", () => {
    expect(
      validateCopilotQuestion(
        "A".repeat(501)
      )
    ).not.toBeNull();
  });

  it("accepts a valid Hinglish question", () => {
    expect(
      validateCopilotQuestion(
        "Ramesh ka diesel kharcha zyada kyun hai?"
      )
    ).toBeNull();
  });

  it("maintains the monthly allowance of 50 questions", () => {
    expect(
      COPILOT_CONFIG.MONTHLY_QUERY_LIMIT
    ).toBe(50);
  });
});