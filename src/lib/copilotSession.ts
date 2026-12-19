// ============================================================
// FieldPay AI Copilot
// Session Memory & Usage Management
// ============================================================

export const COPILOT_CONFIG = {
  MONTHLY_QUERY_LIMIT: 50,

  MAX_HISTORY_MESSAGES: 6,

  MAX_QUESTION_LENGTH: 500,

  MAX_HISTORY_MESSAGE_LENGTH: 700,

  MAX_OUTPUT_TOKENS: 1200,

  REQUEST_TIMEOUT_MS: 25000,

  STORAGE_PREFIX: "fieldpay-copilot-usage-v1",

  DEFAULT_MODEL: "gpt-5.4-mini",
} as const;

// ============================================================
// Supported Copilot Intents
// ============================================================

export type CopilotIntent =
  | "FLEET_ATTENTION"
  | "FLEET_OVERVIEW"
  | "WALLET_BALANCE"
  | "MONDAY_ALLOCATION"
  | "DRIVER_EXPENSES"
  | "FUEL_ANALYSIS"
  | "FLAGGED_EXPENSES"
  | "GST_SUMMARY"
  | "PENDING_PROOFS"
  | "EMERGENCY_REQUESTS"
  | "DRIVER_STATUS"
  | "PENDING_RECALLS"
  | "WHAT_IF_BUDGET"
  | "WHAT_IF_OFFBOARD"
  | "POLICY_RECOMMENDATION"
  | "CLARIFICATION"
  | "UNSUPPORTED";

export type CopilotLanguage =
  | "en"
  | "hi"
  | "mr"
  | "hinglish";

export type CopilotAction =
  | "OPEN_OVERVIEW"
  | "OPEN_AUDIT"
  | "OPEN_POLICIES"
  | "OPEN_GST"
  | "OPEN_FUNDING"
  | "OPEN_FUEL_ANALYSIS"
  | "OPEN_TRANSACTION"
  | "REVIEW_POLICY"
  | "REVIEW_OFFBOARDING";

// ============================================================
// Conversation History
// ============================================================

export interface CopilotMessage {
  id: string;

  role: "user" | "assistant";

  content: string;

  createdAt: string;

  driverId?: string | null;

  intent?: CopilotIntent;

  source?:
    | "LIVE_AI"
    | "CALCULATED_INSIGHT"
    | "SYSTEM";
}

export interface CopilotConversationContext {
  focusedDriverId: string | null;

  lastIntent: CopilotIntent | null;

  language: CopilotLanguage;

  lastUpdatedAt: string | null;
}

export interface CopilotHistoryMessage {
  role: "user" | "assistant";

  content: string;
}

// ============================================================
// Default Conversation Context
// ============================================================

export function createCopilotContext():
  CopilotConversationContext {
  return {
    focusedDriverId: null,

    lastIntent: null,

    language: "en",

    lastUpdatedAt: null,
  };
}

// ============================================================
// Suggested Questions
// ============================================================

export const COPILOT_SUGGESTIONS = [
  {
    id: "attention",

    label: "Who needs my attention today?",

    question:
      "Who needs my attention today? Check flagged expenses, pending proofs, emergency requests and fuel anomalies.",

    intent: "FLEET_ATTENTION",
  },

  {
    id: "funding",

    label: "Recommend Monday's IMPS allocation",

    question:
      "Recommend Monday's IMPS allocation for each active driver. Explain the required top-ups and approved deductions.",

    intent: "MONDAY_ALLOCATION",
  },

  {
    id: "wallets",

    label: "How much is sitting in driver wallets?",

    question:
      "How much money is currently available in driver wallets? Show the driver-wise balance and pending recalls.",

    intent: "WALLET_BALANCE",
  },

  {
    id: "fuel",

    label: "Ramesh ka kharcha zyada kyun hai?",

    question:
      "Ramesh Yadav ka kharcha zyada kyun aa raha hai? Fuel cost aur flagged expenses samjhao.",

    intent: "FUEL_ANALYSIS",
  },
] as const;

// ============================================================
// Trim Conversation History
// ============================================================

export function getCopilotHistory(
  messages: CopilotMessage[]
): CopilotHistoryMessage[] {
  return messages
    .filter(
      (message) =>
        message.source !== "SYSTEM" &&
        message.content.trim().length > 0
    )
    .slice(
      -COPILOT_CONFIG.MAX_HISTORY_MESSAGES
    )
    .map((message) => ({
      role: message.role,

      content: message.content
        .trim()
        .slice(
          0,
          COPILOT_CONFIG.MAX_HISTORY_MESSAGE_LENGTH
        ),
    }));
}

// ============================================================
// Update Conversation Subject
// ============================================================

export function updateCopilotContext(
  previous: CopilotConversationContext,

  intent: CopilotIntent,

  driverId: string | null,

  language: CopilotLanguage,

  validDriverIds: string[]
): CopilotConversationContext {
  const validDriver =
    driverId !== null &&
    validDriverIds.includes(driverId);

  const fleetWideIntent =
    intent === "FLEET_OVERVIEW" ||
    intent === "WALLET_BALANCE" ||
    intent === "MONDAY_ALLOCATION" ||
    intent === "GST_SUMMARY";

  const previousDriverStillExists =
    previous.focusedDriverId !== null &&
    validDriverIds.includes(
      previous.focusedDriverId
    );

  let focusedDriverId: string | null = null;

  if (validDriver) {
    focusedDriverId = driverId;
  } else if (
    !fleetWideIntent &&
    intent !== "FLEET_ATTENTION" &&
    intent !== "CLARIFICATION" &&
    previousDriverStillExists
  ) {
    focusedDriverId =
      previous.focusedDriverId;
  }

  return {
    focusedDriverId,

    lastIntent: intent,

    language,

    lastUpdatedAt:
      new Date().toISOString(),
  };
}

// ============================================================
// Monthly Query Usage
// ============================================================

export interface CopilotUsage {
  month: string;

  used: number;

  limit: number;

  remaining: number;

  resetLabel: string;

  limitReached: boolean;

  storageAvailable: boolean;
}

// ============================================================
// IST Calendar Month
// ============================================================

function getCurrentMonth(
  reference: Date = new Date()
): {
  year: number;
  month: number;
  key: string;
} {
  const parts =
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",

      year: "numeric",

      month: "2-digit",
    }).formatToParts(reference);

  const year = Number(
    parts.find(
      (part) => part.type === "year"
    )?.value
  );

  const month = Number(
    parts.find(
      (part) => part.type === "month"
    )?.value
  );

  return {
    year,

    month,

    key: `${year}-${String(month).padStart(
      2,
      "0"
    )}`,
  };
}

// ============================================================
// Next Monthly Reset
// ============================================================

export function getCopilotResetLabel(
  reference: Date = new Date()
): string {
  const { year, month } =
    getCurrentMonth(reference);

  const nextMonth = new Date(
    Date.UTC(year, month, 1)
  );

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",

    month: "short",

    year: "numeric",

    timeZone: "Asia/Kolkata",
  }).format(nextMonth);
}

// ============================================================
// Storage Key
// ============================================================

function getUsageStorageKey(
  merchantId: string,
  reference: Date
): string {
  const { key } =
    getCurrentMonth(reference);

  return [
    COPILOT_CONFIG.STORAGE_PREFIX,
    merchantId,
    key,
  ].join(":");
}

// ============================================================
// Read Monthly Usage
// ============================================================

export function getCopilotUsage(
  merchantId: string,
  reference: Date = new Date()
): CopilotUsage {
  const limit =
    COPILOT_CONFIG.MONTHLY_QUERY_LIMIT;

  const month =
    getCurrentMonth(reference).key;

  let used = 0;

  let storageAvailable = true;

  if (typeof window !== "undefined") {
    try {
      const key = getUsageStorageKey(
        merchantId,
        reference
      );

      const stored =
        window.localStorage.getItem(key);

      if (stored !== null) {
        const parsed = Number(stored);

        if (
          Number.isSafeInteger(parsed) &&
          parsed >= 0
        ) {
          used = Math.min(parsed, limit);
        }
      }
    } catch {
      storageAvailable = false;
    }
  } else {
    storageAvailable = false;
  }

  return {
    month,

    used,

    limit,

    remaining: Math.max(
      0,
      limit - used
    ),

    resetLabel:
      getCopilotResetLabel(reference),

    limitReached: used >= limit,

    storageAvailable,
  };
}

// ============================================================
// Consume One Query
// ============================================================

export function consumeCopilotQuery(
  merchantId: string,
  reference: Date = new Date()
): {
  success: boolean;
  usage: CopilotUsage;
  message?: string;
} {
  const usage = getCopilotUsage(
    merchantId,
    reference
  );

  if (usage.limitReached) {
    return {
      success: false,

      usage,

      message:
        `Monthly limit reached. Your next 50 queries will be available on ${usage.resetLabel}.`,
    };
  }

  if (
    !usage.storageAvailable ||
    typeof window === "undefined"
  ) {
    return {
      success: false,

      usage,

      message:
        "Browser storage is unavailable. Enable storage to use Ask FieldPay AI.",
    };
  }

  try {
    const key = getUsageStorageKey(
      merchantId,
      reference
    );

    window.localStorage.setItem(
      key,
      String(usage.used + 1)
    );

    return {
      success: true,

      usage: getCopilotUsage(
        merchantId,
        reference
      ),
    };
  } catch {
    return {
      success: false,

      usage,

      message:
        "Unable to update AI usage. Please retry.",
    };
  }
}

// ============================================================
// Question Validation
// ============================================================

export function validateCopilotQuestion(
  question: string
): string | null {
  const trimmed = question.trim();

  if (!trimmed) {
    return "Enter a question about your fleet.";
  }

  if (trimmed.length < 3) {
    return "Please provide a clearer question.";
  }

  if (
    trimmed.length >
    COPILOT_CONFIG.MAX_QUESTION_LENGTH
  ) {
    return `Questions must be within ${COPILOT_CONFIG.MAX_QUESTION_LENGTH} characters.`;
  }

  return null;
}