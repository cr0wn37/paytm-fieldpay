import {
  describe,
  expect,
  it,
} from "vitest";

import type {
  GeminiExpenseExtraction,
  VerificationContext,
  DpdpAudit,
} from "../lib/types";

import {
  verifyExpense,
  checkAmountMatch,
  checkReceiptLegibility,
  resolveVerificationBucket,
} from "../lib/verificationEngine";

import {
  computeSHA256,
  isDuplicateReceiptHash,
  isValidReceiptHash,
} from "../lib/receiptHash";

import {
  assessExpenseTax,
  calculateInclusiveGST,
  calculateTaxableAmount,
} from "../lib/taxEngine";

import { toPaise } from "../lib/utils";

// ============================================================
// Test Configuration
// ============================================================

const REFERENCE = "2026-12-16T08:45:00.000Z";

const TEST_HASH = "a".repeat(64);

const OTHER_HASH = "b".repeat(64);

function createExtraction(
  overrides: Partial<GeminiExpenseExtraction> = {}
): GeminiExpenseExtraction {
  return {
    vendorName: "MRF Tyre Zone",

    extractedAmount: 4200,

    category: "tyres_spares",

    fuelLitres: null,
    odometerReading: null,

    isGstEligible: true,

    gstin: "27AAACM3025E1Z2",
    gstAmount: 640.68,

    voiceTranscriptOriginal:
      "Peeche ka tyre replace karwaya.",

    voiceTranscriptEnglish:
      "Replaced the rear tyre.",

    legibilityScore: 96,

    aiSummary:
      "Clear tyre replacement invoice.",

    ...overrides,
  };
}

function createContext(
  overrides: Partial<VerificationContext> = {}
): VerificationContext {
  return {
    transactionId: "TEST-TXN-001",

    driverId: "DRV-003",

    merchantName: "MRF Tyre Zone",
    merchantCity: "Thane",

    walletDebitAmount: toPaise(4200),

    declaredCategory: "tyres_spares",

    transactionTime: REFERENCE,

    previousReceiptHashes: [],

    tripContext: {
      vehicleId: "VEH-003",

      vehicleClass: "BOLERO_PICKUP",
      vehicleModel: "Bolero Pickup",

      route: "Thane – Bhiwandi – Vashi",

      distanceSinceLastFillKm: null,
      previousOdometerKm: null,

      expectedCostPerKm: 950,
      peerAverageCostPerKm: 935,

      recentFuelFillCount: 2,
      recentHighFillCount: 0,

      historicalDriftPercentage: 5.2,
    },

    ...overrides,
  };
}

function createAudit(
  overrides: Partial<DpdpAudit> = {}
): DpdpAudit {
  return {
    consentGiven: true,
    consentGivenAt: REFERENCE,

    backgroundGps: false,

    txCityCheck: "Thane",

    audioProvided: true,
    audioPurgedAt: REFERENCE,

    processingSource: "LIVE_AI",

    ...overrides,
  };
}

function runVerification(
  extractionOverrides: Partial<
    GeminiExpenseExtraction
  > = {},
  contextOverrides: Partial<
    VerificationContext
  > = {},
  auditOverrides: Partial<DpdpAudit> = {}
) {
  return verifyExpense({
    extraction: createExtraction(
      extractionOverrides
    ),

    context: createContext(contextOverrides),

    receiptHash: TEST_HASH,

    dpdpAudit: createAudit(auditOverrides),

    modelUsed: "test-model",

    verifiedAt: REFERENCE,
  });
}

// ============================================================
// SHA-256 Receipt Hashing
// ============================================================

describe("SHA-256 receipt hashing", () => {
  it("generates the correct known SHA-256 hash", async () => {
    const bytes = new TextEncoder().encode("abc");

    const hash = await computeSHA256(bytes);

    expect(hash).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });

  it("generates identical hashes for identical bytes", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);

    const first = await computeSHA256(bytes);
    const second = await computeSHA256(bytes);

    expect(first).toBe(second);
  });

  it("generates different hashes for different bytes", async () => {
    const first = await computeSHA256(
      new Uint8Array([1, 2, 3])
    );

    const second = await computeSHA256(
      new Uint8Array([1, 2, 4])
    );

    expect(first).not.toBe(second);
  });

  it("detects previously submitted receipt hashes", () => {
    expect(
      isDuplicateReceiptHash(
        TEST_HASH,
        [OTHER_HASH, TEST_HASH]
      )
    ).toBe(true);
  });

  it("accepts a unique receipt hash", () => {
    expect(
      isDuplicateReceiptHash(
        TEST_HASH,
        [OTHER_HASH]
      )
    ).toBe(false);
  });

  it("rejects malformed receipt hashes", () => {
    expect(
      isValidReceiptHash("invalid-hash")
    ).toBe(false);
  });
});

// ============================================================
// Green Verification
// ============================================================

describe("Green verification", () => {
  it("auto-clears a clean GST tyre invoice", () => {
    const result = runVerification();

    expect(result.bucket).toBe("GREEN");

    expect(result.amountDifference).toBe(0);

    expect(result.duplicateDetected).toBe(false);
  });

  it("accepts a readable diesel receipt", () => {
    const result = runVerification(
      {
        category: "diesel",
        extractedAmount: 1800,
        fuelLitres: 20,
        gstin: null,
        gstAmount: null,
        isGstEligible: false,
      },
      {
        declaredCategory: "diesel",
        walletDebitAmount: toPaise(1800),
      }
    );

    expect(result.bucket).toBe("GREEN");

    expect(
      result.taxAssessment.recoverableItc
    ).toBe(0);
  });

  it("accepts an amount difference of exactly ₹50", () => {
    const check = checkAmountMatch(
      toPaise(1950),
      toPaise(2000)
    );

    expect(check.status).toBe("PASS");
  });

  it("accepts a legibility score of exactly 70", () => {
    const check = checkReceiptLegibility(70);

    expect(check.status).toBe("PASS");
  });
});

// ============================================================
// Yellow Verification
// ============================================================

describe("Yellow verification", () => {
  it("requests review for a blurry Marathi receipt", () => {
    const result = runVerification(
      {
        vendorName: "Balaji Tyre & Puncture",

        category: "repair",

        extractedAmount: 850,

        legibilityScore: 54,

        gstin: null,
        gstAmount: null,
        isGstEligible: false,

        voiceTranscriptOriginal:
          "Bhiwandi bypass pe puncture hua tha.",
      },
      {
        declaredCategory: "repair",
        walletDebitAmount: toPaise(850),
      }
    );

    expect(result.bucket).toBe("YELLOW");

    expect(result.amountDifference).toBe(0);
  });

  it("requests review when the amount is unreadable", () => {
    const result = runVerification({
      extractedAmount: null,
      legibilityScore: 85,
    });

    expect(result.bucket).toBe("YELLOW");

    expect(result.amountDifference).toBeNull();
  });

  it("requests review for a category mismatch", () => {
    const result = runVerification({
      category: "repair",
    });

    expect(result.bucket).toBe("YELLOW");
  });

  it("requests review for an unidentified category", () => {
    const result = runVerification({
      category: "other",
    });

    expect(result.bucket).toBe("YELLOW");
  });
});

// ============================================================
// Red Verification
// ============================================================

describe("Red verification", () => {
  it("flags a ₹1,400 receipt against a ₹2,000 payment", () => {
    const result = runVerification(
      {
        category: "diesel",
        extractedAmount: 1400,
        fuelLitres: 15.56,
      },
      {
        declaredCategory: "diesel",
        walletDebitAmount: toPaise(2000),
      }
    );

    expect(result.bucket).toBe("RED");

    expect(result.amountDifference).toBe(
      toPaise(600)
    );
  });

  it("flags a duplicate receipt", () => {
    const result = runVerification(
      {},
      {
        previousReceiptHashes: [TEST_HASH],
      }
    );

    expect(result.bucket).toBe("RED");

    expect(result.duplicateDetected).toBe(true);
  });

  it("flags fuel quantity above 45 litres", () => {
    const result = runVerification(
      {
        category: "diesel",
        extractedAmount: 4500,
        fuelLitres: 50,
      },
      {
        declaredCategory: "diesel",
        walletDebitAmount: toPaise(4500),
      }
    );

    expect(result.bucket).toBe("RED");

    expect(
      result.checks.some(
        (check) =>
          check.code === "FUEL_QUANTITY" &&
          check.status === "FAIL"
      )
    ).toBe(true);
  });

  it("flags excessive route-level fuel spending", () => {
    const context = createContext();

    const result = runVerification(
      {
        category: "diesel",
        extractedAmount: 3000,
        fuelLitres: 33.33,
      },
      {
        declaredCategory: "diesel",
        walletDebitAmount: toPaise(3000),

        tripContext: {
          ...context.tripContext,
          distanceSinceLastFillKm: 150,
        },
      }
    );

    expect(result.bucket).toBe("RED");

    expect(
      result.checks.some(
        (check) =>
          check.code === "CORRIDOR_BASELINE" &&
          check.status === "FAIL"
      )
    ).toBe(true);
  });

  it("prioritizes duplicate detection over blurry evidence", () => {
    const result = runVerification(
      {
        legibilityScore: 30,
      },
      {
        previousReceiptHashes: [TEST_HASH],
      }
    );

    expect(result.bucket).toBe("RED");
  });

  it("prioritizes Red over Yellow", () => {
    const bucket = resolveVerificationBucket([
      {
        code: "RECEIPT_LEGIBILITY",
        label: "Receipt clarity",
        status: "WARNING",
        description: "Blurry receipt.",
      },
      {
        code: "AMOUNT_MATCH",
        label: "Amount",
        status: "FAIL",
        description: "Amount mismatch.",
      },
    ]);

    expect(bucket).toBe("RED");
  });
});

// ============================================================
// GST Engine
// ============================================================

describe("GST classification", () => {
  it("calculates inclusive GST correctly", () => {
    expect(
      calculateInclusiveGST(toPaise(4200), 18)
    ).toBe(toPaise(640.68));
  });

  it("calculates taxable invoice value", () => {
    expect(
      calculateTaxableAmount(
        toPaise(4200),
        toPaise(640.68)
      )
    ).toBe(toPaise(3559.32));
  });

  it("identifies potential ITC on a complete invoice", () => {
    const assessment = assessExpenseTax(
      "tyres_spares",
      toPaise(4200),
      createExtraction()
    );

    expect(assessment.classification).toBe(
      "GST_ELIGIBLE"
    );

    expect(assessment.recoverableItc).toBe(
      toPaise(640.68)
    );
  });

  it("overrides incorrect AI tax eligibility for diesel", () => {
    const assessment = assessExpenseTax(
      "diesel",
      toPaise(4200),
      createExtraction({
        category: "diesel",

        isGstEligible: true,
        gstAmount: 640.68,
      })
    );

    expect(assessment.classification).toBe(
      "NON_GST"
    );

    expect(assessment.recoverableItc).toBe(0);
    expect(assessment.gstAmount).toBe(0);
  });

  it("prevents ITC on bhatta", () => {
    const assessment = assessExpenseTax(
      "bhatta",
      toPaise(350),
      createExtraction({
        category: "bhatta",
        extractedAmount: 350,
        isGstEligible: true,
        gstAmount: 50,
      })
    );

    expect(assessment.recoverableItc).toBe(0);
  });

  it("rejects an incorrectly formatted GSTIN", () => {
    const assessment = assessExpenseTax(
      "tyres_spares",
      toPaise(4200),
      createExtraction({
        gstin: "INVALID-GSTIN",
      })
    );

    expect(assessment.classification).toBe(
      "GST_REVIEW"
    );

    expect(assessment.recoverableItc).toBe(0);
  });

  it("withholds ITC when invoice and debit differ", () => {
    const assessment = assessExpenseTax(
      "tyres_spares",
      toPaise(4200),
      createExtraction({
        extractedAmount: 3500,
      })
    );

    expect(assessment.classification).toBe(
      "GST_REVIEW"
    );
  });
});

// ============================================================
// Privacy & Input Validation
// ============================================================

describe("Privacy and AI input validation", () => {
  it("rejects verification without consent", () => {
    expect(() =>
      runVerification(
        {},
        {},
        { consentGiven: false }
      )
    ).toThrow();
  });

  it("rejects missing audio disposal confirmation", () => {
    expect(() =>
      runVerification(
        {},
        {},
        {
          audioProvided: true,
          audioPurgedAt: null,
        }
      )
    ).toThrow();
  });

  it("accepts text-only evidence without audio", () => {
    const result = runVerification(
      {},
      {},
      {
        audioProvided: false,
        audioPurgedAt: null,
      }
    );

    expect(result.bucket).toBe("GREEN");
  });

  it("rejects invalid AI legibility scores", () => {
    expect(() =>
      runVerification({
        legibilityScore: 150,
      })
    ).toThrow();
  });

  it("rejects negative extracted amounts", () => {
    expect(() =>
      runVerification({
        extractedAmount: -500,
      })
    ).toThrow();
  });
});