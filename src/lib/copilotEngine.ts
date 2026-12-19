import type {
  FieldPayState,
  ISODateTime,
} from "./types";

import {
  nowISO,
  toPaise,
  toRupees,
} from "./utils";

import {
  previewMondayBatch,
} from "./fundingEngine";

import {
  previewDriverOffboarding,
} from "./driverLifecycleEngine";

import {
  buildCopilotSnapshot,
  type CopilotSnapshot,
} from "./copilotSnapshot";

// ============================================================
// Financial intelligence types
// All public monetary outputs are in rupees.
// Internal wallet calculations remain in paise.
// ============================================================

type SnapshotDriver =
  CopilotSnapshot["drivers"][number];

export type AttentionPriority =
  | "HIGH"
  | "MEDIUM"
  | "LOW";

export type BudgetSimulationMode =
  | "SET_AMOUNT"
  | "REDUCE_AMOUNT"
  | "INCREASE_AMOUNT"
  | "REDUCE_PERCENT"
  | "INCREASE_PERCENT";

export interface BudgetSimulationInput {
  driverId: string;
  mode: BudgetSimulationMode;
  value: number;
}

export interface DriverAttention {
  driverId: string;
  driverName: string;
  vehicleNumber: string | null;
  priority: AttentionPriority;
  score: number;
  reasons: string[];
  redFlags: number;
  yellowFlags: number;
  overdueProofs: number;
  estimatedFuelExcess: number;
  transactionIds: string[];
}

export interface FundingRecommendation {
  driverId: string;
  driverName: string;
  vehicleNumber: string | null;
  eligible: boolean;
  weeklyBudget: number;
  walletBalance: number;
  grossTopUp: number;
  approvedDeduction: number;
  recommendedTopUp: number;
  projectedBalance: number;
  historicalWeeklyAverage: number | null;
  requiresReview: boolean;
  reasons: string[];
}

export interface MondayRecommendation {
  fundingWeek: string;
  totalWeeklyBudget: number;
  existingWalletBalance: number;
  totalApprovedDeductions: number;
  totalRecommendedFunding: number;
  avoidedFunding: number;
  availableBankBalance: number;
  projectedBankBalance: number;
  bankShortfall: number;
  eligibleDrivers: number;
  driversRequiringReview: number;
  alreadyCompleted: boolean;
  canProceed: boolean;
  warnings: string[];
  recommendations: FundingRecommendation[];
}

export interface FuelImpact {
  driverId: string;
  driverName: string;
  vehicleNumber: string | null;
  vehicleModel: string | null;
  actualCostPerKm: number;
  expectedCostPerKm: number;
  excessCostPerKm: number;
  distanceKm: number;
  driftPercentage: number;
  estimatedExcessSpend: number;
  comparisonSource: string;
  flagged: boolean;
}

export interface FinancialImpact {
  estimatedFuelExcess30Days: number;
  approvedMondayDeductions: number;
  potentialRecoverableITC: number;
  pendingRecallAmount: number;
  unusedWalletBalance: number;
  fuelBreakdown: FuelImpact[];
}

export interface BudgetSimulation {
  type: "BUDGET_SIMULATION";
  simulationOnly: true;
  driverId: string;
  driverName: string;
  vehicleNumber: string | null;
  currentBudget: number;
  proposedBudget: number;
  budgetChange: number;
  walletBalance: number;
  currentMondayTopUp: number;
  proposedMondayTopUp: number;
  fundingDifference: number;
  currentFleetFunding: number;
  proposedFleetFunding: number;
  projectedWalletBalance: number;
  averageWeeklySpend: number | null;
  dailySpendCap: number;
  warnings: string[];
  canReviewPolicy: boolean;
}

export interface OffboardingSimulation {
  type: "OFFBOARDING_SIMULATION";
  simulationOnly: true;
  driverId: string;
  driverName: string;
  vehicleNumber: string | null;
  currentWalletBalance: number;
  estimatedRecallAmount: number;
  pendingAuthorizationAmount: number;
  currentBankBalance: number;
  projectedBankBalanceAfterSettlement:
    number | null;
  currentMondayFunding: number;
  projectedMondayFunding: number;
  avoidedMondayFunding: number;
  unresolvedRedFlags: number;
  unresolvedYellowFlags: number;
  pendingProofs: number;
  pendingEmergencyRequests: number;
  pendingDeductions: number;
  hasRecallConsent: boolean;
  canRecall: boolean;
  destinationAccount: string;
  warnings: string[];
}

export type CopilotSimulation =
  | BudgetSimulation
  | OffboardingSimulation;

export type SimulationResult =
  | {
      success: true;
      simulation: CopilotSimulation;
    }
  | {
      success: false;
      message: string;
    };

// ============================================================
// Helpers
// ============================================================

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatINR(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

function sumAmounts(values: number[]): number {
  return roundMoney(
    values.reduce(
      (total, value) => total + value,
      0
    )
  );
}

function getPriority(
  score: number
): AttentionPriority {
  if (score >= 50) {
    return "HIGH";
  }

  if (score >= 20) {
    return "MEDIUM";
  }

  return "LOW";
}

// ============================================================
// 1. Owner attention ranking
// ============================================================

export function getFleetAttention(
  snapshot: CopilotSnapshot
): DriverAttention[] {
  const results: DriverAttention[] = [];

  for (const driver of snapshot.drivers) {
    const reasons: string[] = [];

    let score = 0;

    const {
      redFlags,
      yellowFlags,
      overdueProofs,
    } = driver.audit;

    if (redFlags > 0) {
      score += redFlags * 30;

      reasons.push(
        `${redFlags} unresolved flagged ${
          redFlags === 1
            ? "expense"
            : "expenses"
        }`
      );
    }

    if (yellowFlags > 0) {
      score += yellowFlags * 10;

      reasons.push(
        `${yellowFlags} ${
          yellowFlags === 1
            ? "receipt requires"
            : "receipts require"
        } a quick check`
      );
    }

    if (overdueProofs > 0) {
      score += overdueProofs * 15;

      reasons.push(
        `${overdueProofs} overdue ${
          overdueProofs === 1
            ? "proof"
            : "proofs"
        }`
      );
    }

    const fuel = driver.fuel;

    if (
      driver.operational &&
      fuel &&
      fuel.status === "FLAGGED" &&
      fuel.driftPercentage !== null
    ) {
      score += 35;

      reasons.push(
        `Diesel cost is ${
          fuel.driftPercentage.toFixed(1)
        }% above the expected baseline`
      );
    }

    const emergencies =
      snapshot.emergencyRequests.filter(
        (request) =>
          request.driverId === driver.id
      );

    if (emergencies.length > 0) {
      score += 50;

      reasons.push(
        `${emergencies.length} pending emergency ${
          emergencies.length === 1
            ? "request"
            : "requests"
        }`
      );
    }

    if (
      driver.operational &&
      driver.wallet.balance <
        driver.wallet.dailyLimit * 0.25
    ) {
      score += 10;

      reasons.push(
        "Wallet balance is below 25% of the daily spending limit"
      );
    }

    if (reasons.length === 0) {
      continue;
    }

    results.push({
      driverId: driver.id,
      driverName: driver.name,
      vehicleNumber: driver.vehicleNumber,
      priority: getPriority(score),
      score,
      reasons,
      redFlags,
      yellowFlags,
      overdueProofs,

      estimatedFuelExcess:
        fuel?.estimatedExcessSpend ?? 0,

      transactionIds:
        driver.audit.pendingReviewIds,
    });
  }

  return results.sort(
    (a, b) =>
      b.score - a.score ||
      a.driverName.localeCompare(b.driverName)
  );
}

// ============================================================
// 2. Monday IMPS allocation recommendations
// ============================================================

function buildDriverFundingRecommendation(
  driver: SnapshotDriver
): FundingRecommendation {
  const reasons: string[] = [];

  const weeklyBudget =
    driver.wallet.weeklyBudget;

  const walletBalance =
    driver.wallet.balance;

  const eligible =
    driver.operational &&
    driver.funding.eligible;

  const grossTopUp = eligible
    ? roundMoney(
        Math.max(
          0,
          weeklyBudget - walletBalance
        )
      )
    : 0;

  const approvedDeduction = eligible
    ? driver.funding.appliedDeduction
    : 0;

  const recommendedTopUp = eligible
    ? driver.funding.requiredTopUp
    : 0;

  const average =
    driver.spending.averageWeeklySpend;

  if (!eligible) {
    reasons.push(
      "Wallet is currently ineligible for Monday funding."
    );
  } else if (walletBalance >= weeklyBudget) {
    reasons.push(
      "Existing balance already covers the weekly target."
    );
  } else {
    reasons.push(
      `${formatINR(weeklyBudget)} target − ` +
        `${formatINR(walletBalance)} available`
    );
  }

  if (approvedDeduction > 0) {
    reasons.push(
      `${formatINR(approvedDeduction)} approved deduction applied.`
    );
  }

  if (driver.audit.redFlags > 0) {
    reasons.push(
      `${driver.audit.redFlags} unresolved flagged expenses. Review before funding.`
    );
  }

  if (
    driver.fuel?.status === "FLAGGED" &&
    driver.fuel.driftPercentage !== null
  ) {
    reasons.push(
      `Fuel cost is ${
        driver.fuel.driftPercentage.toFixed(1)
      }% above baseline.`
    );
  }

  if (
    average !== null &&
    average > 0 &&
    weeklyBudget > 0
  ) {
    if (average > weeklyBudget * 1.2) {
      reasons.push(
        "Recent weekly spending exceeds the current target by more than 20%."
      );
    } else if (
      average < weeklyBudget * 0.65
    ) {
      reasons.push(
        "Recent spending suggests the weekly target may be higher than necessary."
      );
    }
  }

  if (average === null && eligible) {
    reasons.push(
      "Insufficient spending history for a budget adjustment recommendation."
    );
  }

  return {
    driverId: driver.id,
    driverName: driver.name,
    vehicleNumber: driver.vehicleNumber,
    eligible,
    weeklyBudget,
    walletBalance,
    grossTopUp,
    approvedDeduction,
    recommendedTopUp,

    projectedBalance: roundMoney(
      walletBalance + recommendedTopUp
    ),

    historicalWeeklyAverage: average,

    requiresReview:
      driver.audit.redFlags > 0 ||
      driver.audit.overdueProofs > 0 ||
      driver.fuel?.status === "FLAGGED",

    reasons,
  };
}

export function recommendMondayFunding(
  snapshot: CopilotSnapshot
): MondayRecommendation {
  const recommendations =
    snapshot.drivers.map(
      buildDriverFundingRecommendation
    );

  const eligible = recommendations.filter(
    (item) => item.eligible
  );

  const totalWeeklyBudget = sumAmounts(
    eligible.map((item) => item.weeklyBudget)
  );

  const existingWalletBalance = sumAmounts(
    eligible.map((item) => item.walletBalance)
  );

  const totalRecommendedFunding =
    snapshot.mondayFunding.requiredBankDebit;

  const availableBankBalance =
    snapshot.financials.businessBankBalance;

  const bankShortfall = roundMoney(
    Math.max(
      0,
      totalRecommendedFunding -
        availableBankBalance
    )
  );

  const driversRequiringReview =
    eligible.filter(
      (item) => item.requiresReview
    ).length;

  const warnings: string[] = [];

  if (snapshot.mondayFunding.alreadyCompleted) {
    warnings.push(
      "Monday funding has already been completed for this cycle."
    );
  }

  if (snapshot.operatingMode === "SHADOW") {
    warnings.push(
      "Wallet funding is unavailable in shadow mode."
    );
  }

  if (bankShortfall > 0) {
    warnings.push(
      `The merchant account requires an additional ${formatINR(
        bankShortfall
      )} to fund this batch.`
    );
  }

  if (driversRequiringReview > 0) {
    warnings.push(
      `${driversRequiringReview} driver wallets have outstanding review items.`
    );
  }

  if (eligible.length === 0) {
    warnings.push(
      "No eligible wallets are available for funding."
    );
  }

  return {
    fundingWeek:
      snapshot.mondayFunding.fundingWeek,

    totalWeeklyBudget,
    existingWalletBalance,

    totalApprovedDeductions:
      snapshot.mondayFunding.approvedDeductions,

    totalRecommendedFunding,

    avoidedFunding: sumAmounts(
      eligible.map((item) =>
        Math.min(
          item.walletBalance,
          item.weeklyBudget
        )
      )
    ),

    availableBankBalance,

    projectedBankBalance: roundMoney(
      availableBankBalance -
        totalRecommendedFunding
    ),

    bankShortfall,

    eligibleDrivers: eligible.length,

    driversRequiringReview,

    alreadyCompleted:
      snapshot.mondayFunding.alreadyCompleted,

    canProceed:
      !snapshot.mondayFunding.alreadyCompleted &&
      snapshot.operatingMode === "WALLET" &&
      bankShortfall === 0 &&
      totalRecommendedFunding > 0 &&
      eligible.length > 0,

    warnings,

    recommendations,
  };
}

// ============================================================
// 3. Estimated financial impact
// ============================================================

export function calculateFinancialImpact(
  snapshot: CopilotSnapshot
): FinancialImpact {
  const fuelBreakdown: FuelImpact[] = [];

  for (const driver of snapshot.drivers) {
    const fuel = driver.fuel;

    if (
      !driver.operational ||
      !fuel ||
      fuel.expectedCostPerKm === null ||
      fuel.driftPercentage === null ||
      fuel.distanceKm <= 0
    ) {
      continue;
    }

    const excessCostPerKm = roundMoney(
      Math.max(
        0,
        fuel.actualCostPerKm -
          fuel.expectedCostPerKm
      )
    );

    const estimatedExcessSpend = roundMoney(
      Math.max(
        0,
        fuel.estimatedExcessSpend ??
          excessCostPerKm * fuel.distanceKm
      )
    );

    fuelBreakdown.push({
      driverId: driver.id,
      driverName: driver.name,
      vehicleNumber: driver.vehicleNumber,
      vehicleModel: driver.vehicleModel,

      actualCostPerKm:
        fuel.actualCostPerKm,

      expectedCostPerKm:
        fuel.expectedCostPerKm,

      excessCostPerKm,

      distanceKm: fuel.distanceKm,

      driftPercentage:
        fuel.driftPercentage,

      estimatedExcessSpend,

      comparisonSource:
        fuel.comparisonSource,

      flagged:
        fuel.status === "FLAGGED",
    });
  }

  fuelBreakdown.sort(
    (a, b) =>
      b.estimatedExcessSpend -
      a.estimatedExcessSpend
  );

  return {
    estimatedFuelExcess30Days: sumAmounts(
      fuelBreakdown
        .filter((item) => item.flagged)
        .map(
          (item) =>
            item.estimatedExcessSpend
        )
    ),

    approvedMondayDeductions:
      snapshot.mondayFunding.approvedDeductions,

    potentialRecoverableITC:
      snapshot.financials.potentialRecoverableITC,

    pendingRecallAmount:
      snapshot.financials.pendingRecall,

    unusedWalletBalance:
      snapshot.financials.availableWalletPool,

    fuelBreakdown,
  };
}

// ============================================================
// 4. What-if budget simulation
// ============================================================

function calculateProposedBudget(
  currentBudgetPaise: number,
  mode: BudgetSimulationMode,
  value: number
): number {
  switch (mode) {
    case "SET_AMOUNT":
      return toPaise(value);

    case "REDUCE_AMOUNT":
      return currentBudgetPaise - toPaise(value);

    case "INCREASE_AMOUNT":
      return currentBudgetPaise + toPaise(value);

    case "REDUCE_PERCENT":
      return Math.round(
        currentBudgetPaise *
          (1 - value / 100)
      );

    case "INCREASE_PERCENT":
      return Math.round(
        currentBudgetPaise *
          (1 + value / 100)
      );
  }
}

export function simulateBudgetChange(
  state: FieldPayState,
  input: BudgetSimulationInput,
  reference: ISODateTime = nowISO()
): SimulationResult {
  const snapshot = buildCopilotSnapshot(
    state,
    reference
  );

  const driver = state.drivers.find(
    (item) => item.id === input.driverId
  );

  const profile = snapshot.drivers.find(
    (item) => item.id === input.driverId
  );

  if (!driver || !profile) {
    return {
      success: false,
      message:
        "The selected driver could not be found.",
    };
  }

  if (!profile.operational) {
    return {
      success: false,
      message:
        "Budget simulation requires an active driver wallet.",
    };
  }

  if (
    !Number.isFinite(input.value) ||
    input.value <= 0 ||
    input.value > 200000
  ) {
    return {
      success: false,
      message:
        "Enter a valid positive budget adjustment.",
    };
  }

  if (
    input.mode === "REDUCE_PERCENT" &&
    input.value >= 100
  ) {
    return {
      success: false,
      message:
        "The budget reduction must be below 100%.",
    };
  }

  const currentBudgetPaise =
    driver.policy.weeklyBudget;

  const proposedBudgetPaise =
    calculateProposedBudget(
      currentBudgetPaise,
      input.mode,
      input.value
    );

  if (
    !Number.isSafeInteger(proposedBudgetPaise) ||
    proposedBudgetPaise <= 0 ||
    proposedBudgetPaise >
      driver.wallet.maximumBalance
  ) {
    return {
      success: false,
      message:
        "The proposed budget is outside the permitted wallet range.",
    };
  }

  const simulatedState: FieldPayState = {
    ...state,

    drivers: state.drivers.map((item) =>
      item.id === driver.id
        ? {
            ...item,
            policy: {
              ...item.policy,
              weeklyBudget:
                proposedBudgetPaise,
            },
          }
        : item
    ),
  };

  const currentBatch = previewMondayBatch(
    state,
    "IMPS",
    reference
  );

  const proposedBatch = previewMondayBatch(
    simulatedState,
    "IMPS",
    reference
  );

  const currentEntry =
    currentBatch.entries.find(
      (entry) =>
        entry.driverId === driver.id
    );

  const proposedEntry =
    proposedBatch.entries.find(
      (entry) =>
        entry.driverId === driver.id
    );

  const currentTopUp =
    currentEntry?.actualFundedAmount ?? 0;

  const proposedTopUp =
    proposedEntry?.actualFundedAmount ?? 0;

  const warnings: string[] = [];

  const averageWeeklySpend =
    profile.spending.averageWeeklySpend;

  const proposedBudget = toRupees(
    proposedBudgetPaise
  );

  if (
    proposedBudgetPaise <
    driver.policy.dailySpendCap
  ) {
    warnings.push(
      "The proposed weekly budget is below the current daily limit. Review both limits together."
    );
  }

  if (
    proposedBudgetPaise <
    driver.wallet.balance
  ) {
    warnings.push(
      "The current wallet balance exceeds the proposed target. Existing funds will remain in the wallet."
    );
  }

  if (
    averageWeeklySpend !== null &&
    proposedBudget < averageWeeklySpend
  ) {
    warnings.push(
      `Recent average weekly spending is ${formatINR(
        averageWeeklySpend
      )}. The proposed budget may require additional funding.`
    );
  }

  if (profile.audit.redFlags > 0) {
    warnings.push(
      "Unresolved expense flags remain open."
    );
  }

  if (snapshot.mondayFunding.alreadyCompleted) {
    warnings.push(
      "This week's funding is complete. These figures illustrate a future funding cycle using today's balances."
    );
  }

  if (snapshot.operatingMode === "SHADOW") {
    warnings.push(
      "Funding is currently simulated in shadow mode."
    );
  }

  if (
    proposedBatch.totalFundedAmount >
    state.merchant.bankAccount.availableBalance
  ) {
    warnings.push(
      "The proposed batch exceeds the available merchant bank balance."
    );
  }

  return {
    success: true,

    simulation: {
      type: "BUDGET_SIMULATION",

      simulationOnly: true,

      driverId: driver.id,

      driverName: driver.name,

      vehicleNumber:
        profile.vehicleNumber,

      currentBudget:
        toRupees(currentBudgetPaise),

      proposedBudget,

      budgetChange: toRupees(
        proposedBudgetPaise -
          currentBudgetPaise
      ),

      walletBalance:
        toRupees(driver.wallet.balance),

      currentMondayTopUp:
        toRupees(currentTopUp),

      proposedMondayTopUp:
        toRupees(proposedTopUp),

      fundingDifference: toRupees(
        currentTopUp - proposedTopUp
      ),

      currentFleetFunding: toRupees(
        currentBatch.totalFundedAmount
      ),

      proposedFleetFunding: toRupees(
        proposedBatch.totalFundedAmount
      ),

      projectedWalletBalance: toRupees(
        driver.wallet.balance +
          proposedTopUp
      ),

      averageWeeklySpend,

      dailySpendCap: toRupees(
        driver.policy.dailySpendCap
      ),

      warnings,

      canReviewPolicy:
        proposedBudgetPaise >=
        driver.policy.dailySpendCap,
    },
  };
}

// ============================================================
// 5. What-if driver offboarding simulation
// ============================================================

export function simulateDriverOffboarding(
  state: FieldPayState,
  driverId: string,
  reference: ISODateTime = nowISO()
): SimulationResult {
  const snapshot = buildCopilotSnapshot(
    state,
    reference
  );

  const driver = state.drivers.find(
    (item) => item.id === driverId
  );

  const profile = snapshot.drivers.find(
    (item) => item.id === driverId
  );

  if (!driver || !profile) {
    return {
      success: false,
      message:
        "The requested driver could not be found.",
    };
  }

  if (profile.status === "OFFBOARDED") {
    return {
      success: false,
      message:
        "This driver has already been offboarded.",
    };
  }

  if (profile.status === "RECALL_PENDING") {
    return {
      success: false,
      message:
        "A balance recall is already pending for this driver.",
    };
  }

  if (
    profile.status === "VERIFICATION_PENDING"
  ) {
    return {
      success: false,
      message:
        "This driver's wallet has not been activated yet.",
    };
  }

  const preview = previewDriverOffboarding(
    state,
    driverId
  );

  if (!preview) {
    return {
      success: false,
      message:
        "Unable to calculate the offboarding preview.",
    };
  }

  const currentBatch = previewMondayBatch(
    state,
    "IMPS",
    reference
  );

  const currentEntry =
    currentBatch.entries.find(
      (entry) =>
        entry.driverId === driverId
    );

  const avoidedFunding =
    currentEntry?.actualFundedAmount ?? 0;

  const projectedFunding = Math.max(
    0,
    currentBatch.totalFundedAmount -
      avoidedFunding
  );

  const warnings = [
    ...preview.blockingReasons,
  ];

  if (preview.unresolvedRedFlags > 0) {
    warnings.push(
      `${preview.unresolvedRedFlags} flagged expenses will remain available for investigation.`
    );
  }

  if (preview.unresolvedYellowFlags > 0) {
    warnings.push(
      `${preview.unresolvedYellowFlags} receipts still require review.`
    );
  }

  if (preview.pendingProofs > 0) {
    warnings.push(
      "Outstanding payment proofs require reconciliation."
    );
  }

  if (preview.pendingDeductions > 0) {
    warnings.push(
      "Scheduled deductions require separate reconciliation before closure."
    );
  }

  if (!preview.hasRecallConsent) {
    warnings.push(
      "Corporate wallet recall consent is unavailable."
    );
  }

  if (preview.pendingAuthorizationAmount > 0) {
    warnings.push(
      "Pending payment authorizations may delay settlement."
    );
  }

  if (snapshot.mondayFunding.alreadyCompleted) {
    warnings.push(
      "The current Monday batch is complete. Funding impact applies to a future cycle."
    );
  }

  if (snapshot.operatingMode === "SHADOW") {
    warnings.push(
      "The merchant is currently operating in shadow mode."
    );
  }

  const bankBalance =
    state.merchant.bankAccount.availableBalance;

  const projectedBankBalance =
    preview.hasRecallConsent &&
    preview.canRecall
      ? toRupees(
          bankBalance +
            preview.recallableAmount
        )
      : null;

  return {
    success: true,

    simulation: {
      type: "OFFBOARDING_SIMULATION",

      simulationOnly: true,

      driverId: driver.id,

      driverName: driver.name,

      vehicleNumber:
        profile.vehicleNumber,

      currentWalletBalance: toRupees(
        preview.walletBalance
      ),

      estimatedRecallAmount:
        preview.hasRecallConsent
          ? toRupees(
              preview.recallableAmount
            )
          : 0,

      pendingAuthorizationAmount:
        toRupees(
          preview.pendingAuthorizationAmount
        ),

      currentBankBalance:
        toRupees(bankBalance),

      projectedBankBalanceAfterSettlement:
        projectedBankBalance,

      currentMondayFunding: toRupees(
        currentBatch.totalFundedAmount
      ),

      projectedMondayFunding:
        toRupees(projectedFunding),

      avoidedMondayFunding:
        toRupees(avoidedFunding),

      unresolvedRedFlags:
        preview.unresolvedRedFlags,

      unresolvedYellowFlags:
        preview.unresolvedYellowFlags,

      pendingProofs:
        preview.pendingProofs,

      pendingEmergencyRequests:
        preview.pendingEmergencyRequests,

      pendingDeductions: toRupees(
        preview.pendingDeductions
      ),

      hasRecallConsent:
        preview.hasRecallConsent,

      canRecall:
        preview.canRecall,

      destinationAccount:
        `${preview.destinationBankName} ` +
        `${preview.destinationMaskedAccount}`,

      warnings: [...new Set(warnings)],
    },
  };
}

// ============================================================
// 6. Complete owner intelligence
// ============================================================

export function buildCopilotIntelligence(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
) {
  const snapshot = buildCopilotSnapshot(
    state,
    reference
  );

  return {
    capturedAt: reference,

    snapshot,

    attention:
      getFleetAttention(snapshot),

    mondayRecommendation:
      recommendMondayFunding(snapshot),

    financialImpact:
      calculateFinancialImpact(snapshot),
  };
}

export type CopilotIntelligence =
  ReturnType<typeof buildCopilotIntelligence>;