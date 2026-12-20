"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type {
  FieldPayState,
  FieldPayUIState,
  ViewMode,
  OwnerTab,
  OperatingMode,
  PaymentRequest,
  FundingRail,
  PolicyChanges,
  PolicyTarget,
  PolicyChangeRecord,
  SpendingPolicy,
  Transaction,
  TransactionStatus,
  VerificationResult,
  EvidenceRecord,
  OwnerResolution,
  ResolutionRecord,
  ToastNotification,
  ToastType,
  Money,
} from "../lib/types";

import {
  DEMO_CONFIG,
  UI_CONFIG,
} from "../lib/constants";

import {
  generateId,
  nowISO,
  getErrorMessage,
} from "../lib/utils";

import {
  loadAppState,
  saveAppState,
  resetDemoStorage,
} from "../lib/storage";

import {
  fieldPayReducer,
  type FieldPayAction,
} from "./fieldPayReducer";

import {
  processWalletPayment,
  requestEmergencyUnlock,
  resolveEmergencyUnlock,
  expireEmergencyRequests,
  type WalletOperationResult,
  type EmergencyOperationResult,
} from "../lib/walletEngine";

import {
  runMondayBatch,
  scheduleDeduction,
  type FundingOperationResult,
  type DeductionOperationResult,
} from "../lib/fundingEngine";

import {
  applyPolicyChanges,
} from "../lib/policyEngine";

import type {
  AddDriverInput,
  DriverVerificationInput,
  OffboardDriverInput,
} from "../lib/types";

import {
  registerDriver,
  verifyDriverOnboarding,
  fundNewDriverWallet,
  freezeDriverWallet,
  initiateDriverOffboarding,
  settleDriverRecall,
  createPhoneFingerprint,
  getDriverLifecycleStatus,
  type DriverLifecycleResult,
} from "../lib/driverLifecycleEngine";

// ============================================================
// Context Interface
// ============================================================

export interface FieldPayContextValue {
  state: FieldPayState;

  ui: FieldPayUIState;

  toasts: ToastNotification[];

  isResetting: boolean;

  setViewMode: (mode: ViewMode) => void;

  setOwnerTab: (tab: OwnerTab) => void;

  selectDriver: (driverId: string) => void;

  selectTransaction: (
    transactionId: string | null
  ) => void;

  setJudgeGuideOpen: (open: boolean) => void;

  setOfflineMode: (offline: boolean) => void;

  setOperatingMode: (mode: OperatingMode) => void;

  makePayment: (
    payment: PaymentRequest
  ) => WalletOperationResult;

  requestEmergency: (
    payment: PaymentRequest,
    reason: string
  ) => EmergencyOperationResult;

  resolveEmergency: (
    requestId: string,
    decision: "APPROVED" | "DECLINED"
  ) => EmergencyOperationResult;

  executeFunding: (
  rail?: FundingRail,
  edits?: ReadonlyMap<string, Money>,
  reviewedKey?: string
) => FundingOperationResult;

  createDeduction: (
    transactionId: string,
    amount: Money,
    reason: string
  ) => DeductionOperationResult;

  updatePolicies: (
    target: PolicyTarget,
    changes: PolicyChanges,
    source: SpendingPolicy["updatedBy"],
    summary: string,
    originalCommand?: string
  ) => boolean;

  addShadowTransaction: (
    transaction: Transaction
  ) => boolean;

  updateTransactionStatus: (
    transactionId: string,
    status: TransactionStatus
  ) => boolean;

  completeVerification: (
    transactionId: string,
    verification: VerificationResult,
    evidence: EvidenceRecord
  ) => boolean;

  resolveTransaction: (
    transactionId: string,
    action: OwnerResolution,
    note?: string
  ) => boolean;

  showToast: (
    type: ToastType,
    title: string,
    description?: string
  ) => void;

  dismissToast: (id: string) => void;

  addDriver: (
  input: AddDriverInput
) => Promise<DriverLifecycleResult>;

verifyDriver: (
  input: DriverVerificationInput
) => DriverLifecycleResult;

fundNewDriver: (
  driverId: string,
  fundingAmount?: Money
) => DriverLifecycleResult;

freezeDriver: (
  driverId: string
) => DriverLifecycleResult;

offboardDriver: (
  input: OffboardDriverInput
) => DriverLifecycleResult;

settleRecall: (
  driverId: string
) => DriverLifecycleResult;

  resetDemo: () => Promise<void>;
}

// ============================================================
// Context
// ============================================================

export const FieldPayContext =
  createContext<FieldPayContextValue | null>(null);

// ============================================================
// Initial UI State
// ============================================================

function createInitialUI(): FieldPayUIState {
  return {
    viewMode: "split",

    activeOwnerTab: "overview",

    selectedDriverId:
      DEMO_CONFIG.DEFAULT_DRIVER_ID,

    selectedTransactionId: null,

    isOfflineMode: false,

    isJudgeGuideOpen: false,

    isHydrated: false,
  };
}

// ============================================================
// Provider
// ============================================================

export function FieldPayProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [state, setState] =
    useState<FieldPayState | null>(null);

  const [ui, setUI] =
    useState<FieldPayUIState>(createInitialUI);

  const [toasts, setToasts] =
    useState<ToastNotification[]>([]);

  const [isResetting, setIsResetting] =
    useState(false);

  const stateRef =
    useRef<FieldPayState | null>(null);

  const resettingRef = useRef(false);

  const toastTimers = useRef<
    Map<string, ReturnType<typeof setTimeout>>
  >(new Map());

  // ==========================================================
  // Toast Notifications
  // ==========================================================

  const dismissToast = useCallback(
    (id: string) => {
      const timer = toastTimers.current.get(id);

      if (timer) {
        clearTimeout(timer);

        toastTimers.current.delete(id);
      }

      setToasts((current) =>
        current.filter((toast) => toast.id !== id)
      );
    },
    []
  );

  const showToast = useCallback(
    (
      type: ToastType,
      title: string,
      description?: string
    ) => {
      const id = generateId("TOAST");

      const toast: ToastNotification = {
        id,
        type,
        title,
        description,
        duration: UI_CONFIG.TOAST_DURATION_MS,
      };

      setToasts((current) =>
        [...current, toast].slice(-4)
      );

      const timer = setTimeout(() => {
        dismissToast(id);
      }, UI_CONFIG.TOAST_DURATION_MS);

      toastTimers.current.set(id, timer);
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = toastTimers.current;

    return () => {
      timers.forEach((timer) => {
        clearTimeout(timer);
      });

      timers.clear();
    };
  }, []);

  // ==========================================================
  // Initial Hydration
  // ==========================================================

  useEffect(() => {
    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) {
        return;
      }

      const storedState = loadAppState();

      const restoredState: FieldPayState = {
        ...storedState,

        transactions: storedState.transactions.map(
          (transaction) =>
            transaction.status === "VERIFYING"
              ? {
                  ...transaction,

                  status:
                    "VERIFICATION_FAILED" as const,
                }
              : transaction
        ),
      };

      const currentState = expireEmergencyRequests(
        restoredState
      );

      const hydratedState = fieldPayReducer(
        currentState,
        {
          type: "MARK_OVERDUE_PROOFS",

          payload: {
            timestamp: nowISO(),
          },
        }
      );

      stateRef.current = hydratedState;

      setState(hydratedState);

      const isDesktop =
        window.innerWidth >=
        UI_CONFIG.DESKTOP_BREAKPOINT;

      setUI((current) => ({
        ...current,

        viewMode: isDesktop ? "split" : "owner",

        isHydrated: true,
      }));

      if (!saveAppState(hydratedState)) {
        showToast(
          "WARNING",
          "Browser storage unavailable",
          "Changes may be lost after refreshing."
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [showToast]);

  // ==========================================================
  // Central State Update
  // ==========================================================

  const commitState = useCallback(
    (action: FieldPayAction): boolean => {
      const current = stateRef.current;

      if (!current || resettingRef.current) {
        return false;
      }

      const next = fieldPayReducer(
        current,
        action
      );

      if (next === current) {
        return false;
      }

      stateRef.current = next;

      setState(next);

      const saved = saveAppState(next);

      if (!saved) {
        showToast(
          "WARNING",
          "Changes could not be saved",
          "Your browser storage may be full."
        );
      }

      return true;
    },
    [showToast]
  );

  // ==========================================================
  // Automatic Deadline Monitoring
  // ==========================================================

  useEffect(() => {
    if (!ui.isHydrated) {
      return;
    }

    const interval = window.setInterval(() => {
      const current = stateRef.current;

      if (!current || resettingRef.current) {
        return;
      }

      const timestamp = nowISO();

      const expiredState =
        expireEmergencyRequests(
          current,
          timestamp
        );

      const emergencyChanged =
        expiredState.emergencyRequests.some(
          (request, index) =>
            request.status !==
            current.emergencyRequests[index]?.status
        );

      if (emergencyChanged) {
        commitState({
          type: "UPDATE_EMERGENCY_REQUESTS",

          payload: {
            requests:
              expiredState.emergencyRequests,
            timestamp,
          },
        });
      }

      commitState({
        type: "MARK_OVERDUE_PROOFS",

        payload: {
          timestamp,
        },
      });
    }, 30000);

    return () => {
      window.clearInterval(interval);
    };
  }, [ui.isHydrated, commitState]);

  // ==========================================================
  // View Controls
  // ==========================================================

  const setViewMode = useCallback(
    (mode: ViewMode) => {
      setUI((current) => ({
        ...current,
        viewMode: mode,
      }));
    },
    []
  );

  const setOwnerTab = useCallback(
    (tab: OwnerTab) => {
      setUI((current) => ({
        ...current,

        activeOwnerTab: tab,
        selectedTransactionId: null,
      }));
    },
    []
  );

  const selectDriver = useCallback(
    (driverId: string) => {
      const exists = stateRef.current?.drivers.some(
        (driver) => driver.id === driverId
      );

      if (!exists) {
        return;
      }

      setUI((current) => ({
        ...current,
        selectedDriverId: driverId,
      }));
    },
    []
  );

  const selectTransaction = useCallback(
    (transactionId: string | null) => {
      setUI((current) => ({
        ...current,
        selectedTransactionId: transactionId,
      }));
    },
    []
  );

  const setJudgeGuideOpen = useCallback(
    (open: boolean) => {
      setUI((current) => ({
        ...current,
        isJudgeGuideOpen: open,
      }));
    },
    []
  );

  const setOfflineMode = useCallback(
    (offline: boolean) => {
      setUI((current) => ({
        ...current,
        isOfflineMode: offline,
      }));

      showToast(
        offline ? "INFO" : "SUCCESS",

        offline
          ? "Highway offline mode enabled"
          : "Connection restored",

        offline
          ? "Proof submissions will be saved locally."
          : "Queued submissions can now sync."
      );
    },
    [showToast]
  );

  const setOperatingMode = useCallback(
    (mode: OperatingMode) => {
      const changed = commitState({
        type: "SET_OPERATING_MODE",

        payload: {
          mode,
          timestamp: nowISO(),
        },
      });

      if (changed) {
        showToast(
          "INFO",

          mode === "SHADOW"
            ? "Shadow-mode pilot enabled"
            : "Wallet mode enabled",

          mode === "SHADOW"
            ? "Review external cash and UPI expenses without wallet debits."
            : "Driver wallet payments are active."
        );
      }
    },
    [commitState, showToast]
  );

  // ==========================================================
  // Wallet Payments
  // ==========================================================

  const makePayment = useCallback(
    (
      payment: PaymentRequest
    ): WalletOperationResult => {
      const current = stateRef.current;

      if (!current || resettingRef.current) {
        return {
          success: false,
          message: "Wallet is temporarily unavailable.",
          violations: [],
        };
      }

      const result = processWalletPayment(
        current,
        payment
      );

      if (result.success) {
        commitState({
          type: "REPLACE_STATE",
          payload: result.state,
        });
      }

      return result;
    },
    [commitState]
  );

  // ==========================================================
  // Emergency Unlocks
  // ==========================================================

  const requestEmergency = useCallback(
    (
      payment: PaymentRequest,
      reason: string
    ): EmergencyOperationResult => {
      const current = stateRef.current;

      if (!current || resettingRef.current) {
        return {
          success: false,
          message: "Application is unavailable.",
        };
      }

      const result = requestEmergencyUnlock(
        current,
        payment,
        reason
      );

      if (result.success) {
        commitState({
          type: "REPLACE_STATE",
          payload: result.state,
        });

        showToast(
          "INFO",
          "Emergency request sent",
          "Waiting for owner approval."
        );
      }

      return result;
    },
    [commitState, showToast]
  );

  const resolveEmergency = useCallback(
    (
      requestId: string,
      decision: "APPROVED" | "DECLINED"
    ): EmergencyOperationResult => {
      const current = stateRef.current;

      if (!current || resettingRef.current) {
        return {
          success: false,
          message: "Application is unavailable.",
        };
      }

      const result = resolveEmergencyUnlock(
        current,
        requestId,
        decision
      );

      if (result.success) {
        commitState({
          type: "REPLACE_STATE",
          payload: result.state,
        });

        showToast(
          decision === "APPROVED"
            ? "SUCCESS"
            : "INFO",

          decision === "APPROVED"
            ? "One-time unlock approved"
            : "Emergency request declined",

          decision === "APPROVED"
            ? "The driver can complete this payment."
            : "The existing spending limits remain active."
        );
      }

      return result;
    },
    [commitState, showToast]
  );

  // ==========================================================
// Monday Batch Funding
// ==========================================================

const executeFunding = useCallback(
  (
    rail: FundingRail = "IMPS",
    edits?: ReadonlyMap<string, Money>,
    reviewedKey?: string
  ): FundingOperationResult => {
    const current = stateRef.current;

    if (!current || resettingRef.current) {
      return {
        success: false,
        message: "Application is unavailable.",
      };
    }

    const result = runMondayBatch(
      current,
      rail,
      undefined,
      edits,
      reviewedKey
    );

    if (result.success) {
      commitState({
        type: "REPLACE_STATE",
        payload: result.state,
      });

      showToast(
        "SUCCESS",
        "Monday funding completed",
        "Eligible driver wallets have been updated."
      );
    } else {
      showToast(
        "ERROR",
        "Funding unavailable",
        result.message
      );
    }

    return result;
  },
  [commitState, showToast]
);

  // ==========================================================
  // Expense Deductions
  // ==========================================================

  const createDeduction = useCallback(
    (
      transactionId: string,
      amount: Money,
      reason: string
    ): DeductionOperationResult => {
      const current = stateRef.current;

      if (!current || resettingRef.current) {
        return {
          success: false,
          message: "Application is unavailable.",
        };
      }

      const result = scheduleDeduction(
        current,
        transactionId,
        amount,
        reason
      );

      if (result.success) {
        commitState({
          type: "REPLACE_STATE",
          payload: result.state,
        });

        showToast(
          "SUCCESS",
          "Deduction scheduled",
          "The adjustment will be applied during the next eligible Monday load."
        );
      } else {
        showToast(
          "ERROR",
          "Unable to schedule deduction",
          result.message
        );
      }

      return result;
    },
    [commitState, showToast]
  );

  // ==========================================================
  // AI & Manual Policy Updates
  // ==========================================================

  const updatePolicies = useCallback(
    (
      target: PolicyTarget,
      changes: PolicyChanges,
      source: SpendingPolicy["updatedBy"],
      summary: string,
      originalCommand?: string
    ): boolean => {
      const current = stateRef.current;

      if (!current || resettingRef.current) {
        return false;
      }

      try {
        const affectedDrivers =
          current.drivers.filter(
            (driver) =>
              driver.isActive &&
              driver.wallet.isActive &&
              getDriverLifecycleStatus(driver) ===
                "ACTIVE" &&
              (
                target === "ALL" ||
                driver.id === target
              )
          );

        if (affectedDrivers.length === 0) {
          throw new Error("Driver not found.");
        }

        if (Object.keys(changes).length === 0) {
          throw new Error(
            "No policy changes were provided."
          );
        }

        const timestamp = nowISO();

        const policies: SpendingPolicy[] = [];

        const history: PolicyChangeRecord[] = [];

        for (const driver of affectedDrivers) {
          const updatedPolicy =
            applyPolicyChanges(
              driver.policy,
              changes,
              source,
              timestamp
            );

          policies.push(updatedPolicy);

          history.push({
            id: generateId("POL-HIST"),

            driverId: driver.id,

            previousPolicy: driver.policy,
            updatedPolicy,

            source,

            originalCommand:
              originalCommand ?? null,

            summary,

            changedAt: timestamp,
          });
        }

        const changed = commitState({
          type: "UPDATE_POLICIES",

          payload: {
            policies,
            history,
            timestamp,
          },
        });

        if (changed) {
          showToast(
            "SUCCESS",
            "Spending rules updated",

            affectedDrivers.length === 1
              ? `${affectedDrivers[0].name}'s wallet rules are now active.`
              : `Updated rules for ${affectedDrivers.length} drivers.`
          );
        }

        return changed;
      } catch (error) {
        showToast(
          "ERROR",
          "Unable to update policy",
          getErrorMessage(error)
        );

        return false;
      }
    },
    [commitState, showToast]
  );

  // ==========================================================
  // Shadow Mode
  // ==========================================================

  const addShadowTransaction = useCallback(
    (transaction: Transaction): boolean => {
      return commitState({
        type: "ADD_SHADOW_TRANSACTION",
        payload: transaction,
      });
    },
    [commitState]
  );

  // ==========================================================
  // Transaction Status
  // ==========================================================

  const updateTransactionStatus = useCallback(
    (
      transactionId: string,
      status: TransactionStatus
    ): boolean => {
      return commitState({
        type: "UPDATE_TRANSACTION_STATUS",

        payload: {
          transactionId,
          status,
          timestamp: nowISO(),
        },
      });
    },
    [commitState]
  );

  // ==========================================================
  // Complete AI Verification
  // ==========================================================

  const completeVerification = useCallback(
    (
      transactionId: string,
      verification: VerificationResult,
      evidence: EvidenceRecord
    ): boolean => {
      const changed = commitState({
        type: "COMPLETE_VERIFICATION",

        payload: {
          transactionId,
          verification,
          evidence,
          timestamp: nowISO(),
        },
      });

      if (!changed) {
        return false;
      }

      const bucket = verification.bucket;

      const toastType: ToastType =
        bucket === "GREEN"
          ? "SUCCESS"
          : bucket === "YELLOW"
            ? "WARNING"
            : "ERROR";

      const title =
        bucket === "GREEN"
          ? "Expense verified"
          : bucket === "YELLOW"
            ? "Quick review required"
            : "Expense flagged";

      showToast(
        toastType,
        title,
        verification.summary
      );

      return true;
    },
    [commitState, showToast]
  );

  // ==========================================================
  // Owner Audit Actions
  // ==========================================================

  const resolveTransaction = useCallback(
    (
      transactionId: string,
      action: OwnerResolution,
      note?: string
    ): boolean => {
      const resolution: ResolutionRecord = {
        id: generateId("RES"),

        transactionId,

        action,

        note: note?.trim() || null,

        adjustmentAmount: null,

        resolvedAt: nowISO(),
      };

      const changed = commitState({
        type: "RESOLVE_TRANSACTION",

        payload: {
          transactionId,
          resolution,
        },
      });

      if (!changed) {
        showToast(
          "WARNING",
          "Action unavailable",
          "This expense may already have been resolved."
        );

        return false;
      }

      const messages: Partial<
        Record<OwnerResolution, string>
      > = {
        GRACE_PASSED: "Grace Pass granted",

        APPROVED: "Expense approved",

        CLEARER_PHOTO_REQUESTED:
          "Clearer photo requested",

        UNDER_REVIEW: "Expense marked for review",

        OVERRIDDEN: "Expense cleared by owner",
      };

      showToast(
        "SUCCESS",
        messages[action] ?? "Expense updated"
      );

      return true;
    },
    [commitState, showToast]
  );

  // ==========================================================
  // Reset Demo
  // ==========================================================

  const resetDemo = useCallback(async () => {
    if (resettingRef.current) {
      return;
    }

    resettingRef.current = true;

    setIsResetting(true);

    try {
      const freshState = await resetDemoStorage();

      stateRef.current = freshState;

      setState(freshState);

      setUI({
        ...createInitialUI(),

        viewMode:
          window.innerWidth >=
          UI_CONFIG.DESKTOP_BREAKPOINT
            ? "split"
            : "owner",

        isHydrated: true,
      });

      toastTimers.current.forEach((timer) => {
        clearTimeout(timer);
      });

      toastTimers.current.clear();

      setToasts([]);

      showToast(
        "SUCCESS",
        "Demo reset successfully",
        "Original fleet data and wallet balances restored."
      );
    } catch (error) {
      showToast(
        "ERROR",
        "Unable to reset demo",
        getErrorMessage(error)
      );
    } finally {
      resettingRef.current = false;

      setIsResetting(false);
    }
  }, [showToast]);

  // ============================================================
// Driver Lifecycle Operations
// ============================================================

const runDriverOperation = useCallback(
  (
    operation: (
      current: FieldPayState
    ) => DriverLifecycleResult,

    successTitle: string
  ): DriverLifecycleResult => {
    const current = stateRef.current;

    if (!current || resettingRef.current) {
      return {
        success: false,

        message:
          "Application is temporarily unavailable.",
      };
    }

    try {
      const result = operation(current);

      if (!result.success) {
        showToast(
          "ERROR",
          "Unable to complete request",
          result.message
        );

        return result;
      }

      const committed = commitState({
        type: "REPLACE_STATE",

        payload: result.state,
      });

      if (!committed) {
        return {
          success: false,

          message:
            "Unable to update driver records.",
        };
      }

      showToast(
        "SUCCESS",
        successTitle,
        result.message
      );

      return result;
    } catch (error) {
      const message = getErrorMessage(error);

      showToast(
        "ERROR",
        "Driver operation failed",
        message
      );

      return {
        success: false,
        message,
      };
    }
  },
  [commitState, showToast]
);

// ============================================================
// Add Driver
// ============================================================

const addDriver = useCallback(
  async (
    input: AddDriverInput
  ): Promise<DriverLifecycleResult> => {
    try {
      const initialState = stateRef.current;

      if (
        !initialState ||
        resettingRef.current
      ) {
        return {
          success: false,

          message:
            "Application is temporarily unavailable.",
        };
      }

      const phoneFingerprint =
        await createPhoneFingerprint(
          input.phoneNumber
        );

      return runDriverOperation(
        (current) => {
          if (
            current.initializedAt !==
            initialState.initializedAt
          ) {
            return {
              success: false,

              message:
                "The demo was reset. Please add the driver again.",
            };
          }

          return registerDriver(
            current,
            input,
            phoneFingerprint
          );
        },

        "Driver added"
      );
    } catch (error) {
      const message = getErrorMessage(error);

      showToast(
        "ERROR",
        "Unable to add driver",
        message
      );

      return {
        success: false,
        message,
      };
    }
  },
  [runDriverOperation, showToast]
);

// ============================================================
// Simulated V-CIP Verification
// ============================================================

const verifyDriver = useCallback(
  (
    input: DriverVerificationInput
  ): DriverLifecycleResult => {
    return runDriverOperation(
      (current) =>
        verifyDriverOnboarding(
          current,
          input
        ),

      "Driver verification completed"
    );
  },
  [runDriverOperation]
);

// ============================================================
// Initial Wallet Funding
// ============================================================

const fundNewDriver = useCallback(
  (
    driverId: string,
    fundingAmount?: Money
  ): DriverLifecycleResult => {
    return runDriverOperation(
      (current) =>
        fundNewDriverWallet(
          current,
          driverId,
          fundingAmount
        ),

      "Initial wallet funding completed"
    );
  },
  [runDriverOperation]
);

// ============================================================
// Freeze Driver Wallet
// ============================================================

const freezeDriver = useCallback(
  (
    driverId: string
  ): DriverLifecycleResult => {
    const result = runDriverOperation(
      (current) =>
        freezeDriverWallet(
          current,
          driverId
        ),

      "Wallet frozen"
    );

    if (result.success) {
      const replacement =
        result.state.drivers.find(
          (driver) =>
            driver.id !== driverId &&
            driver.isActive &&
            driver.wallet.isActive &&
            getDriverLifecycleStatus(driver) ===
              "ACTIVE"
        );

      if (replacement) {
        setUI((current) =>
          current.selectedDriverId === driverId
            ? {
                ...current,

                selectedDriverId:
                  replacement.id,
              }
            : current
        );
      }
    }

    return result;
  },
  [runDriverOperation]
);

// ============================================================
// Driver Offboarding & Recall Initiation
// ============================================================

const offboardDriver = useCallback(
  (
    input: OffboardDriverInput
  ): DriverLifecycleResult => {
    return runDriverOperation(
      (current) =>
        initiateDriverOffboarding(
          current,
          input
        ),

      "Driver exit processed"
    );
  },
  [runDriverOperation]
);

// ============================================================
// Simulated Recall Settlement
// ============================================================

const settleRecall = useCallback(
  (
    driverId: string
  ): DriverLifecycleResult => {
    return runDriverOperation(
      (current) =>
        settleDriverRecall(
          current,
          driverId
        ),

      "Balance recall settled"
    );
  },
  [runDriverOperation]
);

  // ==========================================================
  // Context Value
  // ==========================================================

  const value =
    useMemo<FieldPayContextValue | null>(() => {
      if (!state) {
        return null;
      }

      return {
        state,
        ui,
        toasts,
        isResetting,

        setViewMode,
        setOwnerTab,

        selectDriver,
        selectTransaction,

        setJudgeGuideOpen,
        setOfflineMode,
        setOperatingMode,

        makePayment,

        requestEmergency,
        resolveEmergency,

        executeFunding,
        createDeduction,

        updatePolicies,

        addShadowTransaction,

        updateTransactionStatus,
        completeVerification,
        resolveTransaction,

        showToast,
        dismissToast,

        addDriver,
        verifyDriver,
        fundNewDriver,
        freezeDriver,
        offboardDriver,
        settleRecall,

        resetDemo,
      };
    }, [
      state,
      ui,
      toasts,
      isResetting,
      setViewMode,
      setOwnerTab,
      selectDriver,
      selectTransaction,
      setJudgeGuideOpen,
      setOfflineMode,
      setOperatingMode,
      makePayment,
      requestEmergency,
      resolveEmergency,
      executeFunding,
      createDeduction,
      updatePolicies,
      addShadowTransaction,
      updateTransactionStatus,
      completeVerification,
      resolveTransaction,
      showToast,
      dismissToast,
      addDriver,
      verifyDriver,
      fundNewDriver,
      freezeDriver,
      offboardDriver,
      settleRecall,
      resetDemo,
      ]);

  // ==========================================================
  // Hydration Loading Screen
  // ==========================================================

  if (!state || !ui.isHydrated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas">
        <div className="flex flex-col items-center gap-4">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl font-extrabold tracking-tight">
              <span className="text-paytm-navy">
                Pay
              </span>

              <span className="text-paytm-cyan">
                tm
              </span>
            </span>

            <span className="h-5 w-px bg-line-strong" />

            <span className="text-lg font-semibold text-ink">
              FieldPay
            </span>
          </div>

          <div
            role="status"
            aria-label="Loading fleet workspace"
            className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-paytm-cyan"
          />
        </div>
      </main>
    );
  }

  return (
    <FieldPayContext.Provider value={value}>
      {children}
    </FieldPayContext.Provider>
  );
}