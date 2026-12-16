import type {
  Transaction,
  VerificationBucket,
  VerificationCheck,
  ExpenseCategory,
  PaymentRail,
  TaxAssessment,
  ISODateTime,
  Driver,
  Vehicle,
  TripRecord,
} from "./types";

import {
  VERIFICATION_RULES,
  NON_GST_CATEGORIES,
} from "./constants";

import {
  toPaise,
  toRupees,
  addDays,
  addHours,
  getISTDate,
  createISTDateTime,
  isValidGSTINFormat,
  formatCurrency,
  calculateDrift,
  nowISO,
} from "./utils";

// ============================================================
// Seed Transaction Configuration
// ============================================================

interface SeedTransactionConfig {
  id: string;
  driverId: string;

  merchantName: string;
  merchantCity: string;

  category: ExpenseCategory;
  paymentRail: PaymentRail;

  amount: number;
  extractedAmount: number | null;

  daysAgo: number;
  time: string;

  legibilityScore: number;

  gstin?: string;
  gstAmount?: number;

  fuelLitres?: number;

  voiceOriginal: string;
  voiceEnglish: string;

  aiSummary: string;

  receiptReference: string;

  duplicate?: boolean;
  fuelDrift?: boolean;
}

// ============================================================
// 12 Seeded Transactions
// ============================================================

const SEED_TRANSACTIONS: SeedTransactionConfig[] = [
  // ----------------------------------------------------------
  // GREEN 01 — Diesel
  // ----------------------------------------------------------

  {
    id: "TXN-1001",
    driverId: "DRV-002",

    merchantName: "HPCL Bhiwandi",
    merchantCity: "Bhiwandi",

    category: "diesel",
    paymentRail: "RUPAY_CARD",

    amount: 3150,
    extractedAmount: 3150,

    daysAgo: 8,
    time: "10:24",

    legibilityScore: 98,
    fuelLitres: 35,

    voiceOriginal:
      "Bhiwandi delivery ke baad diesel bharwaya, 35 litre.",

    voiceEnglish:
      "Filled 35 litres of diesel after the Bhiwandi delivery.",

    aiSummary:
      "Printed fuel receipt confirms 35 litres of diesel for ₹3,150.",

    receiptReference: "HPCL-BHW-839201",
  },

  // ----------------------------------------------------------
  // GREEN 02 — GST Tyre Invoice
  // ----------------------------------------------------------

  {
    id: "TXN-1002",
    driverId: "DRV-005",

    merchantName: "MRF Tyre Zone",
    merchantCity: "Thane",

    category: "tyres_spares",
    paymentRail: "RUPAY_CARD",

    amount: 4200,
    extractedAmount: 4200,

    daysAgo: 11,
    time: "14:32",

    legibilityScore: 97,

    gstin: "27AAACM3025E1Z2",
    gstAmount: 640.68,

    voiceOriginal:
      "Peeche ka tyre replace karwaya hai, GST bill bhi mila.",

    voiceEnglish:
      "Replaced the rear tyre and received a GST invoice.",

    aiSummary:
      "Tyre replacement invoice matches the payment and includes GST details.",

    receiptReference: "MRF-THN-10294",
  },

  // ----------------------------------------------------------
  // GREEN 03 — Diesel
  // ----------------------------------------------------------

  {
    id: "TXN-1003",
    driverId: "DRV-004",

    merchantName: "Bharat Petroleum Vashi",
    merchantCity: "Vashi",

    category: "diesel",
    paymentRail: "RUPAY_CARD",

    amount: 2800,
    extractedAmount: 2800,

    daysAgo: 5,
    time: "09:18",

    legibilityScore: 96,
    fuelLitres: 31.11,

    voiceOriginal:
      "Vashi naka pe delivery se pehle diesel bharwaya.",

    voiceEnglish:
      "Filled diesel near Vashi before starting deliveries.",

    aiSummary:
      "Fuel receipt amount matches the wallet debit.",

    receiptReference: "BPCL-VSH-55281",
  },

  // ----------------------------------------------------------
  // GREEN 04 — GST Spare Parts
  // ----------------------------------------------------------

  {
    id: "TXN-1004",
    driverId: "DRV-004",

    merchantName: "Shree Sai Auto Spares",
    merchantCity: "Thane",

    category: "tyres_spares",
    paymentRail: "RUPAY_CARD",

    amount: 2450,
    extractedAmount: 2450,

    daysAgo: 6,
    time: "16:45",

    legibilityScore: 94,

    gstin: "27BBFPS8912D1Z8",
    gstAmount: 373.73,

    voiceOriginal:
      "Brake pads aur air filter kharida hai.",

    voiceEnglish:
      "Purchased brake pads and an air filter.",

    aiSummary:
      "Spare parts invoice matches the payment and lists GST separately.",

    receiptReference: "SSA-THN-18742",
  },

  // ----------------------------------------------------------
  // GREEN 05 — Driver Bhatta
  // ----------------------------------------------------------

  {
    id: "TXN-1005",
    driverId: "DRV-001",

    merchantName: "Sai Prasad Bhojanalaya",
    merchantCity: "Bhiwandi",

    category: "bhatta",
    paymentRail: "UPI_QR",

    amount: 320,
    extractedAmount: 320,

    daysAgo: 3,
    time: "13:12",

    legibilityScore: 91,

    voiceOriginal:
      "Duparcha jevan Bhiwandi madhe kela.",

    voiceEnglish:
      "Had lunch in Bhiwandi.",

    aiSummary:
      "Meal receipt matches the payment and falls within the daily allowance.",

    receiptReference: "SPB-00312",
  },

  // ----------------------------------------------------------
  // GREEN 06 — Driver Bhatta
  // ----------------------------------------------------------

  {
    id: "TXN-1006",
    driverId: "DRV-005",

    merchantName: "Shivneri Highway Dhaba",
    merchantCity: "Pune",

    category: "bhatta",
    paymentRail: "UPI_QR",

    amount: 350,
    extractedAmount: 350,

    daysAgo: 2,
    time: "14:08",

    legibilityScore: 93,

    voiceOriginal:
      "Pune delivery ke baad raste mein khana khaya.",

    voiceEnglish:
      "Stopped for a meal after completing the Pune delivery.",

    aiSummary:
      "The meal bill matches the payment and declared category.",

    receiptReference: "SHD-PUN-7381",
  },

  // ----------------------------------------------------------
  // YELLOW 01 — Blurry Marathi Puncture Slip
  // ----------------------------------------------------------

  {
    id: "TXN-1007",
    driverId: "DRV-003",

    merchantName: "Balaji Tyre & Puncture",
    merchantCity: "Bhiwandi",

    category: "repair",
    paymentRail: "UPI_QR",

    amount: 850,
    extractedAmount: 850,

    daysAgo: 3,
    time: "17:36",

    legibilityScore: 54,

    voiceOriginal:
      "Bhiwandi bypass pe rear tyre puncture hua, tube patch karwaya.",

    voiceEnglish:
      "The rear tyre was punctured near Bhiwandi bypass. I had the tube patched.",

    aiSummary:
      "The amount matches the payment, but the handwritten Marathi slip is partly blurred.",

    receiptReference: "BAL-BHW-0481",
  },

  // ----------------------------------------------------------
  // YELLOW 02 — Faded Workshop Receipt
  // ----------------------------------------------------------

  {
    id: "TXN-1008",
    driverId: "DRV-001",

    merchantName: "Ganesh Motor Garage",
    merchantCity: "Thane",

    category: "repair",
    paymentRail: "UPI_QR",

    amount: 750,
    extractedAmount: 750,

    daysAgo: 5,
    time: "12:48",

    legibilityScore: 61,

    voiceOriginal:
      "Gaadicha clutch cable adjust karun ghetla.",

    voiceEnglish:
      "Had the vehicle's clutch cable adjusted.",

    aiSummary:
      "The payment amount is readable, but part of the repair description has faded.",

    receiptReference: "GMG-THN-0289",
  },

  // ----------------------------------------------------------
  // YELLOW 03 — Handwritten Spare Parts Receipt
  // ----------------------------------------------------------

  {
    id: "TXN-1009",
    driverId: "DRV-002",

    merchantName: "Kalwa Auto Spares",
    merchantCity: "Kalwa",

    category: "tyres_spares",
    paymentRail: "UPI_QR",

    amount: 1850,
    extractedAmount: 1850,

    daysAgo: 21,
    time: "15:20",

    legibilityScore: 58,

    voiceOriginal:
      "Headlight bulb aur wiring ka saman liya hai.",

    voiceEnglish:
      "Purchased a headlight bulb and wiring supplies.",

    aiSummary:
      "The handwritten total matches the payment, but individual spare-part details are unclear.",

    receiptReference: "KAS-09182",
  },

  // ----------------------------------------------------------
  // RED 01 — ₹600 Amount Mismatch
  // ----------------------------------------------------------

  {
    id: "TXN-1010",
    driverId: "DRV-003",

    merchantName: "Highway Fuel Mart",
    merchantCity: "Bhiwandi",

    category: "diesel",
    paymentRail: "RUPAY_CARD",

    amount: 2000,
    extractedAmount: 1400,

    daysAgo: 2,
    time: "11:42",

    legibilityScore: 97,
    fuelLitres: 15.56,

    voiceOriginal:
      "Highway pe diesel bharwaya, do hazaar ka payment kiya.",

    voiceEnglish:
      "Filled diesel on the highway and paid ₹2,000.",

    aiSummary:
      "The printed receipt shows ₹1,400 while the driver reports paying ₹2,000.",

    receiptReference: "HFM-BHW-71882",
  },

  // ----------------------------------------------------------
  // RED 02 — Multi-Trip Fuel Drift
  // ----------------------------------------------------------

  {
    id: "TXN-1011",
    driverId: "DRV-003",

    merchantName: "National Diesel Point",
    merchantCity: "Thane",

    category: "diesel",
    paymentRail: "RUPAY_CARD",

    amount: 3400,
    extractedAmount: 3400,

    daysAgo: 1,
    time: "16:18",

    legibilityScore: 98,
    fuelLitres: 37.78,

    voiceOriginal:
      "Aaj Vashi se wapas aate waqt diesel bharwaya.",

    voiceEnglish:
      "Filled diesel while returning from Vashi today.",

    aiSummary:
      "The receipt matches the debit. Historical fuel spending requires further review.",

    receiptReference: "NDP-THN-57382",

    fuelDrift: true,
  },

  // ----------------------------------------------------------
  // RED 03 — Duplicate Receipt
  // ----------------------------------------------------------

  {
    id: "TXN-1012",
    driverId: "DRV-002",

    merchantName: "Kalwa Auto Spares",
    merchantCity: "Kalwa",

    category: "tyres_spares",
    paymentRail: "UPI_QR",

    amount: 1850,
    extractedAmount: 1850,

    daysAgo: 4,
    time: "14:26",

    legibilityScore: 58,

    voiceOriginal:
      "Gaadi ke electrical parts kharide hain.",

    voiceEnglish:
      "Purchased electrical parts for the vehicle.",

    aiSummary:
      "The submitted receipt matches an earlier spare-parts receipt.",

    receiptReference: "KAS-09182",

    duplicate: true,
  },
];

// ============================================================
// Seed Receipt Fingerprints
// Synthetic identifiers for historical demo records.
// Live receipt hashing is implemented separately.
// ============================================================

function getSeedReceiptHash(
  reference: string
): string {
  return `seed-receipt:${reference}`;
}

// ============================================================
// Historical Fuel Drift Calculation
// ============================================================

function getHistoricalDrift(
  vehicle: Vehicle,
  vehicles: Vehicle[],
  trips: TripRecord[]
): number | null {
  const sameClassVehicles = vehicles.filter(
    (item) =>
      item.vehicleClass === vehicle.vehicleClass &&
      item.id !== vehicle.id
  );

  const peerIds = new Set(
    sameClassVehicles.map((item) => item.id)
  );

  const vehicleTrips = trips.filter(
    (trip) => trip.vehicleId === vehicle.id
  );

  const peerTrips = trips.filter(
    (trip) => peerIds.has(trip.vehicleId)
  );

  const vehicleDistance = vehicleTrips.reduce(
    (sum, trip) => sum + trip.distanceKm,
    0
  );

  const peerDistance = peerTrips.reduce(
    (sum, trip) => sum + trip.distanceKm,
    0
  );

  if (!vehicleDistance || !peerDistance) {
    return null;
  }

  const vehicleSpend = vehicleTrips.reduce(
    (sum, trip) => sum + trip.dieselSpend,
    0
  );

  const peerSpend = peerTrips.reduce(
    (sum, trip) => sum + trip.dieselSpend,
    0
  );

  return calculateDrift(
    vehicleSpend / vehicleDistance,
    peerSpend / peerDistance
  );
}

// ============================================================
// Seed Tax Assessment
// ============================================================

function createSeedTaxAssessment(
  config: SeedTransactionConfig
): TaxAssessment {
  const amount = toPaise(config.amount);

  const validGSTIN = isValidGSTINFormat(
    config.gstin
  );

  if (NON_GST_CATEGORIES.includes(config.category)) {
    return {
      classification: "NON_GST",
      gstin: null,
      gstinFormatValid: false,
      taxableAmount: 0,
      gstAmount: 0,
      recoverableItc: 0,
      reason: "No input tax credit assigned.",
    };
  }

  if (
    validGSTIN &&
    config.gstAmount !== undefined &&
    config.gstAmount > 0
  ) {
    const gstAmount = toPaise(config.gstAmount);

    return {
      classification: "GST_ELIGIBLE",
      gstin: config.gstin ?? null,
      gstinFormatValid: true,
      taxableAmount: amount - gstAmount,
      gstAmount,
      recoverableItc: gstAmount,
      reason:
        "GST invoice identified. Potential credit subject to accounting review.",
    };
  }

  return {
    classification: "GST_REVIEW",
    gstin: config.gstin ?? null,
    gstinFormatValid: validGSTIN,
    taxableAmount: 0,
    gstAmount: 0,
    recoverableItc: 0,
    reason:
      "GST invoice details are missing or incomplete.",
  };
}

// ============================================================
// Verification Checks
// ============================================================

function createSeedChecks(
  config: SeedTransactionConfig,
  drift: number | null,
  taxAssessment: TaxAssessment
): VerificationCheck[] {
  const amountDifference =
    config.extractedAmount === null
      ? null
      : Math.abs(
          toPaise(config.amount) -
            toPaise(config.extractedAmount)
        );

  const amountMismatch =
    amountDifference !== null &&
    amountDifference >
      VERIFICATION_RULES.AMOUNT_MISMATCH_TOLERANCE;

  const lowLegibility =
    config.legibilityScore <
    VERIFICATION_RULES.MIN_LEGIBILITY_SCORE;

  const abnormalDrift =
    config.fuelDrift === true &&
    drift !== null &&
    drift >
      VERIFICATION_RULES.FUEL_DRIFT_THRESHOLD_PERCENT;

  const checks: VerificationCheck[] = [
    {
      code: "AMOUNT_MATCH",
      label: "Receipt amount",

      status:
        amountDifference === null
          ? "INSUFFICIENT_DATA"
          : amountMismatch
            ? "FAIL"
            : "PASS",

      description:
        amountDifference === null
          ? "Receipt total could not be extracted."
          : amountMismatch
            ? `Receipt amount ${formatCurrency(
                toPaise(config.extractedAmount ?? 0)
              )} differs from wallet debit ${formatCurrency(
                toPaise(config.amount)
              )} by ${formatCurrency(amountDifference)}.`
            : "Receipt amount matches the wallet debit.",
    },

    {
      code: "DUPLICATE_RECEIPT",
      label: "Duplicate receipt",

      status: config.duplicate ? "FAIL" : "PASS",

      description: config.duplicate
        ? "Duplicate receipt detected. Previously submitted with TXN-1009."
        : "No matching historical receipt found.",
    },

    {
      code: "RECEIPT_LEGIBILITY",
      label: "Receipt clarity",

      status: lowLegibility ? "WARNING" : "PASS",

      description: lowLegibility
        ? `Receipt clarity is ${config.legibilityScore}/100. A quick review is recommended.`
        : `Receipt clarity is ${config.legibilityScore}/100.`,
    },

    {
      code: "GSTIN_VALIDATION",
      label: "GSTIN validation",

      status:
        taxAssessment.classification === "NON_GST"
          ? "NOT_APPLICABLE"
          : taxAssessment.gstinFormatValid
            ? "PASS"
            : "INSUFFICIENT_DATA",

      description: taxAssessment.reason,
    },

    {
      code: "CATEGORY_MATCH",
      label: "Expense category",

      status: "PASS",

      description:
        "The receipt category matches the declared expense.",
    },

    {
      code: "CONSENT_CHECK",
      label: "Driver consent",

      status: "PASS",

      description:
        "Driver consent recorded for expense verification.",
    },
  ];

  if (config.category === "diesel") {
    const excessiveFuel =
      config.fuelLitres !== undefined &&
      config.fuelLitres >
        VERIFICATION_RULES.MAX_FUEL_LITRES;

    checks.push({
      code: "FUEL_QUANTITY",
      label: "Fuel quantity",

      status:
        config.fuelLitres === undefined
          ? "INSUFFICIENT_DATA"
          : excessiveFuel
            ? "FAIL"
            : "PASS",

      description:
        config.fuelLitres === undefined
          ? "Fuel quantity unavailable."
          : `${config.fuelLitres} litres recorded on the receipt.`,
    });

    if (config.fuelDrift) {
      checks.push({
        code: "MULTI_TRIP_DRIFT",
        label: "30-day fuel drift",

        status:
          drift === null
            ? "INSUFFICIENT_DATA"
            : abnormalDrift
              ? "FAIL"
              : "PASS",

        description:
          drift === null
            ? "Insufficient peer vehicle history."
            : `Fuel cost per kilometre is ${drift.toFixed(
                1
              )}% above comparable Bolero Pickups over 30 days.`,
      });
    }
  }

  return checks;
}

// ============================================================
// Determine Verification Bucket
// ============================================================

function resolveSeedBucket(
  checks: VerificationCheck[]
): VerificationBucket {
  if (checks.some((check) => check.status === "FAIL")) {
    return "RED";
  }

  if (
    checks.some(
      (check) =>
        check.status === "WARNING" ||
        (check.code === "AMOUNT_MATCH" &&
          check.status === "INSUFFICIENT_DATA")
    )
  ) {
    return "YELLOW";
  }

  return "GREEN";
}

// ============================================================
// Generate Complete Transactions
// ============================================================

export function createSeedTransactions(
  drivers: Driver[],
  vehicles: Vehicle[],
  trips: TripRecord[],
  reference: ISODateTime = nowISO()
): Transaction[] {
  return SEED_TRANSACTIONS.map(
    (config): Transaction => {
      const driver = drivers.find(
        (item) => item.id === config.driverId
      );

      if (!driver) {
        throw new Error(
          `Driver not found: ${config.driverId}`
        );
      }

      const vehicle = vehicles.find(
        (item) => item.id === driver.vehicleId
      );

      if (!vehicle) {
        throw new Error(
          `Vehicle not found: ${driver.vehicleId}`
        );
      }

      const transactionDate = getISTDate(
        addDays(reference, -config.daysAgo)
      );

      const transactionTime = createISTDateTime(
        transactionDate,
        config.time
      );

      const submittedAt = addHours(
        transactionTime,
        1
      );

      const verifiedAt = new Date(
        new Date(submittedAt).getTime() + 6000
      ).toISOString();

      const amount = toPaise(config.amount);

      const extractedAmountPaise =
        config.extractedAmount === null
          ? null
          : toPaise(config.extractedAmount);

      const amountDifference =
        extractedAmountPaise === null
          ? null
          : Math.abs(amount - extractedAmountPaise);

      const receiptHash = getSeedReceiptHash(
        config.receiptReference
      );

      const taxAssessment =
        createSeedTaxAssessment(config);

      const drift = config.fuelDrift
        ? getHistoricalDrift(
            vehicle,
            vehicles,
            trips
          )
        : null;

      const checks = createSeedChecks(
        config,
        drift,
        taxAssessment
      );

      const bucket = resolveSeedBucket(checks);

      const reasons = checks
        .filter(
          (check) =>
            check.status === "FAIL" ||
            check.status === "WARNING"
        )
        .map((check) => check.description);

      const summary =
        bucket === "GREEN"
          ? "Verified match — auto-cleared to ledger."
          : bucket === "YELLOW"
            ? config.aiSummary
            : reasons[0] ?? config.aiSummary;

      const matchingTrip = trips.find(
        (trip) =>
          trip.vehicleId === vehicle.id &&
          trip.date === transactionDate
      );

      const odometerReading =
        config.category === "diesel"
          ? matchingTrip?.closingOdometerKm ?? null
          : null;

      return {
        id: config.id,

        paymentRequestId: `PAY-${config.id}`,

        merchantId: "MER-001",
        driverId: driver.id,
        vehicleId: vehicle.id,

        merchantName: config.merchantName,
        merchantCity: config.merchantCity,

        category: config.category,
        amount,

        paymentRail: config.paymentRail,
        operatingMode: "WALLET",

        walletBalanceAfter: null,

        transactionTime,

        proofRequired:
          amount > driver.policy.requirePhotoAbove,

        proofDeadline: addHours(
          transactionTime,
          VERIFICATION_RULES.PROOF_WINDOW_HOURS
        ),

        status: "VERIFIED",

        evidence: {
          receiptStorageKey: null,
          receiptHash,

          odometerStorageKey: null,
          odometerReading,

          voiceTranscriptOriginal:
            config.voiceOriginal,

          voiceTranscriptEnglish:
            config.voiceEnglish,

          evidenceSource: "SEEDED",
          submittedAt,
        },

        verification: {
          bucket,
          summary,

          reasons:
            reasons.length > 0
              ? reasons
              : ["All required verification checks passed."],

          extraction: {
            vendorName: config.merchantName,

            extractedAmount: config.extractedAmount,

            category: config.category,

            fuelLitres: config.fuelLitres ?? null,
            odometerReading,

            isGstEligible:
              taxAssessment.classification ===
              "GST_ELIGIBLE",

            gstin: config.gstin ?? null,

            gstAmount:
              config.gstAmount !== undefined
                ? toRupees(taxAssessment.gstAmount)
                : null,

            voiceTranscriptOriginal:
              config.voiceOriginal,

            voiceTranscriptEnglish:
              config.voiceEnglish,

            legibilityScore: config.legibilityScore,

            aiSummary: config.aiSummary,
          },

          extractedAmountPaise,
          amountDifference,

          duplicateDetected:
            config.duplicate ?? false,

          receiptHash,

          checks,
          taxAssessment,

          dpdpAudit: {
            consentGiven: true,
            consentGivenAt: submittedAt,
            backgroundGps: false,
            txCityCheck: config.merchantCity,
            audioProvided: true,
            audioPurgedAt: verifiedAt,
            processingSource: "SEEDED",
          },

          modelUsed: null,
          verifiedAt,
        },

        ownerResolution:
          bucket === "GREEN"
            ? "AUTO_CLEARED"
            : "PENDING",

        resolutionHistory: [],

        emergencyRequestId: null,

        source: "SEEDED",

        createdAt: transactionTime,
        updatedAt: verifiedAt,
      };
    }
  ).sort(
    (first, second) =>
      new Date(second.transactionTime).getTime() -
      new Date(first.transactionTime).getTime()
  );
}