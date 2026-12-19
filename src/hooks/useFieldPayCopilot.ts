"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import type {
  FieldPayState,
} from "../lib/types";

import {
  COPILOT_CONFIG,
  COPILOT_SUGGESTIONS,
  createCopilotContext,
  getCopilotHistory,
  updateCopilotContext,
  getCopilotUsage,
  consumeCopilotQuery,
  validateCopilotQuestion,
  type CopilotIntent,
  type CopilotMessage,
  type CopilotUsage,
} from "../lib/copilotSession";

import {
  buildCopilotIntelligence,
  simulateBudgetChange,
  simulateDriverOffboarding,
  type CopilotIntelligence,
  type CopilotSimulation,
} from "../lib/copilotEngine";

import type {
  CopilotAnswer,
  CopilotApiResponse,
  CopilotCardType,
  CopilotRecognizedIntent,
  CopilotRequest,
} from "../lib/copilotTypes";

// ============================================================
// Local cache configuration
// ============================================================

const CACHE_DURATION_MS = 60_000;

const MAX_CACHE_ENTRIES = 12;

interface CachedRecognition {
  recognition: CopilotRecognizedIntent;
  expiresAt: number;
}

// ============================================================
// Message identifiers
// ============================================================

function createMessageId(): string {
  return crypto.randomUUID();
}

// ============================================================
// Intent to financial presentation mapping
// ============================================================

const INTENT_CARDS: Record<
  CopilotIntent,
  CopilotCardType
> = {
  FLEET_ATTENTION: "ATTENTION",

  FLEET_OVERVIEW: "FLEET_OVERVIEW",

  WALLET_BALANCE: "WALLETS",

  MONDAY_ALLOCATION: "MONDAY_FUNDING",

  DRIVER_EXPENSES: "DRIVER_EXPENSES",

  FUEL_ANALYSIS: "FUEL_IMPACT",

  FLAGGED_EXPENSES: "FLAGGED_EXPENSES",

  GST_SUMMARY: "GST_SUMMARY",

  PENDING_PROOFS: "PROOFS",

  EMERGENCY_REQUESTS: "EMERGENCIES",

  DRIVER_STATUS: "DRIVER_STATUS",

  PENDING_RECALLS: "RECALLS",

  WHAT_IF_BUDGET: "BUDGET_SIMULATION",

  WHAT_IF_OFFBOARD: "OFFBOARDING_SIMULATION",

  POLICY_RECOMMENDATION:
    "POLICY_RECOMMENDATION",

  CLARIFICATION: "CLARIFICATION",

  UNSUPPORTED: "UNSUPPORTED",
};

// ============================================================
// Compact API request
// ============================================================

function buildRequest(
  question: string,
  messages: CopilotMessage[],
  context: ReturnType<
    typeof createCopilotContext
  >,
  intelligence: CopilotIntelligence
): CopilotRequest {
  const { snapshot, attention } =
    intelligence;

  return {
    question,

    history: getCopilotHistory(messages),

    context: {
      focusedDriverId:
        context.focusedDriverId,

      lastIntent: context.lastIntent,

      language: context.language,
    },

    drivers: snapshot.drivers.map(
      (driver) => ({
        id: driver.id,

        name: driver.name,

        vehicleNumber:
          driver.vehicleNumber,

        fleetNumber:
          driver.fleetNumber,

        status: driver.status,
      })
    ),

    fleetContext: {
      activeDrivers:
        snapshot.fleet.activeDrivers,

      flaggedDrivers: snapshot.drivers
        .filter(
          (driver) =>
            driver.audit.redFlags > 0
        )
        .map((driver) => driver.id),

      fuelDriftDrivers: snapshot.drivers
        .filter(
          (driver) =>
            driver.fuel?.status ===
            "FLAGGED"
        )
        .map((driver) => driver.id),

      attentionDriverIds: attention.map(
        (item) => item.driverId
      ),

      pendingProofs:
        snapshot.reviewSummary.pendingProofs,

      pendingEmergencyRequests:
        snapshot.reviewSummary
          .pendingEmergencyRequests,

      operatingMode:
        snapshot.operatingMode,
    },
  };
}

// ============================================================
// Deterministic fallback for supported prompt chips
// ============================================================

function getCalculatedFallback(
  question: string,
  intelligence: CopilotIntelligence
): CopilotRecognizedIntent | null {
  const normalized = question
    .trim()
    .toLowerCase();

  const suggestion =
    COPILOT_SUGGESTIONS.find(
      (item) =>
        item.question
          .trim()
          .toLowerCase() === normalized ||
        item.label
          .trim()
          .toLowerCase() === normalized
    );

  if (!suggestion) {
    return null;
  }

  let driverId: string | null = null;

  let introduction = "";

  switch (suggestion.intent) {
    case "FLEET_ATTENTION":
      introduction =
        "Here are the drivers requiring your attention.";
      break;

    case "MONDAY_ALLOCATION":
      introduction =
        "Here is the funding requirement calculated from current wallet balances.";
      break;

    case "WALLET_BALANCE":
      introduction =
        "Here is the current balance across your fleet wallets.";
      break;

    case "FUEL_ANALYSIS": {
      const ramesh =
        intelligence.snapshot.drivers.find(
          (driver) =>
            driver.name.toLowerCase() ===
            "ramesh yadav"
        );

      if (!ramesh) {
        return null;
      }

      driverId = ramesh.id;

      introduction =
        "Ramesh ke diesel kharche ka comparison dekhiye.";

      break;
    }

    default:
      return null;
  }

  return {
    intent: suggestion.intent,

    secondaryIntents: [],

    language:
      suggestion.intent === "FUEL_ANALYSIS"
        ? "hinglish"
        : "en",

    driverId,

    refersToPreviousDriver: false,

    budgetAdjustment: null,

    clarificationQuestion: null,

    introduction,

    suggestedFollowUps: [],
  };
}

// ============================================================
// Resolve the currently discussed driver
// ============================================================

function resolveFocusedDriver(
  recognition: CopilotRecognizedIntent,
  intelligence: CopilotIntelligence
): string | null {
  if (recognition.driverId) {
    const exists =
      intelligence.snapshot.drivers.some(
        (driver) =>
          driver.id === recognition.driverId
      );

    return exists
      ? recognition.driverId
      : null;
  }

  if (
    recognition.intent ===
    "FLEET_ATTENTION"
  ) {
    const attention =
      intelligence.attention;

    if (attention.length === 0) {
      return null;
    }

    if (
      attention.length > 1 &&
      attention[0].score ===
        attention[1].score
    ) {
      return null;
    }

    return attention[0].driverId;
  }

  if (
    recognition.intent === "FUEL_ANALYSIS"
  ) {
    const flagged =
      intelligence.financialImpact
        .fuelBreakdown.filter(
          (item) => item.flagged
        );

    if (flagged.length === 1) {
      return flagged[0].driverId;
    }
  }

  return null;
}

// ============================================================
// Build authoritative financial answer
// ============================================================

function buildAnswer(
  question: string,
  recognition: CopilotRecognizedIntent,
  state: FieldPayState,
  intelligence: CopilotIntelligence,
  source: CopilotAnswer["source"]
): CopilotAnswer {
  const driverId = resolveFocusedDriver(
    recognition,
    intelligence
  );

  let simulation: CopilotSimulation | null =
    null;

  let simulationError: string | null = null;

  const reference =
    intelligence.capturedAt;

  if (
    recognition.intent ===
      "WHAT_IF_BUDGET" &&
    driverId &&
    recognition.budgetAdjustment
  ) {
    const result = simulateBudgetChange(
      state,
      {
        driverId,

        mode:
          recognition.budgetAdjustment.mode,

        value:
          recognition.budgetAdjustment.value,
      },
      reference
    );

    if (result.success) {
      simulation = result.simulation;
    } else {
      simulationError = result.message;
    }
  }

  if (
    recognition.intent ===
      "WHAT_IF_OFFBOARD" &&
    driverId
  ) {
    const result =
      simulateDriverOffboarding(
        state,
        driverId,
        reference
      );

    if (result.success) {
      simulation = result.simulation;
    } else {
      simulationError = result.message;
    }
  }

  const cards = [
    ...new Set(
      [
        recognition.intent,
        ...recognition.secondaryIntents,
      ].map((intent) => INTENT_CARDS[intent])
    ),
  ];

  const requiresFinancialData =
    recognition.intent !==
      "CLARIFICATION" &&
    recognition.intent !==
      "UNSUPPORTED";

  let content =
    recognition.clarificationQuestion ??
    recognition.introduction;

  if (
    !content &&
    requiresFinancialData
  ) {
    content =
      "Here is the analysis based on your current fleet data.";
  }

  return {
    id: createMessageId(),

    question,

    content,

    intent: recognition.intent,

    secondaryIntents:
      recognition.secondaryIntents,

    language: recognition.language,

    driverId,

    cards,

    intelligence: requiresFinancialData
      ? intelligence
      : null,

    simulation,

    simulationError,

    suggestedFollowUps:
      recognition.suggestedFollowUps,

    source,

    createdAt: new Date().toISOString(),
  };
}

// ============================================================
// Build compact assistant history
// ============================================================

function buildHistoryContent(
  answer: CopilotAnswer
): string {
  const driver =
    answer.intelligence?.snapshot.drivers.find(
      (item) =>
        item.id === answer.driverId
    );

  const parts = [
    answer.content,

    `Analysis: ${answer.intent}.`,
  ];

  if (driver) {
    parts.push(
      `Focused driver: ${driver.name} (${driver.id}).`
    );
  }

  if (
    answer.simulation?.type ===
    "BUDGET_SIMULATION"
  ) {
    parts.push(
      `Hypothetical weekly budget: INR ${answer.simulation.proposedBudget}. No changes applied.`
    );
  }

  if (
    answer.simulation?.type ===
    "OFFBOARDING_SIMULATION"
  ) {
    parts.push(
      "Offboarding was simulated only. No driver was removed."
    );
  }

  if (answer.simulationError) {
    parts.push(answer.simulationError);
  }

  return parts
    .join(" ")
    .slice(
      0,
      COPILOT_CONFIG.MAX_HISTORY_MESSAGE_LENGTH
    );
}

// ============================================================
// Copilot conversation hook
// ============================================================

export function useFieldPayCopilot(
  state: FieldPayState
) {
  const merchantId = state.merchant.id;

  const [messages, setMessages] =
    useState<CopilotMessage[]>([]);

  const [answers, setAnswers] =
    useState<CopilotAnswer[]>([]);

  const [context, setContext] = useState(
    () => createCopilotContext()
  );

  const [isLoading, setIsLoading] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [usage, setUsage] =
    useState<CopilotUsage | null>(null);

  const [lastResponseMs, setLastResponseMs] =
    useState<number | null>(null);

  const [lastResponseCached, setLastResponseCached] =
    useState(false);

  const requestRunning = useRef(false);

  const activeRequest =
    useRef<AbortController | null>(null);

  const cache = useRef(
    new Map<string, CachedRecognition>()
  );

  const latestState = useRef(state);

  // ==========================================================
  // Maintain latest fleet reference
  // ==========================================================

  useEffect(() => {
    latestState.current = state;
  }, [state]);

  // ==========================================================
  // Monthly usage synchronization
  // ==========================================================

  useEffect(() => {
    function refreshUsage() {
      setUsage(
        getCopilotUsage(merchantId)
      );
    }

    const initialRefresh = window.setTimeout(
      refreshUsage,
      0
    );

    const interval = window.setInterval(
      refreshUsage,
      60000
    );

    window.addEventListener(
      "storage",
      refreshUsage
    );

    window.addEventListener(
      "focus",
      refreshUsage
    );

    return () => {
      window.clearTimeout(initialRefresh);

      window.clearInterval(interval);

      window.removeEventListener(
        "storage",
        refreshUsage
      );

      window.removeEventListener(
        "focus",
        refreshUsage
      );
    };
  }, [merchantId]);

  // ==========================================================
  // Abort requests on unmount
  // ==========================================================

  useEffect(() => {
    return () => {
      activeRequest.current?.abort();
    };
  }, []);

  // ==========================================================
  // Ask a question
  // ==========================================================

  const askQuestion = useCallback(
    async (rawQuestion: string) => {
      if (requestRunning.current) {
        return false;
      }

      const question = rawQuestion.trim();

      const validationError =
        validateCopilotQuestion(question);

      if (validationError) {
        setError(validationError);
        return false;
      }

      requestRunning.current = true;

      const controller =
        new AbortController();

      activeRequest.current = controller;

      const startedAt = performance.now();

      setError(null);
      setIsLoading(true);
      setLastResponseCached(false);

      const timeout = window.setTimeout(
        () => controller.abort(),
        COPILOT_CONFIG.REQUEST_TIMEOUT_MS +
          5000
      );

      try {
        const intelligence =
          buildCopilotIntelligence(
            latestState.current
          );

        const requestPayload = buildRequest(
          question,
          messages,
          context,
          intelligence
        );

        const normalizedQuestion =
          question.toLowerCase();

        const previousAnswer =
          answers[answers.length - 1];

        const previousQuestion =
          previousAnswer?.question
            .trim()
            .toLowerCase();

        const repeatedQuestion =
          previousQuestion ===
          normalizedQuestion;

        const cacheKey = JSON.stringify({
          question: normalizedQuestion,

          merchantId,

          drivers: requestPayload.drivers,

          fleet:
            requestPayload.fleetContext,

          focus:
            context.focusedDriverId,

          financials:
            intelligence.snapshot.financials,

          review:
            intelligence.snapshot
              .reviewSummary,

          funding:
            intelligence.snapshot
              .mondayFunding,

          driverDetails:
            intelligence.snapshot.drivers,
        });

        const cached =
          cache.current.get(cacheKey);

        let recognition:
          | CopilotRecognizedIntent
          | null = null;

        let source: CopilotAnswer["source"] =
          "LIVE_AI";

        const canReuseCache =
          repeatedQuestion &&
          cached !== undefined &&
          cached.expiresAt > Date.now() &&
          !cached.recognition
            .refersToPreviousDriver &&
          cached.recognition.intent !==
            "CLARIFICATION" &&
          cached.recognition.intent !==
            "UNSUPPORTED";

        if (canReuseCache && cached) {
          recognition =
            cached.recognition;

          setLastResponseCached(true);
        }

        if (!recognition) {
          const currentUsage =
            getCopilotUsage(merchantId);

          setUsage(currentUsage);

          if (currentUsage.limitReached) {
            const fallback =
              getCalculatedFallback(
                question,
                intelligence
              );

            if (!fallback) {
              setError(
                "Your monthly allowance of 50 AI questions has been reached. You can still use the quick insights."
              );

              return false;
            }

            recognition = fallback;

            source = "CALCULATED_INSIGHT";
          }
        }

        if (!recognition) {
          try {
            const response = await fetch(
              "/api/ask-fieldpay",
              {
                method: "POST",

                headers: {
                  "Content-Type":
                    "application/json",
                },

                body: JSON.stringify(
                  requestPayload
                ),

                signal: controller.signal,

                cache: "no-store",
              }
            );

            const result =
              (await response.json()) as CopilotApiResponse;

            if (
              activeRequest.current !==
              controller
            ) {
              return false;
            }

            if (!result.success) {
              const fallbackAllowed = [
                "MODEL_UNAVAILABLE",
                "RATE_LIMITED",
                "REQUEST_TIMEOUT",
                "SERVICE_ERROR",
                "MONTHLY_LIMIT_REACHED",
                "API_KEY_MISSING",
                "INVALID_AI_RESPONSE",
              ].includes(result.code);

              const fallback = fallbackAllowed
                ? getCalculatedFallback(
                    question,
                    intelligence
                  )
                : null;

              if (fallback) {
                recognition = fallback;

                source =
                  "CALCULATED_INSIGHT";
              } else {
                setError(result.message);

                return false;
              }
            } else {
              recognition = result.result;

              const updatedUsage =
                consumeCopilotQuery(
                  merchantId
                );

              setUsage(updatedUsage.usage);

              if (
                cache.current.size >=
                MAX_CACHE_ENTRIES
              ) {
                const oldestKey =
                  cache.current
                    .keys()
                    .next().value;

                if (oldestKey !== undefined) {
                  cache.current.delete(
                    oldestKey
                  );
                }
              }

              cache.current.set(cacheKey, {
                recognition,

                expiresAt:
                  Date.now() +
                  CACHE_DURATION_MS,
              });
            }
          } catch {
            if (
              activeRequest.current !==
              controller
            ) {
              return false;
            }

            const fallback =
              getCalculatedFallback(
                question,
                intelligence
              );

            if (!fallback) {
              setError(
                controller.signal.aborted
                  ? "FieldPay AI took too long to respond. Please retry."
                  : "Unable to connect to FieldPay AI. Check your connection and retry."
              );

              return false;
            }

            recognition = fallback;

            source = "CALCULATED_INSIGHT";
          }
        }

        if (
          !recognition ||
          activeRequest.current !==
            controller
        ) {
          return false;
        }

        // Recalculate using the latest state.
        // A driver may have spent money while
        // the assistant was processing.

        const freshState =
          latestState.current;

        const freshIntelligence =
          buildCopilotIntelligence(
            freshState
          );

        const answer = buildAnswer(
          question,
          recognition,
          freshState,
          freshIntelligence,
          source
        );

        const userMessage: CopilotMessage = {
          id: createMessageId(),

          role: "user",

          content: question,

          createdAt:
            new Date().toISOString(),
        };

        const assistantMessage: CopilotMessage = {
          id: answer.id,

          role: "assistant",

          content:
            buildHistoryContent(answer),

          driverId: answer.driverId,

          intent: answer.intent,

          source: answer.source,

          createdAt: answer.createdAt,
        };

        setMessages((previous) =>
          [
            ...previous,
            userMessage,
            assistantMessage,
          ].slice(
            -COPILOT_CONFIG.MAX_HISTORY_MESSAGES
          )
        );

        setAnswers((previous) =>
          [...previous, answer].slice(-20)
        );

        const validDriverIds =
          freshIntelligence.snapshot.drivers.map(
            (driver) => driver.id
          );

        const updatedContext =
          updateCopilotContext(
            context,
            recognition.intent,
            answer.driverId,
            recognition.language,
            validDriverIds
          );

        setContext(updatedContext);

        setLastResponseMs(
          Math.round(
            performance.now() - startedAt
          )
        );

        return true;
      } catch (caughtError: unknown) {
        console.error(
          "[FieldPay Copilot] Controller error",
          caughtError instanceof Error
            ? caughtError.name
            : "UnknownError"
        );

        setError(
          "Unable to prepare your fleet analysis. Please retry."
        );

        return false;
      } finally {
        window.clearTimeout(timeout);

        if (
          activeRequest.current ===
          controller
        ) {
          activeRequest.current = null;

          requestRunning.current = false;

          setIsLoading(false);
        }
      }
    },
    [
      answers,
      context,
      merchantId,
      messages,
    ]
  );

  // ==========================================================
  // Clear conversation without resetting monthly usage
  // ==========================================================

  const clearConversation = useCallback(
    () => {
      const controller =
        activeRequest.current;

      activeRequest.current = null;

      controller?.abort();

      requestRunning.current = false;

      cache.current.clear();

      setMessages([]);

      setAnswers([]);

      setContext(createCopilotContext());

      setError(null);

      setIsLoading(false);

      setLastResponseMs(null);

      setLastResponseCached(false);
    },
    []
  );

  // ==========================================================
  // Cancel an in-progress request
  // ==========================================================

  const cancelRequest = useCallback(() => {
    const controller =
      activeRequest.current;

    activeRequest.current = null;

    controller?.abort();

    requestRunning.current = false;

    setIsLoading(false);
  }, []);

  // ==========================================================
  // Dismiss error
  // ==========================================================

  const dismissError = useCallback(() => {
    setError(null);
  }, []);

  // ==========================================================
  // Exposed controller
  // ==========================================================

  return {
    messages,

    answers,

    context,

    usage,

    isLoading,

    error,

    askQuestion,

    clearConversation,

    cancelRequest,

    dismissError,

    lastResponseMs,

    lastResponseCached,

    suggestions: COPILOT_SUGGESTIONS,

    latestAnswer:
      answers[answers.length - 1] ?? null,

    hasConversation:
      answers.length > 0,

    limitReached:
      usage?.limitReached ?? false,
  };
}

export type FieldPayCopilotController =
  ReturnType<typeof useFieldPayCopilot>;