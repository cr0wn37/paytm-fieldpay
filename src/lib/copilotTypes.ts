import type {
  CopilotIntent,
  CopilotLanguage,
  CopilotMessage,
  CopilotConversationContext,
} from "./copilotSession";

import type {
  BudgetSimulationMode,
  CopilotIntelligence,
  CopilotSimulation,
} from "./copilotEngine";

// ============================================================
// Compact driver directory sent to OpenAI
// ============================================================

export interface CopilotDriverReference {
  id: string;
  name: string;
  vehicleNumber: string | null;
  fleetNumber: number | null;
  status: string;
}

// ============================================================
// Conversation history
// ============================================================

export interface CopilotRequestHistory {
  role: "user" | "assistant";
  content: string;
}

// ============================================================
// API request
// ============================================================

export interface CopilotRequest {
  question: string;

  history: CopilotRequestHistory[];

  context: {
    focusedDriverId: string | null;
    lastIntent: CopilotIntent | null;
    language: CopilotLanguage;
  };

  drivers: CopilotDriverReference[];

  fleetContext: {
    activeDrivers: number;
    flaggedDrivers: string[];
    fuelDriftDrivers: string[];
    attentionDriverIds: string[];
    pendingProofs: number;
    pendingEmergencyRequests: number;
    operatingMode: string;
  };
}

// ============================================================
// AI intent recognition
// ============================================================

export interface CopilotBudgetAdjustment {
  mode: BudgetSimulationMode;
  value: number;
}

export interface CopilotRecognizedIntent {
  intent: CopilotIntent;

  secondaryIntents: CopilotIntent[];

  language: CopilotLanguage;

  driverId: string | null;

  refersToPreviousDriver: boolean;

  budgetAdjustment:
    | CopilotBudgetAdjustment
    | null;

  clarificationQuestion: string | null;

  introduction: string;

  suggestedFollowUps: string[];
}

// ============================================================
// API success
// ============================================================

export interface CopilotApiSuccess {
  success: true;

  result: CopilotRecognizedIntent;

  metadata: {
    model: string;
    durationMs: number;
    inputTokens: number;
    outputTokens: number;
    cachedTokens: number;
  };
}

// ============================================================
// API errors
// ============================================================

export type CopilotErrorCode =
  | "INVALID_REQUEST"
  | "INVALID_AI_RESPONSE"
  | "API_KEY_MISSING"
  | "RATE_LIMITED"
  | "MODEL_UNAVAILABLE"
  | "REQUEST_TIMEOUT"
  | "SERVICE_ERROR"
  | "PAYLOAD_TOO_LARGE"
  | "MONTHLY_LIMIT_REACHED";

export interface CopilotApiFailure {
  success: false;
  code: CopilotErrorCode;
  message: string;
}

export type CopilotApiResponse =
  | CopilotApiSuccess
  | CopilotApiFailure;

// ============================================================
// Owner assistant presentation
// ============================================================

export type CopilotCardType =
  | "ATTENTION"
  | "FLEET_OVERVIEW"
  | "WALLETS"
  | "MONDAY_FUNDING"
  | "FUEL_IMPACT"
  | "DRIVER_EXPENSES"
  | "FLAGGED_EXPENSES"
  | "GST_SUMMARY"
  | "PROOFS"
  | "EMERGENCIES"
  | "DRIVER_STATUS"
  | "RECALLS"
  | "BUDGET_SIMULATION"
  | "OFFBOARDING_SIMULATION"
  | "POLICY_RECOMMENDATION"
  | "CLARIFICATION"
  | "UNSUPPORTED";

// ============================================================
// Complete locally calculated assistant answer
// ============================================================

export interface CopilotAnswer {
  id: string;

  question: string;

  content: string;

  intent: CopilotIntent;

  secondaryIntents: CopilotIntent[];

  language: CopilotLanguage;

  driverId: string | null;

  cards: CopilotCardType[];

  intelligence: CopilotIntelligence | null;

  simulation: CopilotSimulation | null;

  simulationError: string | null;

  suggestedFollowUps: string[];

  source: "LIVE_AI" | "CALCULATED_INSIGHT";

  createdAt: string;
}

// ============================================================
// Conversation state
// ============================================================

export interface CopilotChatState {
  messages: CopilotMessage[];

  answers: CopilotAnswer[];

  context: CopilotConversationContext;

  isLoading: boolean;

  error: string | null;
}