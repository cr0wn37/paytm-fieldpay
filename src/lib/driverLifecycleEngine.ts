import type {
  AddDriverInput,
  Driver,
  DriverLifecycle,
  DriverLifecycleAction,
  DriverLifecycleEvent,
  DriverLifecycleStatus,
  DriverOffboardingPreview,
  DriverVerificationInput,
  FieldPayState,
  ISODateTime,
  Money,
  OffboardDriverInput,
  Vehicle,
  VehicleClass,
  WalletRecallRecord,
} from "./types";

import {
  DEFAULT_POLICY,
  WALLET_LIMITS,
} from "./constants";

import {
  addDays,
  generateId,
  getInitials,
  isValidMoney,
  nowISO,
  toPaise,
} from "./utils";

import {
  getPendingDeductionAmount,
} from "./fundingEngine";

// ============================================================
// Operation Results
// ============================================================

export type DriverLifecycleResult =
  | {
      success: true;
      state: FieldPayState;
      driver: Driver;
      message: string;
    }
  | {
      success: false;
      message: string;
    };

// ============================================================
// Vehicle Configuration
// ============================================================

const VEHICLE_MODELS: Record<
  VehicleClass,
  string
> = {
  TATA_ACE: "Tata Ace Gold",
  BOLERO_PICKUP: "Bolero Pickup",
  EICHER_14FT: "Eicher Pro 14ft",
};

const DEFAULT_DIESEL_LIMITS: Record<
  VehicleClass,
  Money
> = {
  TATA_ACE: toPaise(2800),
  BOLERO_PICKUP: toPaise(3500),
  EICHER_14FT: toPaise(4800),
};

// ============================================================
// Lifecycle Status
// ============================================================

export function getDriverLifecycleStatus(
  driver: Driver
): DriverLifecycleStatus {
  if (driver.lifecycle) {
    return driver.lifecycle.status;
  }

  // Compatibility with older saved demo data.

  if (!driver.isActive) {
    return "OFFBOARDED";
  }

  if (
    driver.wallet.kycStatus !==
    "FULL_KYC_VERIFIED"
  ) {
    return "VERIFICATION_PENDING";
  }

  if (!driver.wallet.isActive) {
    return "FROZEN";
  }

  return "ACTIVE";
}

export function isDriverOperational(
  driver: Driver
): boolean {
  return (
    getDriverLifecycleStatus(driver) ===
      "ACTIVE" &&
    driver.isActive &&
    driver.wallet.isActive &&
    driver.wallet.kycStatus ===
      "FULL_KYC_VERIFIED" &&
    (
      !driver.lifecycle ||
      driver.lifecycle.consent.dpdpConsent
    )
  );
}

// ============================================================
// Contact & Vehicle Normalization
// ============================================================

export function normalizeDriverPhone(
  value: string
): string {
  const digits = value.replace(/\D/g, "");

  if (
    digits.length === 12 &&
    digits.startsWith("91")
  ) {
    return digits.slice(2);
  }

  if (
    digits.length === 11 &&
    digits.startsWith("0")
  ) {
    return digits.slice(1);
  }

  return digits;
}

export function maskDriverPhone(
  value: string
): string {
  const normalized = normalizeDriverPhone(value);

  return `+91 •••••• ${normalized.slice(-4)}`;
}

export function normalizeVehicleNumber(
  value: string
): string {
  return value
    .toUpperCase()
    .replace(/[\s-]/g, "");
}

export function formatVehicleNumber(
  value: string
): string {
  const normalized =
    normalizeVehicleNumber(value);

  const match = normalized.match(
    /^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{4})$/
  );

  if (!match) {
    return normalized;
  }

  return `${match[1]}-${match[2]}-${match[3]}-${match[4]}`;
}

// ============================================================
// Phone Fingerprint
// Used for duplicate checks in this browser-local demo.
// ============================================================

export async function createPhoneFingerprint(
  phoneNumber: string
): Promise<string> {
  const normalized =
    normalizeDriverPhone(phoneNumber);

  const bytes = new TextEncoder().encode(
    `fieldpay-demo-phone:${normalized}`
  );

  const hash = await crypto.subtle.digest(
    "SHA-256",
    bytes
  );

  return Array.from(new Uint8Array(hash))
    .map((byte) =>
      byte.toString(16).padStart(2, "0")
    )
    .join("");
}

// ============================================================
// Lifecycle Event Factory
// ============================================================

function createLifecycleEvent(
  driverId: string,
  action: DriverLifecycleAction,
  description: string,
  timestamp: ISODateTime,
  performedBy: DriverLifecycleEvent["performedBy"],
  amount: Money | null = null,
  referenceId: string | null = null
): DriverLifecycleEvent {
  return {
    id: generateId("LIFE"),

    driverId,

    action,

    timestamp,

    description,

    amount,

    referenceId,

    performedBy,
  };
}

// ============================================================
// Immutable State Update
// ============================================================

function updateDriverState(
  state: FieldPayState,
  driver: Driver,
  reference: ISODateTime
): FieldPayState {
  return {
    ...state,

    drivers: state.drivers.map((item) =>
      item.id === driver.id
        ? driver
        : item
    ),

    lastUpdatedAt: reference,
  };
}

// ============================================================
// Onboarding Validation
// ============================================================

export function validateDriverOnboarding(
  state: FieldPayState,
  input: AddDriverInput
): string[] {
  const errors: string[] = [];

  const name = input.name.trim();

  const phone =
    normalizeDriverPhone(input.phoneNumber);

  const vehicleNumber =
    normalizeVehicleNumber(
      input.vehicleNumber
    );

  if (
    name.length < 3 ||
    name.length > 80 ||
    !/^[\p{L}\p{M}\s.'’-]+$/u.test(name)
  ) {
    errors.push(
      "Enter a valid driver name."
    );
  }

  if (!/^[6-9]\d{9}$/.test(phone)) {
    errors.push(
      "Enter a valid 10-digit Indian mobile number."
    );
  }

  if (
    !/^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{4}$/.test(
      vehicleNumber
    )
  ) {
    errors.push(
      "Enter a valid vehicle number, e.g. MH-04-AB-1234."
    );
  }

  if (
    !Object.prototype.hasOwnProperty.call(
      VEHICLE_MODELS,
      input.vehicleClass
    )
  ) {
    errors.push(
      "Select a supported vehicle class."
    );
  }

  const duplicateVehicle =
    state.vehicles.some(
      (vehicle) =>
        vehicle.isActive &&
        normalizeVehicleNumber(
          vehicle.vehicleNumber
        ) === vehicleNumber
    );

  if (duplicateVehicle) {
    errors.push(
      "This vehicle is already assigned to a driver."
    );
  }

  if (
    !isValidMoney(input.weeklyBudget) ||
    input.weeklyBudget <= 0 ||
    input.weeklyBudget >
      WALLET_LIMITS.MAX_BALANCE
  ) {
    errors.push(
      "Weekly budget must be between ₹0.01 and ₹2,00,000."
    );
  }

  if (
    !isValidMoney(input.dailySpendCap) ||
    input.dailySpendCap <= 0 ||
    input.dailySpendCap >
      input.weeklyBudget
  ) {
    errors.push(
      "Daily spending limit must be positive and cannot exceed the weekly budget."
    );
  }

  const enrolledDrivers =
    state.drivers.filter(
      (driver) =>
        getDriverLifecycleStatus(driver) !==
        "OFFBOARDED"
    ).length;

  if (
    enrolledDrivers >=
    state.merchant.subscription.maxDrivers
  ) {
    errors.push(
      `Your current plan supports up to ${state.merchant.subscription.maxDrivers} drivers.`
    );
  }

  return errors;
}

// ============================================================
// 1. Register Driver
// ============================================================

export function registerDriver(
  state: FieldPayState,
  input: AddDriverInput,
  phoneFingerprint: string,
  reference: ISODateTime = nowISO()
): DriverLifecycleResult {
  const errors =
    validateDriverOnboarding(state, input);

  if (errors.length > 0) {
    return {
      success: false,
      message: errors[0],
    };
  }

  if (
    !/^[a-f0-9]{64}$/i.test(
      phoneFingerprint
    )
  ) {
    return {
      success: false,
      message:
        "Unable to validate the driver's mobile number.",
    };
  }

  const duplicatePhone =
    state.drivers.some(
      (driver) =>
        getDriverLifecycleStatus(driver) !==
          "OFFBOARDED" &&
        driver.phoneFingerprint ===
          phoneFingerprint
    );

  if (duplicatePhone) {
    return {
      success: false,
      message:
        "This mobile number is already registered.",
    };
  }

  const driverId = generateId("DRV");

  const vehicleId = generateId("VEH");

  const fleetNumber =
    Math.max(
      0,
      ...state.vehicles.map(
        (vehicle) => vehicle.fleetNumber
      )
    ) + 1;

  const vehicle: Vehicle = {
    id: vehicleId,

    vehicleNumber: formatVehicleNumber(
      input.vehicleNumber
    ),

    fleetNumber,

    model:
      VEHICLE_MODELS[input.vehicleClass],

    vehicleClass: input.vehicleClass,

    route: "Route unassigned",

    routeCities: [
      state.merchant.city,
    ],

    fuelType: "DIESEL",

    currentOdometerKm: 0,

    isActive: true,
  };

  const lifecycle: DriverLifecycle = {
    status: "VERIFICATION_PENDING",

    verificationCompletedAt: null,

    consent: {
      dpdpConsent: false,

      dpdpConsentAt: null,

      corporateRecallConsent: false,

      corporateRecallConsentAt: null,

      consentVersion: null,

      consentLanguage:
        input.preferredLanguage,

      consentSource: null,
    },

    frozenAt: null,

    offboardedAt: null,

    offboardingReason: null,

    pendingAuthorizationAmount: 0,

    corporateFundingSource: {
      bankName:
        state.merchant.bankAccount.bankName,

      maskedAccountNumber:
        state.merchant.bankAccount
          .maskedAccountNumber,
    },

    recallHistory: [],

    events: [
      createLifecycleEvent(
        driverId,
        "DRIVER_CREATED",
        "Driver registered. V-CIP and programme consent pending.",
        reference,
        "OWNER"
      ),
    ],
  };

  const driver: Driver = {
    id: driverId,

    name: input.name.trim(),

    initials: getInitials(
      input.name.trim()
    ),

    maskedPhoneNumber: maskDriverPhone(
      input.phoneNumber
    ),

    phoneFingerprint,

    preferredLanguage:
      input.preferredLanguage,

    vehicleId,

    isActive: false,

    joinedAt: reference,

    lifecycle,

    wallet: {
      id: generateId("WAL"),

      driverId,

      balance: 0,

      maximumBalance:
        WALLET_LIMITS.MAX_BALANCE,

      proposedMonthlyDebitCap:
        WALLET_LIMITS.PROPOSED_MONTHLY_DEBIT_CAP,

      kycStatus: "KYC_PENDING",

      issuerName: "Partner Bank PPI",

      maskedCardNumber: "Not issued",

      isActive: false,

      lastFundedAt: null,

      createdAt: reference,
    },

    policy: {
      id: generateId("POL"),

      driverId,

      weeklyBudget: input.weeklyBudget,

      dailySpendCap: input.dailySpendCap,

      maxSingleDieselFill: Math.min(
        DEFAULT_DIESEL_LIMITS[
          input.vehicleClass
        ],
        input.dailySpendCap
      ),

      dailyBhattaCap: Math.min(
        toPaise(400),
        input.dailySpendCap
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

      updatedAt: reference,

      updatedBy: "DEFAULT",
    },
  };

  return {
    success: true,

    driver,

    message:
      "Driver added. Verification and consent are pending.",

    state: {
      ...state,

      drivers: [
        ...state.drivers,
        driver,
      ],

      vehicles: [
        ...state.vehicles,
        vehicle,
      ],

      lastUpdatedAt: reference,
    },
  };
}

// ============================================================
// 2. Simulate V-CIP Verification & Driver Consent
// ============================================================

export function verifyDriverOnboarding(
  state: FieldPayState,
  input: DriverVerificationInput,
  reference: ISODateTime = nowISO()
): DriverLifecycleResult {
  const driver = state.drivers.find(
    (item) => item.id === input.driverId
  );

  if (!driver || !driver.lifecycle) {
    return {
      success: false,
      message: "Driver record unavailable.",
    };
  }

  if (
    driver.lifecycle.status !==
    "VERIFICATION_PENDING"
  ) {
    return {
      success: false,
      message:
        "This driver is not awaiting verification.",
    };
  }

  if (!input.dpdpConsent) {
    return {
      success: false,
      message:
        "Driver privacy consent is required.",
    };
  }

  if (!input.corporateRecallConsent) {
    return {
      success: false,
      message:
        "Corporate expense programme consent is required for this demo.",
    };
  }

  const vehicle = state.vehicles.find(
    (item) => item.id === driver.vehicleId
  );

  if (!vehicle) {
    return {
      success: false,
      message:
        "Assigned vehicle could not be found.",
    };
  }

  const cardLastFour = String(
    1000 + (vehicle.fleetNumber * 791) % 9000
  ).padStart(4, "0");

  const updatedDriver: Driver = {
    ...driver,

    isActive: true,

    wallet: {
      ...driver.wallet,

      kycStatus: "FULL_KYC_VERIFIED",

      isActive: true,

      maskedCardNumber:
        `•••• •••• •••• ${cardLastFour}`,
    },

    lifecycle: {
      ...driver.lifecycle,

      status: "ACTIVE",

      verificationCompletedAt: reference,

      consent: {
        ...driver.lifecycle.consent,

        dpdpConsent: true,

        dpdpConsentAt: reference,

        corporateRecallConsent: true,

        corporateRecallConsentAt: reference,

        consentVersion: "FIELDPAY-DEMO-V1",

        consentSource: "SIMULATED_DRIVER",
      },

      events: [
        ...driver.lifecycle.events,

        createLifecycleEvent(
          driver.id,
          "VCIP_VERIFIED",
          "Simulated partner-bank V-CIP verification completed.",
          reference,
          "SYSTEM"
        ),

        createLifecycleEvent(
          driver.id,
          "CONSENT_RECORDED",
          "Simulated driver privacy and corporate programme consent recorded.",
          reference,
          "DRIVER"
        ),

        createLifecycleEvent(
          driver.id,
          "WALLET_ACTIVATED",
          "Driver wallet activated with zero opening balance.",
          reference,
          "SYSTEM"
        ),
      ],
    },
  };

  return {
    success: true,

    driver: updatedDriver,

    message:
      "Verification complete. Driver wallet activated.",

    state: updateDriverState(
      state,
      updatedDriver,
      reference
    ),
  };
}

// ============================================================
// 3. Initial Wallet Funding
// ============================================================

export function fundNewDriverWallet(
  state: FieldPayState,
  driverId: string,
  fundingAmount?: Money,
  reference: ISODateTime = nowISO()
): DriverLifecycleResult {
  const driver = state.drivers.find(
    (item) => item.id === driverId
  );

  if (
    !driver ||
    !driver.lifecycle ||
    !isDriverOperational(driver)
  ) {
    return {
      success: false,
      message:
        "An active verified driver is required.",
    };
  }

  if (state.operatingMode !== "WALLET") {
    return {
      success: false,
      message:
        "Funding is unavailable in shadow mode.",
    };
  }

  if (
    driver.wallet.lastFundedAt !== null ||
    driver.wallet.balance !== 0
  ) {
    return {
      success: false,
      message:
        "Initial funding has already been completed.",
    };
  }

  const amount =
  fundingAmount ?? driver.policy.weeklyBudget;
  
  if (
    !isValidMoney(amount) ||
    amount <= 0 ||
    amount > driver.wallet.maximumBalance ||
    amount > WALLET_LIMITS.MAX_BALANCE
  ) {
    return {
      success: false,
      message:
        "Invalid initial funding amount.",
    };
  }

  const bank = state.merchant.bankAccount;

  if (bank.availableBalance < amount) {
    return {
      success: false,
      message:
        "Insufficient merchant bank balance.",
    };
  }

  const updatedDriver: Driver = {
    ...driver,

    wallet: {
      ...driver.wallet,

      balance: amount,

      lastFundedAt: reference,
    },

    lifecycle: {
      ...driver.lifecycle,

      events: [
        ...driver.lifecycle.events,

        createLifecycleEvent(
          driver.id,
          "INITIAL_FUNDING",
          "Initial corporate wallet funding completed.",
          reference,
          "OWNER",
          amount,
          generateId("IMPS")
        ),
      ],
    },
  };

  const updatedState = updateDriverState(
    state,
    updatedDriver,
    reference
  );

  return {
    success: true,

    driver: updatedDriver,

    message:
      "Initial wallet funding completed.",

    state: {
      ...updatedState,

      merchant: {
        ...state.merchant,

        bankAccount: {
          ...bank,

          availableBalance:
            bank.availableBalance - amount,
        },
      },
    },
  };
}

// ============================================================
// 4. Offboarding Preview
// ============================================================

export function previewDriverOffboarding(
  state: FieldPayState,
  driverId: string
): DriverOffboardingPreview | null {
  const driver = state.drivers.find(
    (item) => item.id === driverId
  );

  if (!driver) {
    return null;
  }

  const vehicle = state.vehicles.find(
    (item) => item.id === driver.vehicleId
  );

  const transactions = state.transactions.filter(
    (transaction) =>
      transaction.driverId === driverId
  );

  const unresolvedTransactions =
    transactions.filter(
      (transaction) =>
        transaction.ownerResolution ===
          "PENDING" ||
        transaction.ownerResolution ===
          "UNDER_REVIEW" ||
        transaction.ownerResolution ===
          "CLEARER_PHOTO_REQUESTED"
    );

  const unresolvedRedFlags =
    unresolvedTransactions.filter(
      (transaction) =>
        transaction.verification?.bucket ===
        "RED"
    ).length;

  const unresolvedYellowFlags =
    unresolvedTransactions.filter(
      (transaction) =>
        transaction.verification?.bucket ===
        "YELLOW"
    ).length;

  const pendingProofs = transactions.filter(
    (transaction) =>
      transaction.status === "PROOF_PENDING" ||
      transaction.status === "QUEUED_OFFLINE" ||
      transaction.status === "VERIFYING" ||
      transaction.status ===
        "VERIFICATION_FAILED" ||
      transaction.status === "PROOF_REQUESTED" ||
      transaction.status === "OVERDUE"
  ).length;

  const pendingEmergencyRequests =
    state.emergencyRequests.filter(
      (request) =>
        request.driverId === driverId &&
        (
          request.status === "PENDING" ||
          request.status === "APPROVED"
        )
    ).length;

  const pendingDeductions =
    getPendingDeductionAmount(
      state,
      driverId
    );

  const lifecycle = driver.lifecycle;

  const pendingAuthorizationAmount =
    lifecycle?.pendingAuthorizationAmount ?? 0;

  const hasRecallConsent = Boolean(
    lifecycle?.consent.corporateRecallConsent &&
    lifecycle.consent.corporateRecallConsentAt
  );

  const bank = state.merchant.bankAccount;

  const source =
    lifecycle?.corporateFundingSource;

  const blockingReasons: string[] = [];

  if (!lifecycle) {
    blockingReasons.push(
      "Legacy wallet requires programme consent verification."
    );
  }

  if (
    lifecycle?.status === "OFFBOARDED" ||
    lifecycle?.status === "RECALL_PENDING"
  ) {
    blockingReasons.push(
      "Offboarding has already been initiated."
    );
  }

  if (
    driver.wallet.balance > 0 &&
    !hasRecallConsent
  ) {
    blockingReasons.push(
      "Corporate balance recall consent is missing."
    );
  }

  if (
    driver.wallet.balance > 0 &&
    (
      !source ||
      source.bankName !== bank.bankName ||
      source.maskedAccountNumber !==
        bank.maskedAccountNumber
    )
  ) {
    blockingReasons.push(
      "Original corporate funding source could not be verified."
    );
  }

  if (
    !isValidMoney(driver.wallet.balance) ||
    driver.wallet.balance < 0
  ) {
    blockingReasons.push(
      "Wallet balance could not be validated."
    );
  }

  if (
    !isValidMoney(pendingAuthorizationAmount) ||
    pendingAuthorizationAmount < 0
  ) {
    blockingReasons.push(
      "Pending authorization amount is invalid."
    );
  } else if (pendingAuthorizationAmount > 0) {
    blockingReasons.push(
      "Pending payment authorizations must settle before recall."
    );
  }

  // All wallet loads in this prototype originate
  // from the simulated merchant funding account.

  const recallableAmount =
    blockingReasons.length === 0
      ? driver.wallet.balance
      : 0;

  return {
    driverId,

    driverName: driver.name,

    vehicleNumber:
      vehicle?.vehicleNumber ?? "Unassigned",

    walletBalance: driver.wallet.balance,

    pendingAuthorizationAmount,

    recallableAmount,

    unresolvedRedFlags,

    unresolvedYellowFlags,

    pendingProofs,

    pendingEmergencyRequests,

    pendingDeductions,

    hasRecallConsent,

    canRecall: blockingReasons.length === 0,

    blockingReasons,

    destinationBankName: bank.bankName,

    destinationMaskedAccount:
      bank.maskedAccountNumber,
  };
}

// ============================================================
// 5. Freeze Wallet & Both Payment Rails
// ============================================================

export function freezeDriverWallet(
  state: FieldPayState,
  driverId: string,
  reference: ISODateTime = nowISO()
): DriverLifecycleResult {
  const driver = state.drivers.find(
    (item) => item.id === driverId
  );

  if (!driver || !driver.lifecycle) {
    return {
      success: false,
      message:
        "Driver lifecycle record unavailable.",
    };
  }

  if (
    driver.lifecycle.status !== "ACTIVE" &&
    driver.lifecycle.status !==
      "VERIFICATION_PENDING"
  ) {
    return {
      success: false,
      message:
        "Driver wallet is already frozen or offboarded.",
    };
  }

  const updatedDriver: Driver = {
    ...driver,

    isActive: false,

    wallet: {
      ...driver.wallet,

      isActive: false,
    },

    lifecycle: {
      ...driver.lifecycle,

      status: "FROZEN",

      frozenAt: reference,

      events: [
        ...driver.lifecycle.events,

        createLifecycleEvent(
          driver.id,
          "WALLET_FROZEN",
          "Wallet-on-UPI and RuPay prepaid card access frozen.",
          reference,
          "OWNER"
        ),
      ],
    },
  };

  const updatedState = updateDriverState(
    state,
    updatedDriver,
    reference
  );

  return {
    success: true,

    driver: updatedDriver,

    message:
      "Wallet frozen. Both payment rails disabled.",

    state: {
      ...updatedState,

      emergencyRequests:
        state.emergencyRequests.map(
          (request) =>
            request.driverId === driverId &&
            (
              request.status === "PENDING" ||
              request.status === "APPROVED"
            )
              ? {
                  ...request,

                  status: "EXPIRED" as const,

                  resolvedAt: reference,

                  expiresAt: reference,
                }
              : request
        ),
    },
  };
}

// ============================================================
// 6. Initiate Corporate Balance Recall
// ============================================================

export function initiateDriverOffboarding(
  state: FieldPayState,
  input: OffboardDriverInput,
  reference: ISODateTime = nowISO()
): DriverLifecycleResult {
  const driver = state.drivers.find(
    (item) => item.id === input.driverId
  );

  if (!driver || !driver.lifecycle) {
    return {
      success: false,
      message:
        "Driver lifecycle record unavailable.",
    };
  }

  if (driver.lifecycle.status !== "FROZEN") {
    return {
      success: false,
      message:
        "Freeze the driver wallet before offboarding.",
    };
  }

  if (!input.reason.trim()) {
    return {
      success: false,
      message:
        "Select an offboarding reason.",
    };
  }

  const preview = previewDriverOffboarding(
    state,
    input.driverId
  );

  if (!preview || !preview.canRecall) {
    return {
      success: false,
      message:
        preview?.blockingReasons[0] ??
        "Balance recall is unavailable.",
    };
  }

  const hasPendingItems =
    preview.unresolvedRedFlags > 0 ||
    preview.unresolvedYellowFlags > 0 ||
    preview.pendingProofs > 0 ||
    preview.pendingDeductions > 0;

  if (
    hasPendingItems &&
    !input.acknowledgePendingFlags
  ) {
    return {
      success: false,
      message:
        "Review and acknowledge outstanding expenses before continuing.",
    };
  }

  const amount = preview.recallableAmount;

  // Zero-balance wallets can be offboarded
  // without creating an unnecessary transfer.

  if (amount === 0) {
    const updatedDriver: Driver = {
      ...driver,

      isActive: false,

      wallet: {
        ...driver.wallet,
        isActive: false,
      },

      lifecycle: {
        ...driver.lifecycle,

        status: "OFFBOARDED",

        offboardedAt: reference,

        offboardingReason:
          input.reason.trim(),

        events: [
          ...driver.lifecycle.events,

          createLifecycleEvent(
            driver.id,
            "DRIVER_OFFBOARDED",
            "Driver offboarded with zero remaining wallet balance.",
            reference,
            "OWNER"
          ),
        ],
      },
    };

    const updatedState = updateDriverState(
      state,
      updatedDriver,
      reference
    );

    return {
      success: true,

      driver: updatedDriver,

      message:
        "Driver offboarded. No balance recall required.",

      state: {
        ...updatedState,

        vehicles: state.vehicles.map(
          (vehicle) =>
            vehicle.id === driver.vehicleId
              ? {
                  ...vehicle,
                  isActive: false,
                }
              : vehicle
        ),
      },
    };
  }

  if (state.operatingMode !== "WALLET") {
    return {
      success: false,
      message:
        "Corporate recall is unavailable in shadow mode.",
    };
  }

  const recall: WalletRecallRecord = {
    id: generateId("RCL"),

    driverId: driver.id,

    walletId: driver.wallet.id,

    amount,

    walletBalanceBefore:
      driver.wallet.balance,

    destinationBankName:
      preview.destinationBankName,

    destinationMaskedAccount:
      preview.destinationMaskedAccount,

    status: "PENDING",

    initiatedAt: reference,

    expectedSettlementAt:
      addDays(reference, 1),

    settledAt: null,

    failureReason: null,

    referenceNumber:
      generateId("IMPS-RCL"),

    pendingFlagsAtInitiation:
      preview.unresolvedRedFlags +
      preview.unresolvedYellowFlags,

    isSimulated: true,
  };

  const updatedDriver: Driver = {
    ...driver,

    isActive: false,

    wallet: {
      ...driver.wallet,

      isActive: false,

      balance: 0,
    },

    lifecycle: {
      ...driver.lifecycle,

      status: "RECALL_PENDING",

      offboardingReason:
        input.reason.trim(),

      recallHistory: [
        ...driver.lifecycle.recallHistory,
        recall,
      ],

      events: [
        ...driver.lifecycle.events,

        createLifecycleEvent(
          driver.id,
          "RECALL_INITIATED",
          "Unused corporate wallet funds moved into pending recall.",
          reference,
          "OWNER",
          amount,
          recall.id
        ),
      ],
    },
  };

  return {
    success: true,

    driver: updatedDriver,

    message:
      "Recall initiated. Settlement pending.",

    state: updateDriverState(
      state,
      updatedDriver,
      reference
    ),
  };
}

// ============================================================
// 7. Simulate T+1 Recall Settlement
// ============================================================

export function settleDriverRecall(
  state: FieldPayState,
  driverId: string,
  reference: ISODateTime = nowISO()
): DriverLifecycleResult {
  const driver = state.drivers.find(
    (item) => item.id === driverId
  );

  if (!driver || !driver.lifecycle) {
    return {
      success: false,
      message:
        "Driver lifecycle record unavailable.",
    };
  }

  if (
    driver.lifecycle.status !==
    "RECALL_PENDING"
  ) {
    return {
      success: false,
      message:
        "No pending recall exists for this driver.",
    };
  }

  if (state.operatingMode !== "WALLET") {
    return {
      success: false,
      message:
        "Recall settlement is unavailable in shadow mode.",
    };
  }

  const pendingRecalls =
    driver.lifecycle.recallHistory.filter(
      (item) => item.status === "PENDING"
    );

  if (pendingRecalls.length !== 1) {
    return {
      success: false,
      message:
        "A unique pending recall could not be identified.",
    };
  }

  const recall = pendingRecalls[0];

  const bank = state.merchant.bankAccount;

  if (
    recall.driverId !== driver.id ||
    recall.walletId !== driver.wallet.id ||
    !recall.isSimulated ||
    !isValidMoney(recall.amount) ||
    recall.amount <= 0 ||
    recall.amount !== recall.walletBalanceBefore ||
    driver.wallet.balance !== 0 ||
    driver.wallet.isActive ||
    !driver.lifecycle.consent
      .corporateRecallConsent ||
    driver.lifecycle.pendingAuthorizationAmount !==
      0 ||
    recall.destinationBankName !==
      bank.bankName ||
    recall.destinationMaskedAccount !==
      bank.maskedAccountNumber
  ) {
    return {
      success: false,
      message:
        "Recall validation failed. No funds were credited.",
    };
  }

  const updatedBankBalance =
    bank.availableBalance + recall.amount;

  if (
    !Number.isSafeInteger(updatedBankBalance) ||
    updatedBankBalance < 0
  ) {
    return {
      success: false,
      message:
        "Invalid resulting bank balance.",
    };
  }

  const updatedDriver: Driver = {
    ...driver,

    isActive: false,

    wallet: {
      ...driver.wallet,

      balance: 0,

      isActive: false,
    },

    lifecycle: {
      ...driver.lifecycle,

      status: "OFFBOARDED",

      offboardedAt: reference,

      recallHistory:
        driver.lifecycle.recallHistory.map(
          (item) =>
            item.id === recall.id
              ? {
                  ...item,

                  status: "SETTLED" as const,

                  settledAt: reference,
                }
              : item
        ),

      events: [
        ...driver.lifecycle.events,

        createLifecycleEvent(
          driver.id,
          "RECALL_SETTLED",
          "Simulated balance recall credited to the original merchant funding account.",
          reference,
          "SYSTEM",
          recall.amount,
          recall.id
        ),

        createLifecycleEvent(
          driver.id,
          "DRIVER_OFFBOARDED",
          "Driver offboarded. Historical expenses and audit records retained.",
          reference,
          "SYSTEM"
        ),
      ],
    },
  };

  const updatedState = updateDriverState(
    state,
    updatedDriver,
    reference
  );

  return {
    success: true,

    driver: updatedDriver,

    message:
      "Balance recalled successfully. Driver offboarded.",

    state: {
      ...updatedState,

      merchant: {
        ...state.merchant,

        bankAccount: {
          ...bank,

          availableBalance:
            updatedBankBalance,
        },
      },

      vehicles: state.vehicles.map(
        (vehicle) =>
          vehicle.id === driver.vehicleId
            ? {
                ...vehicle,

                isActive: false,
              }
            : vehicle
      ),
    },
  };
}

// ============================================================
// 8. Pending Recall Summary
// ============================================================

export function getTotalPendingRecallAmount(
  state: FieldPayState
): Money {
  return state.drivers.reduce(
    (total, driver) => {
      const pending =
        driver.lifecycle?.recallHistory.filter(
          (item) =>
            item.status === "PENDING"
        ) ?? [];

      return (
        total +
        pending.reduce(
          (sum, recall) =>
            sum + recall.amount,
          0
        )
      );
    },
    0
  );
}