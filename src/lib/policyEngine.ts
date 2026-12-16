import type {
  Driver,
  Transaction,
  PaymentRequest,
  PaymentValidationResult,
  PolicyViolation,
  PolicyViolationCode,
  SpendingPolicy,
  PolicyChanges,
  ExpenseCategory,
  Money,
  ISODateTime,
} from "./types";

import {
  WALLET_LIMITS,
  EXPENSE_CATEGORIES,
} from "./constants";

import {
  formatCurrency,
  getISTDate,
  getISTTime,
  isSameMonth,
  isWithinTimeWindow,
  isValidMoney,
  isValidTime,
  sumMoney,
  nowISO,
} from "./utils";

// ============================================================
// Daily & Monthly Spending
// ============================================================

export function getDriverDailySpend(
  driverId: string,
  transactions: Transaction[],
  reference: ISODateTime = nowISO()
): Money {
  const date = getISTDate(reference);

  return sumMoney(
    transactions
      .filter(
        (transaction) =>
          transaction.driverId === driverId &&
          transaction.operatingMode === "WALLET" &&
          getISTDate(transaction.transactionTime) === date
      )
      .map((transaction) => transaction.amount)
  );
}

export function getDriverMonthlySpend(
  driverId: string,
  transactions: Transaction[],
  reference: ISODateTime = nowISO()
): Money {
  return sumMoney(
    transactions
      .filter(
        (transaction) =>
          transaction.driverId === driverId &&
          transaction.operatingMode === "WALLET" &&
          isSameMonth(
            transaction.transactionTime,
            reference
          )
      )
      .map((transaction) => transaction.amount)
  );
}

export function getDailyCategorySpend(
  driverId: string,
  category: ExpenseCategory,
  transactions: Transaction[],
  reference: ISODateTime = nowISO()
): Money {
  const date = getISTDate(reference);

  return sumMoney(
    transactions
      .filter(
        (transaction) =>
          transaction.driverId === driverId &&
          transaction.category === category &&
          transaction.operatingMode === "WALLET" &&
          getISTDate(transaction.transactionTime) === date
      )
      .map((transaction) => transaction.amount)
  );
}

// ============================================================
// Available Daily Spending
// ============================================================

export function getRemainingDailySpend(
  driver: Driver,
  transactions: Transaction[],
  reference: ISODateTime = nowISO()
): Money {
  const spent = getDriverDailySpend(
    driver.id,
    transactions,
    reference
  );

  return Math.max(
    0,
    Math.min(
      driver.wallet.balance,
      driver.policy.dailySpendCap - spent
    )
  );
}

// ============================================================
// Night Window
// ============================================================

export function isNightTransaction(
  policy: SpendingPolicy,
  transactionTime: ISODateTime
): boolean {
  return isWithinTimeWindow(
    getISTTime(transactionTime),
    policy.nightWindowStart,
    policy.nightWindowEnd
  );
}

// ============================================================
// Receipt Requirements
// ============================================================

export function getPhotoThreshold(
  policy: SpendingPolicy,
  category: ExpenseCategory
): Money {
  return (
    policy.categoryPhotoThresholds[category] ??
    policy.requirePhotoAbove
  );
}

export function isPhotoRequired(
  policy: SpendingPolicy,
  category: ExpenseCategory,
  amount: Money
): boolean {
  return amount > getPhotoThreshold(
    policy,
    category
  );
}

// ============================================================
// Emergency Override Eligibility
// ============================================================

export const OVERRIDABLE_VIOLATIONS: PolicyViolationCode[] = [
  "DAILY_CAP_EXCEEDED",
  "DIESEL_CAP_EXCEEDED",
  "BHATTA_CAP_EXCEEDED",
  "NIGHT_CATEGORY_BLOCKED",
  "CATEGORY_BLOCKED",
];

export function isOverridableViolation(
  code: PolicyViolationCode
): boolean {
  return OVERRIDABLE_VIOLATIONS.includes(code);
}

// ============================================================
// Main Payment Policy Validation
// ============================================================

export function validatePayment(
  driver: Driver,
  request: PaymentRequest,
  transactions: Transaction[]
): PaymentValidationResult {
  const violations: PolicyViolation[] = [];

  const { policy, wallet } = driver;

  const {
    amount,
    category,
    paymentRail,
    transactionTime,
  } = request;

  function addViolation(
    code: PolicyViolationCode,
    title: string,
    message: string,
    limit?: Money
  ): void {
    violations.push({
      code,
      title,
      message,
      limit,
      attemptedAmount: amount,
      canRequestEmergencyUnlock:
        isOverridableViolation(code),
    });
  }

  // ----------------------------------------------------------
  // Basic Input Validation
  // ----------------------------------------------------------

  if (
    !isValidMoney(amount) ||
    amount < WALLET_LIMITS.MIN_PAYMENT
  ) {
    addViolation(
      "INVALID_AMOUNT",
      "Invalid amount",
      "Enter a payment amount of at least ₹1."
    );

    return {
      allowed: false,
      violations,
      requiresPhoto: false,
      canRequestEmergencyUnlock: false,
      requiresRailSwitch: false,
    };
  }

  if (!request.merchantName.trim()) {
    addViolation(
      "INVALID_MERCHANT",
      "Merchant name required",
      "Enter the name of the shop or merchant."
    );
  }

  // ----------------------------------------------------------
  // Duplicate Payment Protection
  // ----------------------------------------------------------

  const alreadyProcessed = transactions.some(
    (transaction) =>
      transaction.paymentRequestId === request.id
  );

  if (alreadyProcessed) {
    addViolation(
      "DUPLICATE_PAYMENT",
      "Payment already processed",
      "This payment has already been completed."
    );
  }

  // ----------------------------------------------------------
  // Wallet Status
  // ----------------------------------------------------------

  if (!driver.isActive || !wallet.isActive) {
    addViolation(
      "WALLET_INACTIVE",
      "Wallet inactive",
      "Contact your fleet owner to activate this wallet."
    );
  }

  if (wallet.kycStatus !== "FULL_KYC_VERIFIED") {
    addViolation(
      "KYC_REQUIRED",
      "Verification required",
      "Complete wallet verification before making payments."
    );
  }

  // ----------------------------------------------------------
  // Two-Rail Payment Simulation
  // ----------------------------------------------------------

  if (
    paymentRail === "UPI_QR" &&
    amount > WALLET_LIMITS.UPI_DEMO_THRESHOLD
  ) {
    addViolation(
      "UPI_MERCHANT_REJECTION",
      "UPI payment unavailable",
      "Merchant disabled Wallet-on-UPI above ₹2,000. Switch to Contactless RuPay Prepaid Card.",
      WALLET_LIMITS.UPI_DEMO_THRESHOLD
    );
  }

  // ----------------------------------------------------------
  // Wallet Balance
  // ----------------------------------------------------------

  if (amount > wallet.balance) {
    addViolation(
      "INSUFFICIENT_BALANCE",
      "Insufficient wallet balance",
      `Available balance is ${formatCurrency(
        wallet.balance
      )}. Ask your owner to add funds.`,
      wallet.balance
    );
  }

  // ----------------------------------------------------------
  // Spending Calculations
  // ----------------------------------------------------------

  const dailySpend = getDriverDailySpend(
    driver.id,
    transactions,
    transactionTime
  );

  const monthlySpend = getDriverMonthlySpend(
    driver.id,
    transactions,
    transactionTime
  );

  // ----------------------------------------------------------
  // Proposed Monthly Debit Guardrail
  // ----------------------------------------------------------

  if (
    monthlySpend + amount >
    wallet.proposedMonthlyDebitCap
  ) {
    addViolation(
      "MONTHLY_DEBIT_CAP_EXCEEDED",
      "Monthly spending limit reached",
      `This payment exceeds the configured monthly limit of ${formatCurrency(
        wallet.proposedMonthlyDebitCap
      )}.`,
      wallet.proposedMonthlyDebitCap
    );
  }

  // ----------------------------------------------------------
  // Daily Spending Limit
  // ----------------------------------------------------------

  if (
    dailySpend + amount >
    policy.dailySpendCap
  ) {
    const remaining = Math.max(
      0,
      policy.dailySpendCap - dailySpend
    );

    addViolation(
      "DAILY_CAP_EXCEEDED",
      "Daily spending limit exceeded",
      `Your daily limit is ${formatCurrency(
        policy.dailySpendCap
      )}. You have ${formatCurrency(
        remaining
      )} remaining today.`,
      policy.dailySpendCap
    );
  }

  // ----------------------------------------------------------
  // Diesel Per-Fill Limit
  // ----------------------------------------------------------

  if (
    category === "diesel" &&
    amount > policy.maxSingleDieselFill
  ) {
    addViolation(
      "DIESEL_CAP_EXCEEDED",
      "Diesel fill limit exceeded",
      `Your maximum diesel payment is ${formatCurrency(
        policy.maxSingleDieselFill
      )} per fill.`,
      policy.maxSingleDieselFill
    );
  }

  // ----------------------------------------------------------
  // Daily Bhatta Limit
  // ----------------------------------------------------------

  if (category === "bhatta") {
    const bhattaSpent = getDailyCategorySpend(
      driver.id,
      "bhatta",
      transactions,
      transactionTime
    );

    if (
      bhattaSpent + amount >
      policy.dailyBhattaCap
    ) {
      const remainingBhatta = Math.max(
        0,
        policy.dailyBhattaCap - bhattaSpent
      );

      addViolation(
        "BHATTA_CAP_EXCEEDED",
        "Daily bhatta limit exceeded",
        `You have ${formatCurrency(
          remainingBhatta
        )} remaining from your daily bhatta allowance.`,
        policy.dailyBhattaCap
      );
    }
  }

  // ----------------------------------------------------------
  // Category Restrictions
  // ----------------------------------------------------------

  if (!policy.allowedCategories.includes(category)) {
    addViolation(
      "CATEGORY_BLOCKED",
      "Expense category restricted",
      "Your owner has restricted this expense category."
    );
  }

  // ----------------------------------------------------------
  // Night-Time Restrictions
  // ----------------------------------------------------------

  if (
    isNightTransaction(policy, transactionTime) &&
    !policy.allowedNightCategories.includes(category)
  ) {
    addViolation(
      "NIGHT_CATEGORY_BLOCKED",
      "Night spending restriction",
      `This category is restricted between ${policy.nightWindowStart} and ${policy.nightWindowEnd}.`
    );
  }

  // ----------------------------------------------------------
  // Final Decision
  // ----------------------------------------------------------

  const requiresRailSwitch = violations.some(
    (violation) =>
      violation.code === "UPI_MERCHANT_REJECTION"
  );

  const canRequestEmergencyUnlock =
    violations.length > 0 &&
    violations.every(
      (violation) =>
        violation.canRequestEmergencyUnlock
    );

  return {
    allowed: violations.length === 0,

    violations,

    requiresPhoto: isPhotoRequired(
      policy,
      category,
      amount
    ),

    canRequestEmergencyUnlock,

    requiresRailSwitch,
  };
}

// ============================================================
// Policy Configuration Validation
// ============================================================

export function validateSpendingPolicy(
  policy: SpendingPolicy
): string[] {
  const errors: string[] = [];

  const financialFields = [
    {
      name: "Weekly budget",
      value: policy.weeklyBudget,
    },
    {
      name: "Daily spending limit",
      value: policy.dailySpendCap,
    },
    {
      name: "Diesel fill limit",
      value: policy.maxSingleDieselFill,
    },
    {
      name: "Daily bhatta limit",
      value: policy.dailyBhattaCap,
    },
    {
      name: "Photo threshold",
      value: policy.requirePhotoAbove,
    },
  ];

  for (const field of financialFields) {
    if (!isValidMoney(field.value)) {
      errors.push(
        `${field.name} must be a valid non-negative amount.`
      );
    }
  }

  if (policy.weeklyBudget <= 0) {
    errors.push(
      "Weekly budget must be greater than zero."
    );
  }

  if (policy.weeklyBudget > WALLET_LIMITS.MAX_BALANCE) {
    errors.push(
      "Weekly budget cannot exceed ₹2,00,000."
    );
  }

  if (policy.dailySpendCap <= 0) {
    errors.push(
      "Daily spending limit must be greater than zero."
    );
  }

  if (policy.dailySpendCap > policy.weeklyBudget) {
    errors.push(
      "Daily spending limit cannot exceed the weekly budget."
    );
  }

  if (
    policy.maxSingleDieselFill >
    policy.dailySpendCap
  ) {
    errors.push(
      "Diesel fill limit cannot exceed the daily spending limit."
    );
  }

  if (
    policy.dailyBhattaCap >
    policy.dailySpendCap
  ) {
    errors.push(
      "Bhatta limit cannot exceed the daily spending limit."
    );
  }

  if (
    !isValidTime(policy.nightWindowStart) ||
    !isValidTime(policy.nightWindowEnd)
  ) {
    errors.push(
      "Night restriction hours must use HH:mm format."
    );
  }

  if (
    policy.nightWindowStart ===
    policy.nightWindowEnd
  ) {
    errors.push(
      "Night restriction start and end times must differ."
    );
  }

  if (
    policy.allowedCategories.some(
      (category) =>
        !EXPENSE_CATEGORIES.includes(category)
    )
  ) {
    errors.push("Invalid expense category.");
  }

  if (
    policy.allowedNightCategories.some(
      (category) =>
        !policy.allowedCategories.includes(category)
    )
  ) {
    errors.push(
      "Night categories must also be allowed during the day."
    );
  }

  for (const [category, threshold] of Object.entries(
    policy.categoryPhotoThresholds
  )) {
    if (
      !EXPENSE_CATEGORIES.includes(
        category as ExpenseCategory
      ) ||
      !isValidMoney(threshold)
    ) {
      errors.push(
        `Invalid photo threshold for ${category}.`
      );
    }
  }

  return errors;
}

// ============================================================
// Apply Manual or AI-Compiled Policy Changes
// ============================================================

export function applyPolicyChanges(
  currentPolicy: SpendingPolicy,
  changes: PolicyChanges,
  source: SpendingPolicy["updatedBy"],
  reference: ISODateTime = nowISO()
): SpendingPolicy {
  const updatedPolicy: SpendingPolicy = {
    ...currentPolicy,
    ...changes,

    id: currentPolicy.id,
    driverId: currentPolicy.driverId,

    allowedCategories: [
      ...(changes.allowedCategories ??
        currentPolicy.allowedCategories),
    ],

    allowedNightCategories: [
      ...(changes.allowedNightCategories ??
        currentPolicy.allowedNightCategories),
    ],

    categoryPhotoThresholds: {
      ...currentPolicy.categoryPhotoThresholds,
      ...changes.categoryPhotoThresholds,
    },

    updatedBy: source,
    updatedAt: reference,
  };

  const errors = validateSpendingPolicy(
    updatedPolicy
  );

  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }

  return updatedPolicy;
}