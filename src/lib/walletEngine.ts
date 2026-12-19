import type {
  FieldPayState,
  Driver,
  DriverWallet,
  PaymentRequest,
  Transaction,
  EmergencyRequest,
  PolicyViolation,
  Money,
  ISODateTime,
} from "./types";

import {
  EMERGENCY_CONFIG,
  MINUTE_MS,
  VERIFICATION_RULES,
} from "./constants";

import {
  validatePayment,
  isOverridableViolation,
} from "./policyEngine";

import {
  generateId,
  nowISO,
  addHours,
  isValidMoney,
  sumMoney,
} from "./utils";

// ============================================================
// Driver Lifecycle Payment Restrictions
// ============================================================

export function getDriverPaymentRestriction(
  driver: Driver
): PolicyViolation | null {
  const status = driver.lifecycle?.status;

  if (status === "OFFBOARDED") {
    return {
      code: "WALLET_INACTIVE",

      title: "Driver offboarded",

      message:
        "This driver is no longer authorised to use the merchant wallet.",

      canRequestEmergencyUnlock: false,
    };
  }

  if (status === "RECALL_PENDING") {
    return {
      code: "WALLET_INACTIVE",

      title: "Balance recall in progress",

      message:
        "Wallet payments are disabled while the remaining balance is returned to the merchant.",

      canRequestEmergencyUnlock: false,
    };
  }

  if (status === "FROZEN") {
    return {
      code: "WALLET_INACTIVE",

      title: "Wallet frozen",

      message:
        "The merchant has suspended Wallet-on-UPI and RuPay card payments.",

      canRequestEmergencyUnlock: false,
    };
  }

  if (
    status === "VERIFICATION_PENDING" ||
    driver.wallet.kycStatus !==
      "FULL_KYC_VERIFIED"
  ) {
    return {
      code: "KYC_REQUIRED",

      title: "Verification pending",

      message:
        "Complete V-CIP verification and programme consent before making payments.",

      canRequestEmergencyUnlock: false,
    };
  }

  if (
    !driver.isActive ||
    !driver.wallet.isActive
  ) {
    return {
      code: "WALLET_INACTIVE",

      title: "Wallet unavailable",

      message:
        "This wallet is currently inactive.",

      canRequestEmergencyUnlock: false,
    };
  }

  if (
    driver.lifecycle &&
    (
      status !== "ACTIVE" ||
      !driver.lifecycle.consent.dpdpConsent
    )
  ) {
    return {
      code: "WALLET_INACTIVE",

      title: "Wallet activation incomplete",

      message:
        "Complete driver verification and consent before using this wallet.",

      canRequestEmergencyUnlock: false,
    };
  }

  return null;
}

// ============================================================
// Wallet Engine Result Types
// ============================================================

export type WalletOperationResult =
  | {
      success: true;
      state: FieldPayState;
      transaction: Transaction;
    }
  | {
      success: false;
      message: string;
      violations: PolicyViolation[];
    };

export type EmergencyOperationResult =
  | {
      success: true;
      state: FieldPayState;
      request: EmergencyRequest;
    }
  | {
      success: false;
      message: string;
    };

// ============================================================
// Wallet Helpers
// ============================================================

export function getTotalWalletBalance(
  drivers: Driver[]
): Money {
  return sumMoney(
    drivers.map((driver) => driver.wallet.balance)
  );
}

export function getWalletAvailableCapacity(
  wallet: DriverWallet
): Money {
  return Math.max(
    0,
    wallet.maximumBalance - wallet.balance
  );
}

export function getDriverById(
  state: FieldPayState,
  driverId: string
): Driver | undefined {
  return state.drivers.find(
    (driver) => driver.id === driverId
  );
}

// ============================================================
// Wallet Debit
// ============================================================

export function debitWallet(
  wallet: DriverWallet,
  amount: Money
): DriverWallet {
  if (!isValidMoney(amount) || amount <= 0) {
    throw new Error("Invalid debit amount.");
  }

  if (!wallet.isActive) {
    throw new Error("Wallet is inactive.");
  }

  if (wallet.kycStatus !== "FULL_KYC_VERIFIED") {
    throw new Error("Wallet verification required.");
  }

  if (amount > wallet.balance) {
    throw new Error("Insufficient wallet balance.");
  }

  return {
    ...wallet,
    balance: wallet.balance - amount,
  };
}

// ============================================================
// Wallet Credit
// ============================================================

export function creditWallet(
  wallet: DriverWallet,
  amount: Money,
  reference: ISODateTime = nowISO()
): DriverWallet {
  if (!isValidMoney(amount) || amount <= 0) {
    throw new Error("Invalid funding amount.");
  }

  if (!wallet.isActive) {
    throw new Error("Wallet is inactive.");
  }

  if (wallet.kycStatus !== "FULL_KYC_VERIFIED") {
    throw new Error("Wallet verification required.");
  }

  if (
    amount > getWalletAvailableCapacity(wallet)
  ) {
    throw new Error(
      "Funding would exceed the wallet balance limit."
    );
  }

  return {
    ...wallet,
    balance: wallet.balance + amount,
    lastFundedAt: reference,
  };
}

// ============================================================
// Emergency Request Matching
// ============================================================

function matchesOriginalPayment(
  original: PaymentRequest,
  current: PaymentRequest
): boolean {
  return (
    original.id === current.id &&
    original.driverId === current.driverId &&
    original.vehicleId === current.vehicleId &&
    original.amount === current.amount &&
    original.category === current.category &&
    original.paymentRail === current.paymentRail &&
    original.merchantName.trim() ===
      current.merchantName.trim() &&
    original.merchantCity.trim() ===
      current.merchantCity.trim() &&
    original.transactionTime ===
      current.transactionTime &&
    original.simulatedTime === current.simulatedTime
  );
}

// ============================================================
// Emergency Expiry
// ============================================================

export function isEmergencyExpired(
  request: EmergencyRequest,
  reference: ISODateTime = nowISO()
): boolean {
  if (!request.expiresAt) {
    return false;
  }

  return (
    new Date(reference).getTime() >=
    new Date(request.expiresAt).getTime()
  );
}

export function expireEmergencyRequests(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
): FieldPayState {
  const requests = state.emergencyRequests.map(
    (request): EmergencyRequest => {
      const canExpire =
        request.status === "PENDING" ||
        request.status === "APPROVED";

      if (
        canExpire &&
        isEmergencyExpired(request, reference)
      ) {
        return {
          ...request,
          status: "EXPIRED",
          resolvedAt: reference,
        };
      }

      return request;
    }
  );

  return {
    ...state,
    emergencyRequests: requests,
  };
}

// ============================================================
// Create Emergency Unlock Request
// ============================================================

export function requestEmergencyUnlock(
  state: FieldPayState,
  payment: PaymentRequest,
  reason: string,
  reference: ISODateTime = nowISO()
): EmergencyOperationResult {
  const driver = getDriverById(
    state,
    payment.driverId
  );

  if (state.operatingMode !== "WALLET") {
    return {
      success: false,
      message:
        "Emergency unlocks are unavailable in shadow mode.",
    };
  }

  if (
    !driver ||
    driver.vehicleId !== payment.vehicleId
  ) {
    return {
      success: false,
      message: "Driver or vehicle not found.",
    };
  }

  const restriction =
  getDriverPaymentRestriction(driver);

if (restriction) {
  return {
    success: false,
    message: restriction.message,
  };
}

  if (!reason.trim()) {
    return {
      success: false,
      message:
        "Enter a short reason for the emergency.",
    };
  }

  if (
    reason.trim().length >
    EMERGENCY_CONFIG.MAX_REASON_LENGTH
  ) {
    return {
      success: false,
      message:
        "Emergency reason exceeds the character limit.",
    };
  }

  const validation = validatePayment(
    driver,
    payment,
    state.transactions
  );

  if (!validation.canRequestEmergencyUnlock) {
    return {
      success: false,
      message:
        "This payment is not eligible for an emergency unlock.",
    };
  }

  const existingRequest =
    state.emergencyRequests.find(
      (request) =>
        request.paymentRequest.id === payment.id &&
        (
          request.status === "PENDING" ||
          request.status === "APPROVED"
        ) &&
        !isEmergencyExpired(request, reference)
    );

  if (existingRequest) {
    return {
      success: false,
      message:
        "An active emergency request already exists.",
    };
  }

  const expiresAt = new Date(
    new Date(reference).getTime() +
      EMERGENCY_CONFIG.EXPIRY_MINUTES *
        MINUTE_MS
  ).toISOString();

  const emergencyRequest: EmergencyRequest = {
    id: generateId("EMG"),

    driverId: driver.id,
    vehicleId: driver.vehicleId,

    paymentRequest: {
      ...payment,
      emergencyRequestId: null,
    },

    reason: reason.trim(),

    violations: validation.violations.map(
      (violation) => violation.code
    ),

    status: "PENDING",

    requestedAt: reference,
    resolvedAt: null,
    expiresAt,

    consumedByTransactionId: null,
  };

  return {
    success: true,

    request: emergencyRequest,

    state: {
      ...state,

      emergencyRequests: [
        emergencyRequest,
        ...state.emergencyRequests,
      ],

      lastUpdatedAt: reference,
    },
  };
}

// ============================================================
// Owner Approve / Decline Emergency
// ============================================================

export function resolveEmergencyUnlock(
  state: FieldPayState,
  requestId: string,
  decision: "APPROVED" | "DECLINED",
  reference: ISODateTime = nowISO()
): EmergencyOperationResult {
  const request = state.emergencyRequests.find(
    (item) => item.id === requestId
  );

  if (!request) {
    return {
      success: false,
      message: "Emergency request not found.",
    };
  }

  if (request.status !== "PENDING") {
    return {
      success: false,
      message:
        "This emergency request has already been resolved.",
    };
  }

  if (isEmergencyExpired(request, reference)) {
    return {
      success: false,
      message: "This emergency request has expired.",
    };
  }

  if (decision === "APPROVED") {
  const driver = getDriverById(
    state,
    request.driverId
  );

  if (!driver) {
    return {
      success: false,
      message: "Driver not found.",
    };
  }

  const restriction =
    getDriverPaymentRestriction(driver);

  if (restriction) {
    return {
      success: false,
      message: restriction.message,
    };
  }
}

  const updatedRequest: EmergencyRequest = {
    ...request,

    status: decision,

    resolvedAt: reference,

    expiresAt:
      decision === "APPROVED"
        ? new Date(
            new Date(reference).getTime() +
              EMERGENCY_CONFIG.EXPIRY_MINUTES *
                MINUTE_MS
          ).toISOString()
        : request.expiresAt,
  };

  return {
    success: true,

    request: updatedRequest,

    state: {
      ...state,

      emergencyRequests:
        state.emergencyRequests.map((item) =>
          item.id === requestId
            ? updatedRequest
            : item
        ),

      lastUpdatedAt: reference,
    },
  };
}

// ============================================================
// Validate One-Time Emergency Approval
// ============================================================

export function hasValidEmergencyUnlock(
  state: FieldPayState,
  payment: PaymentRequest,
  violations: PolicyViolation[],
  reference: ISODateTime = nowISO()
): boolean {
  if (!payment.emergencyRequestId) {
    return false;
  }

  const driver = getDriverById(
  state,
  payment.driverId
);

if (
  !driver ||
  getDriverPaymentRestriction(driver)
) {
  return false;
}

  const request = state.emergencyRequests.find(
    (item) =>
      item.id === payment.emergencyRequestId
  );

  if (!request) {
    return false;
  }

  if (
    request.status !== "APPROVED" ||
    request.consumedByTransactionId !== null ||
    isEmergencyExpired(request, reference)
  ) {
    return false;
  }

  if (
    !matchesOriginalPayment(
      request.paymentRequest,
      payment
    )
  ) {
    return false;
  }

  return violations.every(
    (violation) =>
      isOverridableViolation(violation.code) &&
      request.violations.includes(violation.code)
  );
}

// ============================================================
// Main Wallet Payment Execution
// ============================================================

export function processWalletPayment(
  state: FieldPayState,
  payment: PaymentRequest,
  reference: ISODateTime = nowISO()
): WalletOperationResult {
  if (state.operatingMode !== "WALLET") {
    return {
      success: false,
      message:
        "Wallet payments are disabled in shadow mode.",
      violations: [],
    };
  }

  const driver = getDriverById(
    state,
    payment.driverId
  );

  if (!driver) {
    return {
      success: false,
      message: "Driver not found.",
      violations: [],
    };
  }

  if (
    driver.vehicleId !== payment.vehicleId
  ) {
    return {
      success: false,
      message: "Vehicle assignment mismatch.",
      violations: [],
    };
  }

  const restriction =
  getDriverPaymentRestriction(driver);

if (restriction) {
  return {
    success: false,

    message: restriction.message,

    violations: [restriction],
  };
}

  const validation = validatePayment(
    driver,
    payment,
    state.transactions
  );

  const emergencyApproved =
    hasValidEmergencyUnlock(
      state,
      payment,
      validation.violations,
      reference
    );

  if (
    payment.emergencyRequestId &&
    !emergencyApproved
  ) {
    return {
      success: false,
      message:
        "Emergency approval is invalid, expired or already used.",
      violations: [
        {
          code: "INVALID_EMERGENCY_UNLOCK",
          title: "Invalid emergency approval",
          message:
            "Request a new approval for this payment.",
          canRequestEmergencyUnlock: false,
        },
      ],
    };
  }

  if (
    !validation.allowed &&
    !emergencyApproved
  ) {
    return {
      success: false,

      message:
        validation.violations[0]?.message ??
        "Payment blocked by spending policy.",

      violations: validation.violations,
    };
  }

  // ----------------------------------------------------------
  // Debit the Driver Wallet
  // ----------------------------------------------------------

  const updatedWallet = debitWallet(
    driver.wallet,
    payment.amount
  );

  // ----------------------------------------------------------
  // Create Transaction & Proof Window
  // ----------------------------------------------------------

  const transaction: Transaction = {
    id: generateId("TXN"),

    paymentRequestId: payment.id,

    merchantId: state.merchant.id,

    driverId: driver.id,
    vehicleId: driver.vehicleId,

    merchantName: payment.merchantName.trim(),

    merchantCity: payment.merchantCity.trim(),

    category: payment.category,

    amount: payment.amount,

    paymentRail: payment.paymentRail,

    operatingMode: "WALLET",

    walletBalanceAfter: updatedWallet.balance,

    transactionTime: payment.transactionTime,

    proofRequired: validation.requiresPhoto,

    proofDeadline: addHours(
      reference,
      VERIFICATION_RULES.PROOF_WINDOW_HOURS
    ),

    status: "PROOF_PENDING",

    evidence: null,
    verification: null,

    ownerResolution: "PENDING",

    resolutionHistory: [],

    emergencyRequestId:
      payment.emergencyRequestId,

    source: "LIVE_DEMO",

    createdAt: reference,
    updatedAt: reference,
  };

  // ----------------------------------------------------------
  // Update Driver Balance
  // ----------------------------------------------------------

  const updatedDrivers = state.drivers.map(
    (item): Driver =>
      item.id === driver.id
        ? {
            ...item,
            wallet: updatedWallet,
          }
        : item
  );

  // ----------------------------------------------------------
  // Consume One-Time Emergency Approval
  // ----------------------------------------------------------

  const updatedEmergencyRequests =
    state.emergencyRequests.map(
      (request): EmergencyRequest => {
        if (
          emergencyApproved &&
          request.id === payment.emergencyRequestId
        ) {
          return {
            ...request,
            status: "CONSUMED",
            consumedByTransactionId: transaction.id,
          };
        }

        return request;
      }
    );

  // ----------------------------------------------------------
  // Return Updated Application State
  // ----------------------------------------------------------

  return {
    success: true,

    transaction,

    state: {
      ...state,

      drivers: updatedDrivers,

      transactions: [
        transaction,
        ...state.transactions,
      ],

      emergencyRequests:
        updatedEmergencyRequests,

      lastUpdatedAt: reference,
    },
  };
}