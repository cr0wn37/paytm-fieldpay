import type {
  GeminiExpenseExtraction,
  VerificationContext,
  VerificationResult,
  VerificationCheck,
  VerificationBucket,
  DpdpAudit,
  ISODateTime,
  TaxAssessment,
  Money,
} from "./types";

import {
  VERIFICATION_RULES,
  CATEGORY_LABELS,
} from "./constants";

import {
  toPaise,
  formatCurrency,
  formatPercentage,
  calculateDrift,
  isValidMoney,
  nowISO,
} from "./utils";

import {
  isDuplicateReceiptHash,
  isValidReceiptHash,
} from "./receiptHash";

import { assessExpenseTax } from "./taxEngine";

// ============================================================
// Verification Input
// ============================================================

export interface ExpenseVerificationInput {
  extraction: GeminiExpenseExtraction;

  context: VerificationContext;

  receiptHash: string;

  dpdpAudit: DpdpAudit;

  modelUsed: string;

  verifiedAt?: ISODateTime;
}

// ============================================================
// Amount Verification
// ============================================================

export function checkAmountMatch(
  extractedAmount: Money | null,
  walletDebitAmount: Money
): VerificationCheck {
  if (extractedAmount === null) {
    return {
      code: "AMOUNT_MATCH",
      label: "Receipt amount",
      status: "WARNING",
      description:
        "The receipt total could not be read confidently.",
    };
  }

  const difference = Math.abs(
    extractedAmount - walletDebitAmount
  );

  if (
    difference >
    VERIFICATION_RULES.AMOUNT_MISMATCH_TOLERANCE
  ) {
    return {
      code: "AMOUNT_MATCH",
      label: "Receipt amount",
      status: "FAIL",

      description:
        `Receipt amount ${formatCurrency(
          extractedAmount
        )} differs from wallet debit ${formatCurrency(
          walletDebitAmount
        )} by ${formatCurrency(difference)}.`,
    };
  }

  return {
    code: "AMOUNT_MATCH",
    label: "Receipt amount",
    status: "PASS",

    description:
      difference === 0
        ? `Receipt and wallet payment match at ${formatCurrency(
            walletDebitAmount
          )}.`
        : `Difference of ${formatCurrency(
            difference
          )} is within the configured tolerance.`,
  };
}

// ============================================================
// Duplicate Receipt Verification
// ============================================================

export function checkDuplicateReceipt(
  receiptHash: string,
  previousHashes: string[]
): VerificationCheck {
  const duplicate = isDuplicateReceiptHash(
    receiptHash,
    previousHashes
  );

  return {
    code: "DUPLICATE_RECEIPT",
    label: "Duplicate receipt",

    status: duplicate ? "FAIL" : "PASS",

    description: duplicate
      ? "Duplicate receipt image detected (SHA-256 match)."
      : "No identical receipt image found in previous transactions.",
  };
}

// ============================================================
// Receipt Legibility
// ============================================================

export function checkReceiptLegibility(
  score: number
): VerificationCheck {
  const lowConfidence =
    score < VERIFICATION_RULES.MIN_LEGIBILITY_SCORE;

  return {
    code: "RECEIPT_LEGIBILITY",
    label: "Receipt clarity",

    status: lowConfidence ? "WARNING" : "PASS",

    description: lowConfidence
      ? `Receipt clarity is ${score}/100. A quick visual check is recommended.`
      : `Receipt clarity is ${score}/100. Key details are readable.`,
  };
}

// ============================================================
// AI Category Cross-Check
// ============================================================

export function checkExpenseCategory(
  extraction: GeminiExpenseExtraction,
  context: VerificationContext
): VerificationCheck {
  const declaredCategory =
    CATEGORY_LABELS[context.declaredCategory];

  if (extraction.category === "other") {
    return {
      code: "CATEGORY_MATCH",
      label: "Expense category",
      status: "WARNING",

      description:
        "The receipt category could not be confidently identified.",
    };
  }

  const extractedCategory =
    CATEGORY_LABELS[extraction.category];

  if (
    extraction.category !==
    context.declaredCategory
  ) {
    return {
      code: "CATEGORY_MATCH",
      label: "Expense category",
      status: "WARNING",

      description:
        `Driver selected ${declaredCategory}, while the receipt appears to show ${extractedCategory}.`,
    };
  }

  return {
    code: "CATEGORY_MATCH",
    label: "Expense category",
    status: "PASS",

    description:
      `Receipt evidence matches the declared ${declaredCategory} expense.`,
  };
}

// ============================================================
// Fuel Quantity Verification
// ============================================================

export function checkFuelQuantity(
  extraction: GeminiExpenseExtraction,
  context: VerificationContext
): VerificationCheck {
  const isDiesel =
    context.declaredCategory === "diesel" ||
    extraction.category === "diesel";

  if (!isDiesel) {
    return {
      code: "FUEL_QUANTITY",
      label: "Fuel quantity",
      status: "NOT_APPLICABLE",
      description: "Not a fuel expense.",
    };
  }

  if (extraction.fuelLitres === null) {
    return {
      code: "FUEL_QUANTITY",
      label: "Fuel quantity",
      status: "INSUFFICIENT_DATA",
      description:
        "Fuel quantity is unavailable on the receipt.",
    };
  }

  if (
    extraction.fuelLitres >
    VERIFICATION_RULES.MAX_FUEL_LITRES
  ) {
    return {
      code: "FUEL_QUANTITY",
      label: "Fuel quantity",
      status: "FAIL",

      description:
        `${extraction.fuelLitres} litres exceeds the configured ${VERIFICATION_RULES.MAX_FUEL_LITRES} litre review threshold.`,
    };
  }

  return {
    code: "FUEL_QUANTITY",
    label: "Fuel quantity",
    status: "PASS",

    description:
      `${extraction.fuelLitres} litres is within the configured fuel quantity threshold.`,
  };
}

// ============================================================
// Corridor Fuel Cost Verification
// ============================================================

export function checkCorridorBaseline(
  extraction: GeminiExpenseExtraction,
  context: VerificationContext
): VerificationCheck {
  if (
    context.declaredCategory !== "diesel"
  ) {
    return {
      code: "CORRIDOR_BASELINE",
      label: "Route fuel cost",
      status: "NOT_APPLICABLE",
      description: "Not a diesel transaction.",
    };
  }

  const trip = context.tripContext;

  let distance = trip.distanceSinceLastFillKm;

  if (
    distance === null &&
    extraction.odometerReading !== null &&
    trip.previousOdometerKm !== null
  ) {
    distance =
      extraction.odometerReading -
      trip.previousOdometerKm;
  }

  if (
    distance === null ||
    !Number.isFinite(distance)
  ) {
    return {
      code: "CORRIDOR_BASELINE",
      label: "Route fuel cost",
      status: "INSUFFICIENT_DATA",

      description:
        "A previous and current odometer reading are needed for this comparison.",
    };
  }

  if (distance <= 0) {
    return {
      code: "CORRIDOR_BASELINE",
      label: "Route fuel cost",
      status: "WARNING",

      description:
        "The odometer reading needs confirmation.",
    };
  }

  const baseline =
    trip.peerAverageCostPerKm ??
    trip.expectedCostPerKm;

  const actualCostPerKm = Math.round(
    context.walletDebitAmount / distance
  );

  const drift = calculateDrift(
    actualCostPerKm,
    baseline
  );

  if (drift === null) {
    return {
      code: "CORRIDOR_BASELINE",
      label: "Route fuel cost",
      status: "INSUFFICIENT_DATA",

      description:
        "No reliable fuel baseline is available.",
    };
  }

  if (
    drift >
    VERIFICATION_RULES.FUEL_DRIFT_THRESHOLD_PERCENT
  ) {
    return {
      code: "CORRIDOR_BASELINE",
      label: "Route fuel cost",
      status: "FAIL",

      description:
        `Fuel spending is ${formatCurrency(
          actualCostPerKm,
          true
        )}/km against ${formatCurrency(
          baseline,
          true
        )}/km expected. This is ${formatPercentage(
          drift
        )} above the baseline.`,
    };
  }

  return {
    code: "CORRIDOR_BASELINE",
    label: "Route fuel cost",
    status: "PASS",

    description:
      `Fuel spending of ${formatCurrency(
        actualCostPerKm,
        true
      )}/km is within the configured route tolerance.`,
  };
}

// ============================================================
// Multi-Trip Fuel Anomaly Detection
// ============================================================

export function checkMultiTripDrift(
  context: VerificationContext,
  currentFillAbnormal: boolean
): VerificationCheck {
  if (context.declaredCategory !== "diesel") {
    return {
      code: "MULTI_TRIP_DRIFT",
      label: "Multi-trip fuel pattern",
      status: "NOT_APPLICABLE",
      description: "Not a diesel transaction.",
    };
  }

  const trip = context.tripContext;

  const historicalDrift =
    trip.historicalDriftPercentage;

  const abnormalFillCount =
    trip.recentHighFillCount +
    (currentFillAbnormal ? 1 : 0);

  if (
    historicalDrift === null
  ) {
    return {
      code: "MULTI_TRIP_DRIFT",
      label: "Multi-trip fuel pattern",
      status: "INSUFFICIENT_DATA",

      description:
        "Additional trip history is required.",
    };
  }

  const elevatedHistoricalSpend =
    historicalDrift >
    VERIFICATION_RULES.FUEL_DRIFT_THRESHOLD_PERCENT;

  const repeatedHighFills =
    abnormalFillCount >=
    VERIFICATION_RULES.HIGH_FILL_COUNT_THRESHOLD;

  if (
    elevatedHistoricalSpend &&
    repeatedHighFills
  ) {
    return {
      code: "MULTI_TRIP_DRIFT",
      label: "Multi-trip fuel pattern",
      status: "FAIL",

      description:
        `${abnormalFillCount} abnormal fills detected within ${VERIFICATION_RULES.RECENT_FILL_WINDOW_DAYS} days. Historical fuel spending is ${formatPercentage(
          historicalDrift
        )} above baseline.`,
    };
  }

  if (
    elevatedHistoricalSpend &&
    currentFillAbnormal
  ) {
    return {
      code: "MULTI_TRIP_DRIFT",
      label: "Multi-trip fuel pattern",
      status: "FAIL",

      description:
        `This abnormal fill follows a ${formatPercentage(
          historicalDrift
        )} increase against the 30-day fuel baseline.`,
    };
  }

  if (elevatedHistoricalSpend) {
    return {
      code: "MULTI_TRIP_DRIFT",
      label: "Multi-trip fuel pattern",
      status: "INSUFFICIENT_DATA",

      description:
        `Historical fuel drift is ${formatPercentage(
          historicalDrift,
          1,
          true
        )}. This receipt alone does not establish an additional anomaly.`,
    };
  }

  return {
    code: "MULTI_TRIP_DRIFT",
    label: "Multi-trip fuel pattern",
    status: "PASS",

    description:
      "No abnormal historical fuel spending pattern detected.",
  };
}

// ============================================================
// GST Verification
// ============================================================

export function checkGSTDetails(
  assessment: TaxAssessment
): VerificationCheck {
  if (assessment.classification === "NON_GST") {
    return {
      code: "GSTIN_VALIDATION",
      label: "GST classification",
      status: "NOT_APPLICABLE",
      description: assessment.reason,
    };
  }

  if (
    assessment.classification === "GST_REVIEW"
  ) {
    return {
      code: "GSTIN_VALIDATION",
      label: "GST classification",
      status: "INSUFFICIENT_DATA",
      description: assessment.reason,
    };
  }

  return {
    code: "GSTIN_VALIDATION",
    label: "GST classification",
    status: "PASS",

    description:
      `GSTIN format validated. Potential ITC of ${formatCurrency(
        assessment.recoverableItc,
        true
      )} identified.`,
  };
}

// ============================================================
// Consent Verification
// ============================================================

export function checkConsent(
  audit: DpdpAudit
): VerificationCheck {
  if (!audit.consentGiven) {
    throw new Error(
      "Driver consent is required before verification."
    );
  }

  if (audit.audioProvided && !audit.audioPurgedAt) {
    throw new Error(
      "Audio disposal has not been recorded."
    );
  }

  return {
    code: "CONSENT_CHECK",
    label: "Privacy & consent",
    status: "PASS",

    description: audit.audioProvided
      ? "Consent recorded. Application audio discarded after transcription. No background GPS."
      : "Consent recorded. No audio submitted. No background GPS.",
  };
}

// ============================================================
// Final Triage Decision
// Red takes priority over Yellow and Green.
// ============================================================

export function resolveVerificationBucket(
  checks: VerificationCheck[]
): VerificationBucket {
  if (
    checks.some(
      (check) => check.status === "FAIL"
    )
  ) {
    return "RED";
  }

  if (
    checks.some(
      (check) => check.status === "WARNING"
    )
  ) {
    return "YELLOW";
  }

  return "GREEN";
}

// ============================================================
// Owner-Friendly Explanation
// ============================================================

export function buildVerificationSummary(
  bucket: VerificationBucket,
  checks: VerificationCheck[]
): string {
  const failedChecks = checks.filter(
    (check) => check.status === "FAIL"
  );

  const warningChecks = checks.filter(
    (check) => check.status === "WARNING"
  );

  if (bucket === "RED") {
    return (
      failedChecks[0]?.description ??
      "Expense requires owner review."
    );
  }

  if (bucket === "YELLOW") {
    const amountMatches = checks.some(
      (check) =>
        check.code === "AMOUNT_MATCH" &&
        check.status === "PASS"
    );

    const blurryReceipt = warningChecks.some(
      (check) =>
        check.code === "RECEIPT_LEGIBILITY"
    );

    if (amountMatches && blurryReceipt) {
      return (
        "Payment amount matches. The receipt is slightly unclear. " +
        "Review the photo or issue a Grace Pass."
      );
    }

    return (
      warningChecks[0]?.description ??
      "A quick check is recommended."
    );
  }

  return "Verified match — auto-cleared to Tally ledger.";
}

// ============================================================
// Main AI-Assisted Verification Engine
// ============================================================

export function verifyExpense(
  input: ExpenseVerificationInput
): VerificationResult {
  const {
    extraction,
    context,
    receiptHash,
    dpdpAudit,
    modelUsed,
    verifiedAt = nowISO(),
  } = input;

  // ----------------------------------------------------------
  // Validate Required Inputs
  // ----------------------------------------------------------

  if (!isValidReceiptHash(receiptHash)) {
    throw new Error("Invalid receipt fingerprint.");
  }

  if (
    !isValidMoney(context.walletDebitAmount) ||
    context.walletDebitAmount <= 0
  ) {
    throw new Error("Invalid wallet debit amount.");
  }

  if (!modelUsed.trim()) {
    throw new Error(
      "AI extraction model information is missing."
    );
  }

  if (
    !Number.isFinite(extraction.legibilityScore) ||
    extraction.legibilityScore < 0 ||
    extraction.legibilityScore > 100
  ) {
    throw new Error(
      "Invalid receipt legibility score."
    );
  }

  if (
    extraction.extractedAmount !== null &&
    (
      !Number.isFinite(extraction.extractedAmount) ||
      extraction.extractedAmount <= 0
    )
  ) {
    throw new Error(
      "Invalid extracted receipt amount."
    );
  }

  if (
    extraction.fuelLitres !== null &&
    (
      !Number.isFinite(extraction.fuelLitres) ||
      extraction.fuelLitres <= 0
    )
  ) {
    throw new Error("Invalid fuel quantity.");
  }

  // ----------------------------------------------------------
  // Convert AI-Extracted Rupees Into Integer Paise
  // ----------------------------------------------------------

  const extractedAmountPaise =
    extraction.extractedAmount === null
      ? null
      : toPaise(extraction.extractedAmount);

  const amountDifference =
    extractedAmountPaise === null
      ? null
      : Math.abs(
          extractedAmountPaise -
            context.walletDebitAmount
        );

  // ----------------------------------------------------------
  // Run Deterministic Financial Checks
  // ----------------------------------------------------------

  const amountCheck = checkAmountMatch(
    extractedAmountPaise,
    context.walletDebitAmount
  );

  const duplicateCheck = checkDuplicateReceipt(
    receiptHash,
    context.previousReceiptHashes
  );

  const legibilityCheck = checkReceiptLegibility(
    extraction.legibilityScore
  );

  const categoryCheck = checkExpenseCategory(
    extraction,
    context
  );

  const fuelQuantityCheck = checkFuelQuantity(
    extraction,
    context
  );

  const corridorCheck = checkCorridorBaseline(
    extraction,
    context
  );

  const currentFillAbnormal =
    fuelQuantityCheck.status === "FAIL" ||
    corridorCheck.status === "FAIL";

  const driftCheck = checkMultiTripDrift(
    context,
    currentFillAbnormal
  );

  const taxAssessment = assessExpenseTax(
    context.declaredCategory,
    context.walletDebitAmount,
    extraction
  );

  const gstCheck = checkGSTDetails(
    taxAssessment
  );

  const consentCheck = checkConsent(
    dpdpAudit
  );

  // ----------------------------------------------------------
  // Assemble Verification Breakdown
  // ----------------------------------------------------------

  const checks: VerificationCheck[] = [
    duplicateCheck,
    amountCheck,
    categoryCheck,
    legibilityCheck,
    fuelQuantityCheck,
    corridorCheck,
    driftCheck,
    gstCheck,
    consentCheck,
  ];

  const bucket = resolveVerificationBucket(
    checks
  );

  const summary = buildVerificationSummary(
    bucket,
    checks
  );

  const reasons = checks
    .filter(
      (check) =>
        check.status === "FAIL" ||
        check.status === "WARNING"
    )
    .map((check) => check.description);

  // ----------------------------------------------------------
  // Enforce Non-GST Overrides
  // ----------------------------------------------------------

  const normalizedExtraction: GeminiExpenseExtraction = {
    ...extraction,

    isGstEligible:
      taxAssessment.classification === "GST_ELIGIBLE",

    gstAmount:
      taxAssessment.classification === "NON_GST"
        ? 0
        : extraction.gstAmount,

    gstin:
      taxAssessment.classification === "NON_GST"
        ? null
        : extraction.gstin,
  };

  // ----------------------------------------------------------
  // Return Final Verification Result
  // ----------------------------------------------------------

  return {
    bucket,

    summary,

    reasons:
      reasons.length > 0
        ? reasons
        : ["All required verification checks passed."],

    extraction: normalizedExtraction,

    extractedAmountPaise,
    amountDifference,

    duplicateDetected:
      duplicateCheck.status === "FAIL",

    receiptHash,

    checks,

    taxAssessment,

    dpdpAudit,

    modelUsed,
    verifiedAt,
  };
}