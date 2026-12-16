"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useFieldPay } from "./useFieldPay";

import type {
  OfflineProofItem,
  ProofSubmission,
  VerifyExpenseRequest,
  VerifyExpenseResponse,
  VerificationContext,
  EvidenceRecord,
  Transaction,
  FieldPayState,
} from "../lib/types";

import {
  getOfflineQueue,
  getOfflineProof,
  saveOfflineProof,
  removeOfflineProof,
  purgeQueuedAudio,
  saveReceipt,
  saveOdometerImage,
} from "../lib/storage";

import {
  getPreviousReceiptHashes,
  hashReceiptImage,
} from "../lib/receiptHash";

import {
  buildTripContext,
} from "../lib/fuelAnalytics";

import {
  generateId,
  nowISO,
  getErrorMessage,
} from "../lib/utils";

import {
  AI_CONFIG,
  MEDIA_CONFIG,
} from "../lib/constants";

// ============================================================
// Verification Context Builder
// ============================================================

export function buildVerificationContext(
  state: FieldPayState,
  transaction: Transaction,
  proof: ProofSubmission
): VerificationContext {
  return {
    transactionId: transaction.id,

    driverId: transaction.driverId,

    merchantName: transaction.merchantName,
    merchantCity: transaction.merchantCity,

    walletDebitAmount: transaction.amount,

    declaredCategory: transaction.category,

    transactionTime: transaction.transactionTime,

    tripContext: buildTripContext(
      state,
      transaction,
      proof.odometerReading
    ),

    previousReceiptHashes:
      getPreviousReceiptHashes(
        state.transactions,
        transaction.id
      ),
  };
}

// ============================================================
// Offline Synchronization Hook
// ============================================================

export function useOfflineSync() {
  const {
    state,
    ui,
    isResetting,
    showToast,
    updateTransactionStatus,
    completeVerification,
  } = useFieldPay();

  const [isSyncing, setIsSyncing] =
    useState(false);

  const [queuedCount, setQueuedCount] =
    useState(0);

  const [failedCount, setFailedCount] =
    useState(0);

  const [activeTransactionId, setActiveTransactionId] =
    useState<string | null>(null);

  const syncingRef = useRef(false);

  const stateRef = useRef(state);

  const offlineRef = useRef(ui.isOfflineMode);

  const previousOfflineRef = useRef(
    ui.isOfflineMode
  );

  const abortRef =
    useRef<AbortController | null>(null);

  const mountedRef = useRef(true);

  const generationRef = useRef(0);

  // ==========================================================
  // Keep Current State Available During Async Operations
  // ==========================================================

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    offlineRef.current = ui.isOfflineMode;
  }, [ui.isOfflineMode]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      generationRef.current += 1;

      abortRef.current?.abort();
    };
  }, []);

  // ==========================================================
  // Refresh Offline Queue Counts
  // ==========================================================

  const refreshQueue = useCallback(async () => {
    try {
      const queue = await getOfflineQueue();

      if (!mountedRef.current) {
        return;
      }

      setQueuedCount(queue.length);

      setFailedCount(
        queue.filter(
          (item) => item.status === "FAILED"
        ).length
      );
    } catch {
      if (mountedRef.current) {
        setQueuedCount(0);
        setFailedCount(0);
      }
    }
  }, []);

  // ==========================================================
  // Load Queue Metadata Without Calling Gemini
  // ==========================================================

  useEffect(() => {
    queueMicrotask(() => {
      void refreshQueue();
    });
  }, [refreshQueue, state.initializedAt]);

  // ==========================================================
  // Cancel Active Sync During Demo Reset
  // ==========================================================

  useEffect(() => {
    if (!isResetting) {
      return;
    }

    generationRef.current += 1;

    abortRef.current?.abort();
  }, [isResetting]);

  // ==========================================================
  // Submit Proof to Gemini Verification Route
  // ==========================================================

  const verifyProof = useCallback(
    async (
      proof: ProofSubmission,
      generation: number,
      additionalHashes: string[] = []
    ): Promise<string> => {
      const currentState = stateRef.current;

      const transaction =
        currentState.transactions.find(
          (item) => item.id === proof.transactionId
        );

      if (!transaction) {
        throw new Error("Transaction not found.");
      }

      if (!proof.consentGiven) {
        throw new Error(
          "Driver consent is required."
        );
      }

      if (transaction.status === "VERIFIED") {
        throw new Error(
          "This expense has already been verified."
        );
      }

      const context = buildVerificationContext(
        currentState,
        transaction,
        proof
      );

      context.previousReceiptHashes = Array.from(
        new Set([
          ...context.previousReceiptHashes,
          ...additionalHashes,
        ])
      );

      const receiptHash = await hashReceiptImage(
        proof.receipt
      );

      const request: VerifyExpenseRequest = {
        proof,
        context,
      };

      const body = JSON.stringify(request);

      const requestSize = new Blob([body]).size;

      if (
        requestSize > MEDIA_CONFIG.MAX_REQUEST_BYTES
      ) {
        throw new Error(
          "Combined proof is too large. Please use smaller images."
        );
      }

      if (
        generation !== generationRef.current ||
        !mountedRef.current
      ) {
        throw new Error("Verification cancelled.");
      }

      const started = updateTransactionStatus(
        transaction.id,
        "VERIFYING"
      );

      if (!started) {
        throw new Error(
          "This transaction cannot be verified right now."
        );
      }

      setActiveTransactionId(transaction.id);

      const controller = new AbortController();

      abortRef.current = controller;

      const timeout = window.setTimeout(() => {
        controller.abort();
      }, AI_CONFIG.REQUEST_TIMEOUT_MS * 2 + 5000);

      try {
        const response = await fetch(
          "/api/verify-expense",
          {
            method: "POST",

            headers: {
              "Content-Type": "application/json",
            },

            body,

            signal: controller.signal,
          }
        );

        if (
          generation !== generationRef.current ||
          !mountedRef.current
        ) {
          throw new Error("Verification cancelled.");
        }

        const contentType =
          response.headers.get("content-type");

        if (
          !contentType?.includes("application/json")
        ) {
          throw new Error(
            "Verification service returned an unexpected response."
          );
        }

        const result =
          (await response.json()) as VerifyExpenseResponse;

        if (!result.success) {
          throw new Error(
            result.error.message
          );
        }

        if (!response.ok) {
          throw new Error(
            "Expense verification failed."
          );
        }

        const verification = result.data;

        if (
          verification.receiptHash !== receiptHash
        ) {
          throw new Error(
            "Receipt fingerprint mismatch. Please submit again."
          );
        }

        if (
          proof.voiceAudio &&
          verification.dpdpAudit.audioPurgedAt
        ) {
          await purgeQueuedAudio(transaction.id);
        }

        if (
          generation !== generationRef.current ||
          !mountedRef.current
        ) {
          throw new Error("Verification cancelled.");
        }

        const receiptStorageKey =
          await saveReceipt(
            transaction.id,
            proof.receipt
          );

        const odometerStorageKey =
          proof.odometerPhoto
            ? await saveOdometerImage(
                transaction.id,
                proof.odometerPhoto
              )
            : null;

        const evidence: EvidenceRecord = {
          receiptStorageKey,

          receiptHash,

          odometerStorageKey,

          odometerReading:
            verification.extraction.odometerReading ??
            proof.odometerReading,

          voiceTranscriptOriginal:
            verification.extraction
              .voiceTranscriptOriginal,

          voiceTranscriptEnglish:
            verification.extraction
              .voiceTranscriptEnglish,

          evidenceSource:
            proof.receipt.fileName.startsWith(
              "fieldpay-sample-"
            )
              ? "SAMPLE"
              : "UPLOAD",

          submittedAt: proof.submittedAt,
        };

        if (
          generation !== generationRef.current ||
          !mountedRef.current
        ) {
          throw new Error("Verification cancelled.");
        }

        const completed = completeVerification(
          transaction.id,
          verification,
          evidence
        );

        if (!completed) {
          throw new Error(
            "Unable to save the verification result."
          );
        }

        return receiptHash;
      } catch (error) {
        if (
          generation === generationRef.current &&
          mountedRef.current
        ) {
          updateTransactionStatus(
            transaction.id,
            "VERIFICATION_FAILED"
          );
        }

        if (controller.signal.aborted) {
          throw new Error(
            "Verification timed out or was cancelled."
          );
        }

        throw error;
      } finally {
        window.clearTimeout(timeout);

        abortRef.current = null;

        if (mountedRef.current) {
          setActiveTransactionId(null);
        }
      }
    },
    [
      completeVerification,
      updateTransactionStatus,
    ]
  );

  // ==========================================================
  // Save Proof for Offline Submission
  // ==========================================================

  const queueProof = useCallback(
    async (
      proof: ProofSubmission
    ): Promise<boolean> => {
      try {
        if (!proof.consentGiven) {
          throw new Error(
            "Please provide consent before submitting proof."
          );
        }

        const transaction =
          stateRef.current.transactions.find(
            (item) =>
              item.id === proof.transactionId
          );

        if (!transaction) {
          throw new Error(
            "Transaction not found."
          );
        }

        if (
          transaction.status === "VERIFIED" ||
          transaction.status === "VERIFYING"
        ) {
          throw new Error(
            "This expense is already being processed."
          );
        }

        const existing = await getOfflineProof(
          proof.transactionId
        );

        const item: OfflineProofItem = {
          id: existing?.id ?? generateId("QUEUE"),

          transactionId: proof.transactionId,

          proof,

          status: "QUEUED",

          queuedAt: nowISO(),

          retryCount: existing?.retryCount ?? 0,

          lastError: null,
          lastAttemptAt: null,
        };

        await saveOfflineProof(item);

        if (
          transaction.status !== "QUEUED_OFFLINE"
        ) {
          const updated = updateTransactionStatus(
            proof.transactionId,
            "QUEUED_OFFLINE"
          );

          if (!updated) {
            await removeOfflineProof(
              proof.transactionId
            );

            throw new Error(
              "Unable to update the proof queue."
            );
          }
        }

        await refreshQueue();

        showToast(
          "INFO",
          "Proof saved offline",
          "Your receipt will sync when the connection returns."
        );

        return true;
      } catch (error) {
        showToast(
          "ERROR",
          "Unable to save proof",
          getErrorMessage(error)
        );

        return false;
      }
    },
    [
      refreshQueue,
      showToast,
      updateTransactionStatus,
    ]
  );

  // ==========================================================
  // Submit Online or Queue Offline
  // ==========================================================

  const submitProof = useCallback(
    async (
      proof: ProofSubmission
    ): Promise<boolean> => {
      if (isResetting || syncingRef.current) {
        showToast(
          "INFO",
          "Processing another submission",
          "Please wait a moment."
        );

        return false;
      }

      if (
        offlineRef.current ||
        !navigator.onLine
      ) {
        return queueProof(proof);
      }

      syncingRef.current = true;

      setIsSyncing(true);

      const generation = generationRef.current;

      try {
        await verifyProof(proof, generation);

        try {
          await removeOfflineProof(
            proof.transactionId
          );
        } catch {
          showToast(
            "WARNING",
            "Expense verified",
            "Local queue cleanup needs another attempt."
          );
        }

        await refreshQueue();

        return true;
      } catch (error) {
        if (
          generation !== generationRef.current
        ) {
          return false;
        }

        if (
          !navigator.onLine ||
          offlineRef.current
        ) {
          return queueProof(proof);
        }

        showToast(
          "ERROR",
          "Verification unsuccessful",
          getErrorMessage(error)
        );

        return false;
      } finally {
        syncingRef.current = false;

        if (mountedRef.current) {
          setIsSyncing(false);
        }
      }
    },
    [
      isResetting,
      queueProof,
      refreshQueue,
      showToast,
      verifyProof,
    ]
  );

  // ==========================================================
  // Synchronize Offline Queue
  // ==========================================================

  const syncOfflineQueue = useCallback(
    async (
      includeFailed = false
    ): Promise<void> => {
      if (
        syncingRef.current ||
        offlineRef.current ||
        !navigator.onLine ||
        isResetting
      ) {
        return;
      }

      syncingRef.current = true;

      setIsSyncing(true);

      const generation = generationRef.current;

      const processedHashes: string[] = [];

      let successCount = 0;
      let failureCount = 0;

      try {
        const queue = await getOfflineQueue();

        for (const item of queue) {
          if (
            generation !== generationRef.current ||
            !mountedRef.current ||
            offlineRef.current ||
            !navigator.onLine
          ) {
            break;
          }

          if (
            item.status === "FAILED" &&
            !includeFailed
          ) {
            continue;
          }

          const transaction =
            stateRef.current.transactions.find(
              (entry) =>
                entry.id === item.transactionId
            );

          if (
            !transaction ||
            transaction.status === "VERIFIED"
          ) {
            await removeOfflineProof(
              item.transactionId
            );

            continue;
          }

          try {
            await saveOfflineProof({
              ...item,

              status: "SYNCING",

              lastAttemptAt: nowISO(),
            });

            const receiptHash = await verifyProof(
              item.proof,
              generation,
              processedHashes
            );

            processedHashes.push(receiptHash);

            successCount += 1;

            try {
              await removeOfflineProof(
                item.transactionId
              );
            } catch {
              showToast(
                "WARNING",
                "Local cleanup pending",
                "The expense has already been verified."
              );
            }
          } catch (error) {
            if (
              generation !== generationRef.current ||
              !mountedRef.current
            ) {
              break;
            }

            const latestItem =
              await getOfflineProof(
                item.transactionId
              );

            if (latestItem) {
              await saveOfflineProof({
                ...latestItem,

                status: "FAILED",

                retryCount:
                  latestItem.retryCount + 1,

                lastError: getErrorMessage(error),

                lastAttemptAt: nowISO(),
              });
            }

            updateTransactionStatus(
              item.transactionId,
              "VERIFICATION_FAILED"
            );

            failureCount += 1;
          }
        }

        if (
          generation === generationRef.current &&
          mountedRef.current
        ) {
          if (successCount > 0) {
            showToast(
              "SUCCESS",
              "Offline expenses synchronized",
              `${successCount} submission(s) processed.`
            );
          }

          if (failureCount > 0) {
            showToast(
              "WARNING",
              "Some submissions need attention",
              `${failureCount} submission(s) could not be verified. Retry when ready.`
            );
          }
        }
      } catch (error) {
        showToast(
          "ERROR",
          "Unable to synchronize expenses",
          getErrorMessage(error)
        );
      } finally {
        syncingRef.current = false;

        if (mountedRef.current) {
          setIsSyncing(false);

          await refreshQueue();
        }
      }
    },
    [
      isResetting,
      refreshQueue,
      showToast,
      updateTransactionStatus,
      verifyProof,
    ]
  );

  // ==========================================================
  // Simulated Highway Connectivity Restoration
  // ==========================================================

  useEffect(() => {
    const wasOffline =
      previousOfflineRef.current;

    previousOfflineRef.current =
      ui.isOfflineMode;

    if (
      wasOffline &&
      !ui.isOfflineMode &&
      !isResetting
    ) {
      queueMicrotask(() => {
        void syncOfflineQueue();
      });
    }
  }, [
    ui.isOfflineMode,
    isResetting,
    syncOfflineQueue,
  ]);

  // ==========================================================
  // Real Browser Connectivity Restoration
  // ==========================================================

  useEffect(() => {
    const handleOnline = () => {
      if (!offlineRef.current) {
        void syncOfflineQueue();
      }
    };

    window.addEventListener(
      "online",
      handleOnline
    );

    return () => {
      window.removeEventListener(
        "online",
        handleOnline
      );
    };
  }, [syncOfflineQueue]);

  // ==========================================================
  // Manual Retry
  // ==========================================================

  const retryFailedProofs = useCallback(
    async () => {
      await syncOfflineQueue(true);
    },
    [syncOfflineQueue]
  );

  return {
    isSyncing,

    queuedCount,
    failedCount,

    activeTransactionId,

    submitProof,
    queueProof,

    syncOfflineQueue,
    retryFailedProofs,

    refreshQueue,
  };
}