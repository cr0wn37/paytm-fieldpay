import type {
  Merchant,
  Driver,
  Vehicle,
  DriverWallet,
  SpendingPolicy,
  SupportedLanguage,
  ISODateTime,
  DriverLifecycle,
} from "./types";

import {
  DEFAULT_POLICY,
  SUBSCRIPTION,
  WALLET_LIMITS,
} from "./constants";

import {
  toPaise,
  getInitials,
  getWeekStart,
  createISTDateTime,
  addDays,
  nowISO,
} from "./utils";

// ============================================================
// Demo Merchant
// ============================================================

export function createSeedMerchant(
  reference: ISODateTime = nowISO()
): Merchant {
  return {
    id: "MER-001",

    businessName: "Shree Ganesh FMCG Distributors",
    ownerName: "Ganesh Kulkarni",
    businessType: "FMCG Distribution",

    city: "Thane",
    locality: "Thane West",
    state: "Maharashtra",

    gstin: "27AABCS4821K1Z5",

    bankAccount: {
      bankName: "HDFC",
      accountType: "Current",
      maskedAccountNumber: "••4812",
      availableBalance: toPaise(485750),
    },

    subscription: {
      name: SUBSCRIPTION.NAME,
      monthlyPrice: SUBSCRIPTION.MONTHLY_PRICE,
      maxDrivers: SUBSCRIPTION.MAX_DRIVERS,
      status: "ACTIVE",
    },

    joinedAt: addDays(reference, -180),
  };
}

// ============================================================
// Fleet Vehicles
// ============================================================

export function createSeedVehicles(): Vehicle[] {
  return [
    {
      id: "VEH-001",
      vehicleNumber: "MH-04-DK-1102",
      fleetNumber: 1,
      model: "Tata Ace Gold",
      vehicleClass: "TATA_ACE",
      route: "Thane – Bhiwandi",
      routeCities: ["Thane", "Bhiwandi"],
      fuelType: "DIESEL",
      currentOdometerKm: 68420,
      isActive: true,
    },

    {
      id: "VEH-002",
      vehicleNumber: "MH-04-DK-2390",
      fleetNumber: 2,
      model: "Bolero Pickup",
      vehicleClass: "BOLERO_PICKUP",
      route: "Thane – Vashi",
      routeCities: ["Thane", "Vashi"],
      fuelType: "DIESEL",
      currentOdometerKm: 82560,
      isActive: true,
    },

    {
      id: "VEH-003",
      vehicleNumber: "MH-04-DK-4821",
      fleetNumber: 3,
      model: "Bolero Pickup",
      vehicleClass: "BOLERO_PICKUP",
      route: "Thane – Bhiwandi – Vashi",
      routeCities: ["Thane", "Bhiwandi", "Vashi"],
      fuelType: "DIESEL",
      currentOdometerKm: 91780,
      isActive: true,
    },

    {
      id: "VEH-004",
      vehicleNumber: "MH-04-DK-5518",
      fleetNumber: 4,
      model: "Bolero Pickup",
      vehicleClass: "BOLERO_PICKUP",
      route: "Thane – Vashi",
      routeCities: ["Thane", "Vashi"],
      fuelType: "DIESEL",
      currentOdometerKm: 74390,
      isActive: true,
    },

    {
      id: "VEH-005",
      vehicleNumber: "MH-04-DK-7740",
      fleetNumber: 5,
      model: "Eicher Pro 14ft",
      vehicleClass: "EICHER_14FT",
      route: "Bhiwandi – Pune",
      routeCities: [
        "Bhiwandi",
        "Thane",
        "Panvel",
        "Pune",
      ],
      fuelType: "DIESEL",
      currentOdometerKm: 124850,
      isActive: true,
    },
  ];
}

// ============================================================
// Driver Configuration
// Monetary values in this configuration are in rupees.
// ============================================================

interface SeedDriverConfig {
  id: string;
  name: string;
  vehicleId: string;
  maskedPhoneNumber: string;
  preferredLanguage: SupportedLanguage;
  cardLastFour: string;

  weeklyBudget: number;
  dailySpendCap: number;
  maxSingleDieselFill: number;
  dailyBhattaCap: number;

  currentBalance: number;
  joinedDaysAgo: number;
}

const SEED_DRIVER_CONFIGS: SeedDriverConfig[] = [
  {
    id: "DRV-001",
    name: "Amit Deshmukh",
    vehicleId: "VEH-001",
    maskedPhoneNumber: "+91 •••••• 2841",
    preferredLanguage: "mr",
    cardLastFour: "3812",

    weeklyBudget: 5500,
    dailySpendCap: 3500,
    maxSingleDieselFill: 2800,
    dailyBhattaCap: 400,

    currentBalance: 3850,
    joinedDaysAgo: 165,
  },

  {
    id: "DRV-002",
    name: "Suresh Patil",
    vehicleId: "VEH-002",
    maskedPhoneNumber: "+91 •••••• 5612",
    preferredLanguage: "mr",
    cardLastFour: "6294",

    weeklyBudget: 6500,
    dailySpendCap: 4000,
    maxSingleDieselFill: 3500,
    dailyBhattaCap: 400,

    currentBalance: 4620,
    joinedDaysAgo: 152,
  },

  {
    id: "DRV-003",
    name: "Ramesh Yadav",
    vehicleId: "VEH-003",
    maskedPhoneNumber: "+91 •••••• 7391",
    preferredLanguage: "hinglish",
    cardLastFour: "4821",

    weeklyBudget: 6500,
    dailySpendCap: 4000,
    maxSingleDieselFill: 3500,
    dailyBhattaCap: 400,

    currentBalance: 5100,
    joinedDaysAgo: 143,
  },

  {
    id: "DRV-004",
    name: "Vijay Shinde",
    vehicleId: "VEH-004",
    maskedPhoneNumber: "+91 •••••• 4185",
    preferredLanguage: "mr",
    cardLastFour: "7518",

    weeklyBudget: 6500,
    dailySpendCap: 4000,
    maxSingleDieselFill: 3500,
    dailyBhattaCap: 400,

    currentBalance: 4150,
    joinedDaysAgo: 128,
  },

  {
    id: "DRV-005",
    name: "Prakash Jadhav",
    vehicleId: "VEH-005",
    maskedPhoneNumber: "+91 •••••• 9036",
    preferredLanguage: "hi",
    cardLastFour: "8174",

    weeklyBudget: 9500,
    dailySpendCap: 5500,
    maxSingleDieselFill: 4800,
    dailyBhattaCap: 400,

    currentBalance: 6800,
    joinedDaysAgo: 115,
  },
];

// ============================================================
// Driver Wallet Factory
// ============================================================

function createDriverWallet(
  config: SeedDriverConfig,
  reference: ISODateTime
): DriverWallet {
  const driverNumber = config.id.split("-")[1];

  const thisMonday = createISTDateTime(
    getWeekStart(reference),
    "08:00"
  );

  const lastFundedAt =
    new Date(thisMonday).getTime() >
    new Date(reference).getTime()
      ? addDays(thisMonday, -7)
      : thisMonday;

  return {
    id: `WAL-${driverNumber}`,
    driverId: config.id,

    balance: toPaise(config.currentBalance),

    maximumBalance: WALLET_LIMITS.MAX_BALANCE,

    proposedMonthlyDebitCap:
      WALLET_LIMITS.PROPOSED_MONTHLY_DEBIT_CAP,

    kycStatus: "FULL_KYC_VERIFIED",

    issuerName: "Partner Bank PPI",

    maskedCardNumber:
      `•••• •••• •••• ${config.cardLastFour}`,

    isActive: true,

    lastFundedAt,

    createdAt: addDays(
      reference,
      -config.joinedDaysAgo
    ),
  };
}

// ============================================================
// Driver Spending Policy Factory
// ============================================================

function createDriverPolicy(
  config: SeedDriverConfig,
  reference: ISODateTime
): SpendingPolicy {
  const driverNumber = config.id.split("-")[1];

  return {
    id: `POL-${driverNumber}`,
    driverId: config.id,

    weeklyBudget: toPaise(
      config.weeklyBudget
    ),

    dailySpendCap: toPaise(
      config.dailySpendCap
    ),

    maxSingleDieselFill: toPaise(
      config.maxSingleDieselFill
    ),

    dailyBhattaCap: toPaise(
      config.dailyBhattaCap
    ),

    allowedCategories: [
      ...DEFAULT_POLICY.allowedCategories,
    ],

    nightWindowStart:
      DEFAULT_POLICY.nightWindowStart,

    nightWindowEnd:
      DEFAULT_POLICY.nightWindowEnd,

    allowedNightCategories: [
      ...DEFAULT_POLICY.allowedNightCategories,
    ],

    requirePhotoAbove:
      DEFAULT_POLICY.requirePhotoAbove,

    categoryPhotoThresholds: {
      ...DEFAULT_POLICY.categoryPhotoThresholds,
    },

    updatedAt: addDays(reference, -14),

    updatedBy: "DEFAULT",
  };
}

// ============================================================
// Seed Driver Lifecycle
// ============================================================

function createSeedDriverLifecycle(
  config: SeedDriverConfig,
  reference: ISODateTime
): DriverLifecycle {
  const joinedAt = addDays(
    reference,
    -config.joinedDaysAgo
  );

  return {
    status: "ACTIVE",
    verificationCompletedAt: joinedAt,
    consent: {
      dpdpConsent: true,
      dpdpConsentAt: joinedAt,
      corporateRecallConsent: true,
      corporateRecallConsentAt: joinedAt,
      consentVersion: "FIELDPAY-DEMO-V1",
      consentLanguage:
        config.preferredLanguage,
      consentSource: "DEMO_SEED",
    },

    frozenAt: null,
    offboardedAt: null,
    offboardingReason: null,
    pendingAuthorizationAmount: 0,
    corporateFundingSource: {
      bankName: "HDFC",
      maskedAccountNumber: "••4812",
    },

    recallHistory: [],
    events: [
      {
        id: `LIFE-${config.id}-001`,
        driverId: config.id,
        action: "DRIVER_CREATED",
        timestamp: joinedAt,
        description:
          "Driver added to the demo merchant fleet.",
        amount: null,
        referenceId: null,
        performedBy: "OWNER",
      },

      {
        id: `LIFE-${config.id}-002`,
        driverId: config.id,
        action: "VCIP_VERIFIED",
        timestamp: joinedAt,
        description:
          "Simulated partner-bank V-CIP verification completed.",
        amount: null,
        referenceId: null,
        performedBy: "SYSTEM",
      },

      {
        id: `LIFE-${config.id}-003`,
        driverId: config.id,
        action: "CONSENT_RECORDED",
        timestamp: joinedAt,
        description:
          "Demo privacy and corporate wallet recall consent recorded.",
        amount: null,
        referenceId: null,
        performedBy: "DRIVER",
      },

      {
        id: `LIFE-${config.id}-004`,
        driverId: config.id,
        action: "WALLET_ACTIVATED",
        timestamp: joinedAt,
        description:
          "Merchant-funded driver wallet activated.",
        amount: null,
        referenceId: null,
        performedBy: "SYSTEM",
      },
    ],
  };
}

// ============================================================
// Driver Factory
// ============================================================

export function createSeedDrivers(
  reference: ISODateTime = nowISO()
): Driver[] {
  return SEED_DRIVER_CONFIGS.map((config) => ({
    id: config.id,

    name: config.name,

    initials: getInitials(config.name),

    maskedPhoneNumber:
      config.maskedPhoneNumber,

    preferredLanguage:
      config.preferredLanguage,

    vehicleId: config.vehicleId,

    wallet: createDriverWallet(
      config,
      reference
    ),

    policy: createDriverPolicy(
      config,
      reference
    ),

    lifecycle: createSeedDriverLifecycle(
      config,
      reference
    ),

    isActive: true,

    joinedAt: addDays(
      reference,
      -config.joinedDaysAgo
    ),
  }));
}

// ============================================================
// Complete Fleet Initialization
// ============================================================

export function createSeedFleet(
  reference: ISODateTime = nowISO()
): {
  merchant: Merchant;
  drivers: Driver[];
  vehicles: Vehicle[];
} {
  return {
    merchant: createSeedMerchant(reference),
    drivers: createSeedDrivers(reference),
    vehicles: createSeedVehicles(),
  };
}