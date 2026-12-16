import type {
  FieldPayState,
  Transaction,
  TransactionId,
  TransactionStatus,
  VerificationResult,
  EvidenceRecord,
  PolicyChangeRecord,
  SpendingPolicy,
  ResolutionRecord,
  OperatingMode,
  ISODateTime,
  EmergencyRequest,
  TripRecord,
} from "../lib/types";

// ============================================================
// Reducer Action Types
// ============================================================

export type FieldPayAction =
  | {
      type: "HYDRATE_STATE";
      payload: FieldPayState;
    }
  | {
      type: "RESET_DEMO";
      payload: FieldPayState;
    }
  | {
      type: "REPLACE_STATE";
      payload: FieldPayState;
    }
  | {
      type: "SET_OPERATING_MODE";
      payload: {
        mode: OperatingMode;
        timestamp: ISODateTime;
      };
    }
  | {
      type: "UPDATE_POLICIES";
      payload: {
        policies: SpendingPolicy[];
        history: PolicyChangeRecord[];
        timestamp: ISODateTime;
      };
    }
  | {
      type: "ADD_SHADOW_TRANSACTION";
      payload: Transaction;
    }
  | {
      type: "UPDATE_TRANSACTION_STATUS";
      payload: {
        transactionId: TransactionId;
        status: TransactionStatus;
        timestamp: ISODateTime;
      };
    }
  | {
      type: "COMPLETE_VERIFICATION";
      payload: {
        transactionId: TransactionId;
        verification: VerificationResult;
        evidence: EvidenceRecord;
        timestamp: ISODateTime;
      };
    }
  | {
      type: "RESOLVE_TRANSACTION";
      payload: {
        transactionId: TransactionId;
        resolution: ResolutionRecord;
      };
    }
  | {
      type: "UPDATE_EMERGENCY_REQUESTS";
      payload: {
        requests: EmergencyRequest[];
        timestamp: ISODateTime;
      };
    }
  | {
      type: "MARK_OVERDUE_PROOFS";
      payload: {
        timestamp: ISODateTime;
      };
    }
  | {
      type: "ADD_TRIP";
      payload: {
        trip: TripRecord;
        timestamp: ISODateTime;
      };
    };

// ============================================================
// Transaction State Transitions
// ============================================================

const ALLOWED_STATUS_TRANSITIONS: Record<
  TransactionStatus,
  TransactionStatus[]
> = {
  PROOF_PENDING: [
    "QUEUED_OFFLINE",
    "VERIFYING",
    "OVERDUE",
  ],

  QUEUED_OFFLINE: [
    "VERIFYING",
    "VERIFICATION_FAILED",
  ],

  VERIFYING: [
    "VERIFIED",
    "VERIFICATION_FAILED",
    "QUEUED_OFFLINE",
  ],

  VERIFIED: [
    "PROOF_REQUESTED",
  ],

  VERIFICATION_FAILED: [
    "VERIFYING",
    "QUEUED_OFFLINE",
    "OVERDUE",
  ],

  PROOF_REQUESTED: [
    "VERIFYING",
    "QUEUED_OFFLINE",
    "OVERDUE",
  ],

  OVERDUE: [
    "VERIFYING",
    "QUEUED_OFFLINE",
  ],
};

// ============================================================
// Status Transition Validation
// ============================================================

export function canTransitionTransaction(
  current: TransactionStatus,
  next: TransactionStatus
): boolean {
  return ALLOWED_STATUS_TRANSITIONS[
    current
  ].includes(next);
}

// ============================================================
// Main Application Reducer
// ============================================================

export function fieldPayReducer(
  state: FieldPayState,
  action: FieldPayAction
): FieldPayState {
  switch (action.type) {
    // --------------------------------------------------------
    // Initialize Application
    // --------------------------------------------------------

    case "HYDRATE_STATE": {
      return action.payload;
    }

    // --------------------------------------------------------
    // Reset Demo
    // --------------------------------------------------------

    case "RESET_DEMO": {
      return action.payload;
    }

    // --------------------------------------------------------
    // Apply Completed Financial Operations
    // --------------------------------------------------------

    case "REPLACE_STATE": {
      return action.payload;
    }

    // --------------------------------------------------------
    // Wallet / Shadow Mode
    // --------------------------------------------------------

    case "SET_OPERATING_MODE": {
      if (
        state.operatingMode === action.payload.mode
      ) {
        return state;
      }

      return {
        ...state,

        operatingMode: action.payload.mode,

        lastUpdatedAt: action.payload.timestamp,
      };
    }

    // --------------------------------------------------------
    // Apply AI or Manual Spending Policies
    // --------------------------------------------------------

    case "UPDATE_POLICIES": {
      const {
        policies,
        history,
        timestamp,
      } = action.payload;

      const policyMap = new Map(
        policies.map((policy) => [
          policy.driverId,
          policy,
        ])
      );

      const updatedDrivers = state.drivers.map(
        (driver) => {
          const updatedPolicy = policyMap.get(
            driver.id
          );

          if (!updatedPolicy) {
            return driver;
          }

          return {
            ...driver,
            policy: updatedPolicy,
          };
        }
      );

      return {
        ...state,

        drivers: updatedDrivers,

        policyHistory: [
          ...history,
          ...state.policyHistory,
        ],

        lastUpdatedAt: timestamp,
      };
    }

    // --------------------------------------------------------
    // Shadow-Mode Expense
    // --------------------------------------------------------

    case "ADD_SHADOW_TRANSACTION": {
      const transaction = action.payload;

      if (
        state.operatingMode !== "SHADOW" ||
        transaction.operatingMode !== "SHADOW"
      ) {
        return state;
      }

      if (
        transaction.paymentRail !== "CASH" &&
        transaction.paymentRail !== "EXTERNAL_UPI"
      ) {
        return state;
      }

      const duplicate = state.transactions.some(
        (item) =>
          item.id === transaction.id ||
          item.paymentRequestId ===
            transaction.paymentRequestId
      );

      if (duplicate) {
        return state;
      }

      return {
        ...state,

        transactions: [
          transaction,
          ...state.transactions,
        ],

        lastUpdatedAt: transaction.createdAt,
      };
    }

    // --------------------------------------------------------
    // Proof Submission Status
    // --------------------------------------------------------

    case "UPDATE_TRANSACTION_STATUS": {
      const {
        transactionId,
        status,
        timestamp,
      } = action.payload;

      const transaction = state.transactions.find(
        (item) => item.id === transactionId
      );

      if (!transaction) {
        return state;
      }

      if (
        status === "VERIFIED" ||
        status === "PROOF_REQUESTED"
      ) {
        return state;
      }

      if (
        !canTransitionTransaction(
          transaction.status,
          status
        )
      ) {
        return state;
      }

      return {
        ...state,

        transactions: state.transactions.map(
          (item) =>
            item.id === transactionId
              ? {
                  ...item,
                  status,
                  updatedAt: timestamp,
                }
              : item
        ),

        lastUpdatedAt: timestamp,
      };
    }

    // --------------------------------------------------------
    // Complete Real AI Verification
    // --------------------------------------------------------

    case "COMPLETE_VERIFICATION": {
      const {
        transactionId,
        verification,
        evidence,
        timestamp,
      } = action.payload;

      const transaction = state.transactions.find(
        (item) => item.id === transactionId
      );

      if (
        !transaction ||
        transaction.status !== "VERIFYING"
      ) {
        return state;
      }

      if (
        !verification.dpdpAudit.consentGiven ||
        !evidence.receiptHash ||
        evidence.receiptHash !==
          verification.receiptHash
      ) {
        return state;
      }

      const updatedTransaction: Transaction = {
        ...transaction,

        status: "VERIFIED",

        evidence,
        verification,

        ownerResolution:
          verification.bucket === "GREEN"
            ? "AUTO_CLEARED"
            : "PENDING",

        updatedAt: timestamp,
      };

      return {
        ...state,

        transactions: state.transactions.map(
          (item) =>
            item.id === transactionId
              ? updatedTransaction
              : item
        ),

        lastUpdatedAt: timestamp,
      };
    }

    // --------------------------------------------------------
    // Owner Audit Resolution
    // --------------------------------------------------------

    case "RESOLVE_TRANSACTION": {
      const {
        transactionId,
        resolution,
      } = action.payload;

      const transaction = state.transactions.find(
        (item) => item.id === transactionId
      );

      if (
        !transaction ||
        !transaction.verification ||
        transaction.status !== "VERIFIED" ||
        resolution.transactionId !== transactionId
      ) {
        return state;
      }

      if (
        transaction.ownerResolution !== "PENDING" &&
        transaction.ownerResolution !== "UNDER_REVIEW"
      ) {
        return state;
      }

      const bucket =
        transaction.verification.bucket;

      const allowedYellowActions = [
        "GRACE_PASSED",
        "APPROVED",
        "CLEARER_PHOTO_REQUESTED",
      ];

      const allowedRedActions = [
        "UNDER_REVIEW",
        "OVERRIDDEN",
      ];

      if (
        bucket === "GREEN" ||
        (
          bucket === "YELLOW" &&
          !allowedYellowActions.includes(
            resolution.action
          )
        ) ||
        (
          bucket === "RED" &&
          !allowedRedActions.includes(
            resolution.action
          )
        )
      ) {
        return state;
      }

      const alreadyRecorded =
        transaction.resolutionHistory.some(
          (item) => item.id === resolution.id
        );

      if (alreadyRecorded) {
        return state;
      }

      const updatedTransaction: Transaction = {
        ...transaction,

        ownerResolution: resolution.action,

        status:
          resolution.action ===
          "CLEARER_PHOTO_REQUESTED"
            ? "PROOF_REQUESTED"
            : "VERIFIED",

        resolutionHistory: [
          ...transaction.resolutionHistory,
          resolution,
        ],

        updatedAt: resolution.resolvedAt,
      };

      return {
        ...state,

        transactions: state.transactions.map(
          (item) =>
            item.id === transactionId
              ? updatedTransaction
              : item
        ),

        lastUpdatedAt: resolution.resolvedAt,
      };
    }

    // --------------------------------------------------------
    // Emergency Requests
    // --------------------------------------------------------

    case "UPDATE_EMERGENCY_REQUESTS": {
      return {
        ...state,

        emergencyRequests: action.payload.requests,

        lastUpdatedAt: action.payload.timestamp,
      };
    }

    // --------------------------------------------------------
    // Expired Proof Deadlines
    // --------------------------------------------------------

    case "MARK_OVERDUE_PROOFS": {
      const { timestamp } = action.payload;

      const currentTime = new Date(
        timestamp
      ).getTime();

      let changed = false;

      const transactions = state.transactions.map(
        (transaction): Transaction => {
          const eligible =
            transaction.status === "PROOF_PENDING" ||
            transaction.status === "PROOF_REQUESTED" ||
            transaction.status ===
              "VERIFICATION_FAILED";

          if (!eligible) {
            return transaction;
          }

          const deadline = new Date(
            transaction.proofDeadline
          ).getTime();

          if (currentTime < deadline) {
            return transaction;
          }

          changed = true;

          return {
            ...transaction,

            status: "OVERDUE",

            updatedAt: timestamp,
          };
        }
      );

      if (!changed) {
        return state;
      }

      return {
        ...state,

        transactions,

        lastUpdatedAt: timestamp,
      };
    }

    // --------------------------------------------------------
    // Add New Vehicle Trip
    // --------------------------------------------------------

    case "ADD_TRIP": {
      const { trip, timestamp } = action.payload;

      const existingTrip = state.trips.some(
        (item) => item.id === trip.id
      );

      if (existingTrip) {
        return state;
      }

      const vehicle = state.vehicles.find(
        (item) => item.id === trip.vehicleId
      );

      if (
        !vehicle ||
        trip.distanceKm <= 0 ||
        trip.dieselSpend < 0 ||
        trip.openingOdometerKm !==
          vehicle.currentOdometerKm ||
        trip.closingOdometerKm -
          trip.openingOdometerKm !==
          trip.distanceKm
      ) {
        return state;
      }

      return {
        ...state,

        trips: [
          ...state.trips,
          trip,
        ],

        vehicles: state.vehicles.map(
          (item) =>
            item.id === trip.vehicleId
              ? {
                  ...item,

                  currentOdometerKm:
                    trip.closingOdometerKm,
                }
              : item
        ),

        lastUpdatedAt: timestamp,
      };
    }

    // --------------------------------------------------------
    // Unknown Action
    // --------------------------------------------------------

    default:
      return state;
  }
}