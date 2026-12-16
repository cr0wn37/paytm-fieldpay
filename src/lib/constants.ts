import type {
  ExpenseCategory,
  VehicleClass,
  VerificationBucket,
  PaymentRail,
  Money,
} from "./types";

// ============================================================
// Application
// ============================================================

export const APP_NAME = "Paytm FieldPay";

export const APP_TAGLINE =
  "Let drivers pay. Let AI verify. Let owners stay in control.";

export const APP_SUBTITLE =
  "Merchant Delivery Fleet Module (PS2: Wallet)";

export const APP_TIMEZONE = "Asia/Kolkata";

export const APP_LOCALE = "en-IN";

export const APP_CURRENCY = "INR";

export const SCHEMA_VERSION = 1;

// ============================================================
// Browser Storage
// ============================================================

export const STORAGE_KEYS = {
  APP_STATE: "fieldpay_app_state_v1",
  UI_PREFERENCES: "fieldpay_ui_preferences_v1",
  MEDIA_DATABASE: "fieldpay_media_v1",
  RECEIPTS: "receipts",
  ODOMETER_IMAGES: "odometer_images",
  OFFLINE_QUEUE: "offline_queue",
} as const;

// ============================================================
// Wallet Configuration
// All monetary values are in paise.
// ============================================================

export const PAISE_PER_RUPEE = 100;

export const WALLET_LIMITS = {
  MAX_BALANCE: 200000 * PAISE_PER_RUPEE,
  PROPOSED_MONTHLY_DEBIT_CAP: 200000 * PAISE_PER_RUPEE,
  UPI_DEMO_THRESHOLD: 2000 * PAISE_PER_RUPEE,
  MIN_PAYMENT: 1 * PAISE_PER_RUPEE,
} as const;

export const SUBSCRIPTION = {
  NAME: "FieldPay",
  MONTHLY_PRICE: 499 * PAISE_PER_RUPEE,
  MAX_DRIVERS: 10,
} as const;

// ============================================================
// Default Spending Policy
// ============================================================

export const DEFAULT_POLICY = {
  weeklyBudget: 6500 * PAISE_PER_RUPEE,
  dailySpendCap: 4000 * PAISE_PER_RUPEE,
  maxSingleDieselFill: 3500 * PAISE_PER_RUPEE,
  dailyBhattaCap: 400 * PAISE_PER_RUPEE,

  allowedCategories: [
    "diesel",
    "tyres_spares",
    "repair",
    "bhatta",
  ] as ExpenseCategory[],

  nightWindowStart: "23:00",
  nightWindowEnd: "05:00",

  allowedNightCategories: [
    "repair",
  ] as ExpenseCategory[],

  requirePhotoAbove: 500 * PAISE_PER_RUPEE,

  categoryPhotoThresholds: {} as Partial<
    Record<ExpenseCategory, Money>
  >,
};

// ============================================================
// Expense Categories
// ============================================================

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "diesel",
  "tyres_spares",
  "repair",
  "bhatta",
];

export const CATEGORY_LABELS: Record<
  ExpenseCategory,
  string
> = {
  diesel: "Diesel",
  tyres_spares: "Tyres & Spares",
  repair: "Roadside Repair",
  bhatta: "Driver Bhatta",
};

export const CATEGORY_SHORT_LABELS: Record<
  ExpenseCategory,
  string
> = {
  diesel: "Diesel",
  tyres_spares: "Spares",
  repair: "Repair",
  bhatta: "Bhatta",
};

// ============================================================
// Payment Rails
// ============================================================

export const PAYMENT_RAIL_LABELS: Record<
  PaymentRail,
  string
> = {
  UPI_QR: "Wallet-on-UPI QR",
  RUPAY_CARD: "Contactless RuPay Prepaid Card",
};

export const PAYMENT_RAIL_SHORT_LABELS: Record<
  PaymentRail,
  string
> = {
  UPI_QR: "UPI QR",
  RUPAY_CARD: "RuPay",
};

// ============================================================
// Verification Configuration
// ============================================================

export const VERIFICATION_RULES = {
  AMOUNT_MISMATCH_TOLERANCE: 50 * PAISE_PER_RUPEE,
  MIN_LEGIBILITY_SCORE: 70,
  MAX_FUEL_LITRES: 45,
  FUEL_DRIFT_THRESHOLD_PERCENT: 25,
  FUEL_WARNING_THRESHOLD_PERCENT: 15,
  PROOF_WINDOW_HOURS: 24,
  FUEL_ANALYSIS_DAYS: 30,
  RECENT_FILL_WINDOW_DAYS: 6,
  HIGH_FILL_COUNT_THRESHOLD: 4,
} as const;

export const VERIFICATION_LABELS: Record<
  VerificationBucket,
  string
> = {
  GREEN: "Auto-Cleared",
  YELLOW: "Quick Check",
  RED: "Flagged",
};

// ============================================================
// Vehicle Fuel Baselines
// Demo values in paise per kilometre.
// ============================================================

export const VEHICLE_FUEL_BASELINES: Record<
  VehicleClass,
  Money
> = {
  TATA_ACE: 750,
  BOLERO_PICKUP: 950,
  EICHER_14FT: 1300,
};

export const VEHICLE_CLASS_LABELS: Record<
  VehicleClass,
  string
> = {
  TATA_ACE: "Tata Ace Gold",
  BOLERO_PICKUP: "Bolero Pickup",
  EICHER_14FT: "Eicher Pro 14ft",
};

// ============================================================
// GST Configuration
// ============================================================

export const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const NON_GST_CATEGORIES: ExpenseCategory[] = [
  "diesel",
  "bhatta",
];

export const GST_REVIEW_CATEGORIES: ExpenseCategory[] = [
  "tyres_spares",
  "repair",
];

export const SAMPLE_GST_RATE = 18;

// ============================================================
// Emergency Unlock
// ============================================================

export const EMERGENCY_CONFIG = {
  EXPIRY_MINUTES: 30,
  MAX_REASON_LENGTH: 250,
} as const;

// ============================================================
// Media Configuration
// ============================================================

export const MEDIA_CONFIG = {
  MAX_IMAGE_BYTES: 5 * 1024 * 1024,
  MAX_AUDIO_BYTES: 2 * 1024 * 1024,
  MAX_IMAGE_DIMENSION: 1600,
  IMAGE_QUALITY: 0.82,
  DRIVER_RECORDING_SECONDS: 5,
  OWNER_RECORDING_SECONDS: 30,
  MAX_REQUEST_BYTES: 4 * 1024 * 1024,
} as const;

export const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ACCEPTED_AUDIO_TYPES = [
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
  "audio/aac",
] as const;

// ============================================================
// AI Configuration
// ============================================================

export const AI_CONFIG = {
  DEFAULT_VERIFY_MODEL: "gemini-4-hydrogen",
  DEFAULT_VERIFY_FALLBACK_MODEL: "gemini-3.8-flash",
  DEFAULT_POLICY_MODEL: "gemini-3.5-flash-lite",
  REQUEST_TIMEOUT_MS: 30000,
  MAX_COMMAND_LENGTH: 1000,
  MAX_VOICE_NOTE_LENGTH: 1000,
} as const;

// ============================================================
// Demo Configuration
// ============================================================

export const DEMO_CONFIG = {
  DEFAULT_DRIVER_ID: "DRV-003",
  FLEET_SIZE: 5,
  HISTORY_DAYS: 30,
  DAYTIME: "14:15",
  LATE_NIGHT: "23:45",
  MONTHLY_SPEND_TARGET: 250000 * PAISE_PER_RUPEE,
} as const;

// ============================================================
// Example Voice Commands
// ============================================================

export const EXAMPLE_POLICY_COMMANDS = [
  {
    id: "ramesh-policy",
    label: "Set Ramesh's limits",
    command:
      "Ramesh Yadav ka weekly budget 6,000, daily cap 4,000, max diesel 3,500, aur raat 11 ke baad sirf repair allow karo",
  },
  {
    id: "suresh-policy",
    label: "Update bhatta & proof",
    command:
      "Suresh Patil ka daily bhatta ₹400 cap karo aur ₹2,000 ke upar spares pe photo mandatory rakho",
  },
  {
    id: "all-drivers-policy",
    label: "Set fleet-wide limits",
    command:
      "All drivers: weekly budget ₹6,500, daily limit ₹4,200, max single diesel fill ₹3,500",
  },
] as const;

// ============================================================
// Privacy & Consent
// ============================================================

export const DRIVER_CONSENT_TEXT =
  "Main bill photo aur voice note verification ke liye share karne ki anumati deta hoon — voice audio transcription ke baad delete ho jayega.";

export const DRIVER_CONSENT_ENGLISH =
  "I consent to sharing my receipt and voice note for expense verification. The app will discard the voice recording after transcription.";

// ============================================================
// Time Constants
// ============================================================

export const MINUTE_MS = 60 * 1000;

export const HOUR_MS = 60 * MINUTE_MS;

export const DAY_MS = 24 * HOUR_MS;

export const PROOF_WINDOW_MS =
  VERIFICATION_RULES.PROOF_WINDOW_HOURS * HOUR_MS;

// ============================================================
// UI Configuration
// ============================================================

export const UI_CONFIG = {
  TOAST_DURATION_MS: 4000,
  SEARCH_DEBOUNCE_MS: 250,
  TRANSACTIONS_PER_PAGE: 15,
  DESKTOP_BREAKPOINT: 1280,
} as const;