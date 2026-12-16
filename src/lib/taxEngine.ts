import type {
  ExpenseCategory,
  GeminiExpenseExtraction,
  TaxAssessment,
  TaxSummary,
  Transaction,
  Money,
} from "./types";

import {
  NON_GST_CATEGORIES,
  GST_REVIEW_CATEGORIES,
} from "./constants";

import {
  isValidGSTINFormat,
  normalizeGSTIN,
  isValidMoney,
  toPaise,
  sumMoney,
} from "./utils";

// ============================================================
// GST Category Classification
// ============================================================

export function isNonGstCategory(
  category: ExpenseCategory
): boolean {
  return NON_GST_CATEGORIES.includes(category);
}

export function requiresGstReview(
  category: ExpenseCategory
): boolean {
  return GST_REVIEW_CATEGORIES.includes(category);
}

// ============================================================
// GST-Inclusive Amount Calculation
// ============================================================

export function calculateInclusiveGST(
  totalAmount: Money,
  gstRate: number
): Money {
  if (!isValidMoney(totalAmount)) {
    throw new Error("Invalid invoice amount.");
  }

  if (
    !Number.isFinite(gstRate) ||
    gstRate < 0 ||
    gstRate > 100
  ) {
    throw new Error("Invalid GST rate.");
  }

  const rateBasisPoints = Math.round(
    gstRate * 100
  );

  const denominator = 10000 + rateBasisPoints;

  const numerator =
    totalAmount * rateBasisPoints;

  if (!Number.isSafeInteger(numerator)) {
    throw new Error(
      "Tax calculation exceeds safe integer range."
    );
  }

  return Math.round(numerator / denominator);
}

// ============================================================
// Taxable Amount Calculation
// ============================================================

export function calculateTaxableAmount(
  totalAmount: Money,
  gstAmount: Money
): Money {
  if (
    !isValidMoney(totalAmount) ||
    !isValidMoney(gstAmount)
  ) {
    throw new Error("Invalid tax calculation values.");
  }

  if (gstAmount > totalAmount) {
    throw new Error(
      "GST cannot exceed the invoice amount."
    );
  }

  return totalAmount - gstAmount;
}

// ============================================================
// GST Rate Estimation From Extracted Invoice
// ============================================================

export function calculateEffectiveGstRate(
  totalAmount: Money,
  gstAmount: Money
): number | null {
  if (
    !isValidMoney(totalAmount) ||
    !isValidMoney(gstAmount) ||
    gstAmount <= 0 ||
    gstAmount >= totalAmount
  ) {
    return null;
  }

  const taxableAmount =
    totalAmount - gstAmount;

  return Number(
    ((gstAmount / taxableAmount) * 100).toFixed(2)
  );
}

// ============================================================
// Non-GST Assessment
// ============================================================

function createNonGstAssessment(
  reason: string
): TaxAssessment {
  return {
    classification: "NON_GST",

    gstin: null,
    gstinFormatValid: false,

    taxableAmount: 0,
    gstAmount: 0,
    recoverableItc: 0,

    reason,
  };
}

// ============================================================
// Manual GST Review Assessment
// ============================================================

function createReviewAssessment(
  reason: string,
  gstin: string | null = null
): TaxAssessment {
  return {
    classification: "GST_REVIEW",

    gstin,

    gstinFormatValid:
      isValidGSTINFormat(gstin),

    taxableAmount: 0,
    gstAmount: 0,
    recoverableItc: 0,

    reason,
  };
}

// ============================================================
// Main GST Verification Engine
// ============================================================

export function assessExpenseTax(
  declaredCategory: ExpenseCategory,
  walletDebitAmount: Money,
  extraction: GeminiExpenseExtraction
): TaxAssessment {
  if (
    !isValidMoney(walletDebitAmount) ||
    walletDebitAmount <= 0
  ) {
    throw new Error("Invalid wallet debit amount.");
  }

  // ----------------------------------------------------------
  // Enforce FieldPay Non-Credit Categories
  // ----------------------------------------------------------

  if (
    declaredCategory === "diesel" ||
    extraction.category === "diesel"
  ) {
    return createNonGstAssessment(
      "Diesel expense. No GST credit assigned."
    );
  }

  if (
    declaredCategory === "bhatta" ||
    extraction.category === "bhatta"
  ) {
    return createNonGstAssessment(
      "Driver bhatta. No input tax credit assigned under the demo policy."
    );
  }

  // ----------------------------------------------------------
  // Normalize GSTIN
  // ----------------------------------------------------------

  const gstin = extraction.gstin
    ? normalizeGSTIN(extraction.gstin)
    : null;

  // ----------------------------------------------------------
  // Category Consistency
  // ----------------------------------------------------------

  if (extraction.category === "other") {
    return createReviewAssessment(
      "Expense category could not be identified.",
      gstin
    );
  }

  if (declaredCategory !== extraction.category) {
    return createReviewAssessment(
      "Declared category differs from the receipt category.",
      gstin
    );
  }

  // ----------------------------------------------------------
  // Validate Invoice Total
  // ----------------------------------------------------------

  if (
    extraction.extractedAmount === null ||
    !Number.isFinite(extraction.extractedAmount) ||
    extraction.extractedAmount <= 0
  ) {
    return createReviewAssessment(
      "Invoice total is missing or unreadable.",
      gstin
    );
  }

  const invoiceAmount = toPaise(
    extraction.extractedAmount
  );

  if (invoiceAmount !== walletDebitAmount) {
    return createReviewAssessment(
      "Invoice total differs from the wallet payment. Review before claiming credit.",
      gstin
    );
  }

  // ----------------------------------------------------------
  // Validate GSTIN Format
  // ----------------------------------------------------------

  if (!gstin) {
    return createReviewAssessment(
      "No GSTIN was detected on the receipt."
    );
  }

  if (!isValidGSTINFormat(gstin)) {
    return createReviewAssessment(
      "GSTIN format is invalid. Check the original invoice.",
      gstin
    );
  }

  // ----------------------------------------------------------
  // Validate Extracted GST Amount
  // ----------------------------------------------------------

  if (
    extraction.gstAmount === null ||
    !Number.isFinite(extraction.gstAmount) ||
    extraction.gstAmount <= 0
  ) {
    return createReviewAssessment(
      "GST amount is missing or unreadable.",
      gstin
    );
  }

  const gstAmount = toPaise(
    extraction.gstAmount
  );

  if (gstAmount >= invoiceAmount) {
    return createReviewAssessment(
      "Extracted GST amount is inconsistent with the invoice total.",
      gstin
    );
  }

  // ----------------------------------------------------------
  // Deterministic Tax Calculations
  // ----------------------------------------------------------

  const taxableAmount = calculateTaxableAmount(
    invoiceAmount,
    gstAmount
  );

  const effectiveRate = calculateEffectiveGstRate(
    invoiceAmount,
    gstAmount
  );

  if (
    effectiveRate === null ||
    effectiveRate > 100
  ) {
    return createReviewAssessment(
      "Extracted tax values require manual verification.",
      gstin
    );
  }

  if (!extraction.isGstEligible) {
    return createReviewAssessment(
      "Invoice requires additional tax eligibility review.",
      gstin
    );
  }

  return {
    classification: "GST_ELIGIBLE",

    gstin,
    gstinFormatValid: true,

    taxableAmount,
    gstAmount,

    recoverableItc: gstAmount,

    reason:
      "GST invoice details identified. Potential input tax credit is subject to final accounting verification.",
  };
}

// ============================================================
// Accounting Clearance
// ============================================================

export function isClearedForAccounting(
  transaction: Transaction
): boolean {
  if (
    transaction.status !== "VERIFIED" ||
    !transaction.verification
  ) {
    return false;
  }

  return (
    transaction.ownerResolution === "AUTO_CLEARED" ||
    transaction.ownerResolution === "APPROVED" ||
    transaction.ownerResolution === "GRACE_PASSED" ||
    transaction.ownerResolution === "OVERRIDDEN"
  );
}

// ============================================================
// Eligible ITC Per Transaction
// ============================================================

export function getTransactionITC(
  transaction: Transaction
): Money {
  if (!isClearedForAccounting(transaction)) {
    return 0;
  }

  if (isNonGstCategory(transaction.category)) {
    return 0;
  }

  const assessment =
    transaction.verification?.taxAssessment;

  if (
    !assessment ||
    assessment.classification !== "GST_ELIGIBLE" ||
    !assessment.gstinFormatValid ||
    !isValidGSTINFormat(assessment.gstin)
  ) {
    return 0;
  }

  if (
    !isValidMoney(assessment.recoverableItc) ||
    assessment.recoverableItc >
      assessment.gstAmount ||
    assessment.recoverableItc >
      transaction.amount
  ) {
    return 0;
  }

  return assessment.recoverableItc;
}

// ============================================================
// GST Dashboard Summary
// ============================================================

export function calculateTaxSummary(
  transactions: Transaction[]
): TaxSummary {
  const verifiedTransactions = transactions.filter(
    (transaction) =>
      transaction.status === "VERIFIED" &&
      transaction.verification !== null
  );

  const nonGstTransactions =
    verifiedTransactions.filter(
      (transaction) =>
        transaction.verification?.taxAssessment
          .classification === "NON_GST"
    );

  const gstEligibleTransactions =
    verifiedTransactions.filter(
      (transaction) =>
        transaction.verification?.taxAssessment
          .classification === "GST_ELIGIBLE" &&
        isClearedForAccounting(transaction)
    );

  const gstReviewTransactions =
    verifiedTransactions.filter(
      (transaction) => {
        const classification =
          transaction.verification?.taxAssessment
            .classification;

        return (
          classification === "GST_REVIEW" ||
          (
            classification === "GST_ELIGIBLE" &&
            !isClearedForAccounting(transaction)
          )
        );
      }
    );

  return {
    nonGstSpend: sumMoney(
      nonGstTransactions.map(
        (transaction) => transaction.amount
      )
    ),

    nonGstCount: nonGstTransactions.length,

    gstEligibleSpend: sumMoney(
      gstEligibleTransactions.map(
        (transaction) => transaction.amount
      )
    ),

    gstEligibleCount:
      gstEligibleTransactions.length,

    gstReviewSpend: sumMoney(
      gstReviewTransactions.map(
        (transaction) => transaction.amount
      )
    ),

    gstReviewCount: gstReviewTransactions.length,

    potentialRecoverableItc: sumMoney(
      gstEligibleTransactions.map(
        (transaction) =>
          getTransactionITC(transaction)
      )
    ),
  };
}

// ============================================================
// Driver-Specific Tax Summary
// ============================================================

export function calculateDriverTaxSummary(
  transactions: Transaction[],
  driverId: string
): TaxSummary {
  return calculateTaxSummary(
    transactions.filter(
      (transaction) =>
        transaction.driverId === driverId
    )
  );
}