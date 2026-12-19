// ============================================================
// PAYTM FIELDPAY
// Shared Application Types & Data Contracts
// ============================================================

// ============================================================
// 1. Primitive Types
// ============================================================

// All internal financial values are stored in integer paise.
// Example: ₹6,500 = 650000 paise.

export type Money = number;

export type ISODateTime = string;

export type CalendarDate = string;

export type TimeOfDay = string;

export type DriverId = string;

export type VehicleId = string;

export type TransactionId = string;

export type EmergencyRequestId = string;

export type PolicyId = string;

// ============================================================
// 2. Application Types
// ============================================================

export type ViewMode =
  | "split"
  | "owner"
  | "driver";

export type OwnerTab =
  | "overview"
  | "audit"
  | "policies"
  | "gst";

export type ExpenseCategory =
  | "diesel"
  | "tyres_spares"
  | "repair"
  | "bhatta";

export type ExtractedCategory =
  | ExpenseCategory
  | "other";

export type PaymentRail =
  | "UPI_QR"
  | "RUPAY_CARD";

export type HistoricalPaymentRail =
  | PaymentRail
  | "CASH"
  | "EXTERNAL_UPI";

export type VehicleClass =
  | "TATA_ACE"
  | "BOLERO_PICKUP"
  | "EICHER_14FT";

export type VerificationBucket =
  | "GREEN"
  | "YELLOW"
  | "RED";

export type TransactionStatus =
  | "PROOF_PENDING"
  | "QUEUED_OFFLINE"
  | "VERIFYING"
  | "VERIFIED"
  | "VERIFICATION_FAILED"
  | "PROOF_REQUESTED"
  | "OVERDUE";

export type OwnerResolution =
  | "PENDING"
  | "AUTO_CLEARED"
  | "GRACE_PASSED"
  | "APPROVED"
  | "CLEARER_PHOTO_REQUESTED"
  | "DEDUCTION_SCHEDULED"
  | "DEDUCTION_APPLIED"
  | "UNDER_REVIEW"
  | "OVERRIDDEN";

export type TaxClassification =
  | "NON_GST"
  | "GST_ELIGIBLE"
  | "GST_REVIEW";

export type KycStatus =
  | "FULL_KYC_VERIFIED"
  | "KYC_PENDING";

export type DataSource =
  | "SEEDED"
  | "LIVE_DEMO";

export type OperatingMode =
  | "WALLET"
  | "SHADOW";

export type SupportedLanguage =
  | "en"
  | "hi"
  | "mr"
  | "hinglish";

export type SimulatedTime =
  | "NOW"
  | "DAYTIME"
  | "LATE_NIGHT";

// ============================================================
// 3. Merchant & Business Account
// ============================================================

export interface BusinessBankAccount {
  bankName: string;
  accountType: string;
  maskedAccountNumber: string;
  availableBalance: Money;
}

export interface SubscriptionPlan {
  name: string;
  monthlyPrice: Money;
  maxDrivers: number;
  status: "ACTIVE" | "INACTIVE";
}

export interface Merchant {
  id: string;
  businessName: string;
  ownerName: string;
  businessType: string;
  city: string;
  locality: string;
  state: string;
  gstin: string;
  bankAccount: BusinessBankAccount;
  subscription: SubscriptionPlan;
  joinedAt: ISODateTime;
}

// ============================================================
// 4. Vehicles
// ============================================================

export interface Vehicle {
  id: VehicleId;
  vehicleNumber: string;
  fleetNumber: number;
  model: string;
  vehicleClass: VehicleClass;
  route: string;
  routeCities: string[];
  fuelType: "DIESEL";
  currentOdometerKm: number;
  isActive: boolean;
}

// ============================================================
// 5. Driver Wallet
// ============================================================

export interface DriverWallet {
  id: string;
  driverId: DriverId;
  balance: Money;
  maximumBalance: Money;
  proposedMonthlyDebitCap: Money;
  kycStatus: KycStatus;
  issuerName: string;
  maskedCardNumber: string;
  isActive: boolean;
  lastFundedAt: ISODateTime | null;
  createdAt: ISODateTime;
}

// ============================================================
// 6. Spending Policies
// ============================================================

export interface SpendingPolicy {
  id: PolicyId;
  driverId: DriverId;

  weeklyBudget: Money;
  dailySpendCap: Money;
  maxSingleDieselFill: Money;
  dailyBhattaCap: Money;

  allowedCategories: ExpenseCategory[];

  nightWindowStart: TimeOfDay;
  nightWindowEnd: TimeOfDay;

  allowedNightCategories: ExpenseCategory[];

  requirePhotoAbove: Money;

  categoryPhotoThresholds: Partial<
    Record<ExpenseCategory, Money>
  >;

  updatedAt: ISODateTime;

  updatedBy:
    | "DEFAULT"
    | "MANUAL"
    | "AI_VOICE"
    | "AI_TEXT";
}

export type PolicyChanges = Partial<
  Pick<
    SpendingPolicy,
    | "weeklyBudget"
    | "dailySpendCap"
    | "maxSingleDieselFill"
    | "dailyBhattaCap"
    | "allowedCategories"
    | "nightWindowStart"
    | "nightWindowEnd"
    | "allowedNightCategories"
    | "requirePhotoAbove"
    | "categoryPhotoThresholds"
  >
>;

export type PolicyTarget = DriverId | "ALL";

export interface PolicyChangeRecord {
  id: string;
  driverId: DriverId;
  previousPolicy: SpendingPolicy;
  updatedPolicy: SpendingPolicy;
  source: SpendingPolicy["updatedBy"];
  originalCommand: string | null;
  summary: string;
  changedAt: ISODateTime;
}

// ============================================================
// 6A. Driver Lifecycle & Corporate Wallet Programme
// ============================================================

export type DriverLifecycleStatus =
  | "VERIFICATION_PENDING"
  | "ACTIVE"
  | "FROZEN"
  | "RECALL_PENDING"
  | "OFFBOARDED";

export type RecallStatus =
  | "PENDING"
  | "SETTLED"
  | "FAILED";

export type DriverLifecycleAction =
  | "DRIVER_CREATED"
  | "VCIP_VERIFIED"
  | "CONSENT_RECORDED"
  | "WALLET_ACTIVATED"
  | "WALLET_FROZEN"
  | "INITIAL_FUNDING"
  | "RECALL_INITIATED"
  | "RECALL_SETTLED"
  | "RECALL_FAILED"
  | "DRIVER_OFFBOARDED";

export interface DriverProgrammeConsent {
  dpdpConsent: boolean;

  dpdpConsentAt: ISODateTime | null;

  corporateRecallConsent: boolean;

  corporateRecallConsentAt: ISODateTime | null;

  consentVersion: string | null;

  consentLanguage: SupportedLanguage;

  consentSource:
    | "DEMO_SEED"
    | "SIMULATED_DRIVER"
    | null;
}

export interface WalletRecallRecord {
  id: string;

  driverId: DriverId;

  walletId: string;

  amount: Money;

  walletBalanceBefore: Money;

  destinationBankName: string;

  destinationMaskedAccount: string;

  status: RecallStatus;

  initiatedAt: ISODateTime;

  expectedSettlementAt: ISODateTime;

  settledAt: ISODateTime | null;

  failureReason: string | null;

  referenceNumber: string;

  pendingFlagsAtInitiation: number;

  isSimulated: boolean;
}

export interface DriverLifecycleEvent {
  id: string;

  driverId: DriverId;

  action: DriverLifecycleAction;

  timestamp: ISODateTime;

  description: string;

  amount: Money | null;

  referenceId: string | null;

  performedBy:
    | "OWNER"
    | "DRIVER"
    | "SYSTEM";
}

export interface DriverLifecycle {
  status: DriverLifecycleStatus;

  verificationCompletedAt: ISODateTime | null;

  consent: DriverProgrammeConsent;

  frozenAt: ISODateTime | null;

  offboardedAt: ISODateTime | null;

  offboardingReason: string | null;

  pendingAuthorizationAmount: Money;

  corporateFundingSource: {
    bankName: string;
    maskedAccountNumber: string;
  } | null;

  recallHistory: WalletRecallRecord[];

  events: DriverLifecycleEvent[];
}

// ============================================================
// 6B. Driver Onboarding
// ============================================================

export interface AddDriverInput {
  name: string;

  phoneNumber: string;

  vehicleNumber: string;

  vehicleClass: VehicleClass;

  weeklyBudget: Money;

  dailySpendCap: Money;

  preferredLanguage: SupportedLanguage;
}

export interface DriverVerificationInput {
  driverId: DriverId;

  dpdpConsent: boolean;

  corporateRecallConsent: boolean;
}

// ============================================================
// 6C. Driver Offboarding
// ============================================================

export interface DriverOffboardingPreview {
  driverId: DriverId;

  driverName: string;

  vehicleNumber: string;

  walletBalance: Money;

  pendingAuthorizationAmount: Money;

  recallableAmount: Money;

  unresolvedRedFlags: number;

  unresolvedYellowFlags: number;

  pendingProofs: number;

  pendingEmergencyRequests: number;

  pendingDeductions: Money;

  hasRecallConsent: boolean;

  canRecall: boolean;

  blockingReasons: string[];

  destinationBankName: string;

  destinationMaskedAccount: string;
}

export interface OffboardDriverInput {
  driverId: DriverId;

  reason: string;

  acknowledgePendingFlags: boolean;
}

// ============================================================
// 7. Drivers
// ============================================================

export interface Driver {
  id: DriverId;
  name: string;
  initials: string;
  maskedPhoneNumber: string;
  phoneFingerprint?: string;
  preferredLanguage: SupportedLanguage;
  vehicleId: VehicleId;
  wallet: DriverWallet;
  policy: SpendingPolicy;
  isActive: boolean;
  joinedAt: ISODateTime;
  lifecycle?: DriverLifecycle;
}

// ============================================================
// 8. Wallet Funding
// ============================================================

export type FundingRail =
  | "IMPS"
  | "NEFT";

export type FundingStatus =
  | "SUCCESS"
  | "PARTIAL"
  | "FAILED"
  | "SKIPPED";

export interface FundingEntry {
  id: string;
  driverId: DriverId;
  walletId: string;

  previousBalance: Money;
  scheduledAmount: Money;
  deductionAmount: Money;
  actualFundedAmount: Money;
  resultingBalance: Money;

  status: FundingStatus;
  reason: string | null;
}

export interface FundingBatch {
  id: string;
  merchantId: string;
  fundingRail: FundingRail;
  fundingWeek: CalendarDate;

  entries: FundingEntry[];

  totalScheduledAmount: Money;
  totalDeductions: Money;
  totalFundedAmount: Money;

  status: FundingStatus;
  createdAt: ISODateTime;
}

// ============================================================
// 9. Expense Deductions
// ============================================================

export interface ScheduledDeduction {
  id: string;
  driverId: DriverId;
  transactionId: TransactionId;
  amount: Money;
  remainingAmount: Money;
  reason: string;

  status:
    | "SCHEDULED"
    | "PARTIALLY_APPLIED"
    | "APPLIED"
    | "CANCELLED";

  scheduledAt: ISODateTime;
  appliedAt: ISODateTime | null;
  fundingBatchId: string | null;
}

// ============================================================
// 10. Payment Requests
// ============================================================

export interface PaymentRequest {
  id: string;
  driverId: DriverId;
  vehicleId: VehicleId;

  merchantName: string;
  merchantCity: string;

  amount: Money;
  category: ExpenseCategory;
  paymentRail: PaymentRail;

  simulatedTime: SimulatedTime;
  transactionTime: ISODateTime;

  emergencyRequestId: EmergencyRequestId | null;
}

// ============================================================
// 11. Financial Guardrails
// ============================================================

export type PolicyViolationCode =
  | "INVALID_AMOUNT"
  | "INVALID_MERCHANT"
  | "WALLET_INACTIVE"
  | "KYC_REQUIRED"
  | "INSUFFICIENT_BALANCE"
  | "DAILY_CAP_EXCEEDED"
  | "DIESEL_CAP_EXCEEDED"
  | "BHATTA_CAP_EXCEEDED"
  | "CATEGORY_BLOCKED"
  | "NIGHT_CATEGORY_BLOCKED"
  | "UPI_MERCHANT_REJECTION"
  | "MONTHLY_DEBIT_CAP_EXCEEDED"
  | "DUPLICATE_PAYMENT"
  | "INVALID_EMERGENCY_UNLOCK";

export interface PolicyViolation {
  code: PolicyViolationCode;
  title: string;
  message: string;
  canRequestEmergencyUnlock: boolean;
  limit?: Money;
  attemptedAmount?: Money;
}

export interface PaymentValidationResult {
  allowed: boolean;
  violations: PolicyViolation[];
  requiresPhoto: boolean;
  canRequestEmergencyUnlock: boolean;
  requiresRailSwitch: boolean;
}

export type PaymentResult =
  | {
      success: true;
      transaction: Transaction;
      updatedBalance: Money;
    }
  | {
      success: false;
      violations: PolicyViolation[];
    };

// ============================================================
// 12. Emergency Unlocks
// ============================================================

export type EmergencyStatus =
  | "PENDING"
  | "APPROVED"
  | "DECLINED"
  | "CONSUMED"
  | "EXPIRED";

export interface EmergencyRequest {
  id: EmergencyRequestId;
  driverId: DriverId;
  vehicleId: VehicleId;

  paymentRequest: PaymentRequest;

  reason: string;
  violations: PolicyViolationCode[];

  status: EmergencyStatus;

  requestedAt: ISODateTime;
  resolvedAt: ISODateTime | null;
  expiresAt: ISODateTime | null;

  consumedByTransactionId: TransactionId | null;
}

// ============================================================
// 13. Receipt & Media Types
// ============================================================

export type ReceiptMimeType =
  | "image/jpeg"
  | "image/png"
  | "image/webp";

export type AudioMimeType =
  | "audio/webm"
  | "audio/mp4"
  | "audio/mpeg"
  | "audio/wav"
  | "audio/ogg"
  | "audio/aac";

export interface ImageEvidence {
  dataUrl: string;
  mimeType: ReceiptMimeType;
  fileName: string;
  sizeBytes: number;
}

export interface AudioEvidence {
  dataUrl: string;
  mimeType: AudioMimeType;
  durationSeconds: number | null;
  sizeBytes: number;
}

export type SampleReceiptType =
  | "CLEAN_GST"
  | "BLURRY_MARATHI"
  | "AMOUNT_MISMATCH";

// ============================================================
// 14. Proof Submission
// ============================================================

export interface ProofSubmission {
  transactionId: TransactionId;

  receipt: ImageEvidence;

  voiceAudio: AudioEvidence | null;
  voiceNoteText: string | null;

  odometerPhoto: ImageEvidence | null;
  odometerReading: number | null;

  consentGiven: boolean;
  consentGivenAt: ISODateTime;

  submittedAt: ISODateTime;
}

export interface OfflineProofItem {
  id: string;
  transactionId: TransactionId;

  proof: ProofSubmission;

  status:
    | "QUEUED"
    | "SYNCING"
    | "FAILED";

  queuedAt: ISODateTime;
  retryCount: number;
  lastError: string | null;
  lastAttemptAt: ISODateTime | null;
}

// ============================================================
// 15. Permanent Evidence Record
// ============================================================

// Raw voice audio is deliberately excluded from this model.
// Media references point to browser-managed evidence storage.

export interface EvidenceRecord {
  receiptStorageKey: string | null;
  receiptHash: string | null;

  odometerStorageKey: string | null;
  odometerReading: number | null;

  voiceTranscriptOriginal: string | null;
  voiceTranscriptEnglish: string | null;

  evidenceSource:
    | "UPLOAD"
    | "SAMPLE"
    | "SEEDED";

  submittedAt: ISODateTime;
}

// ============================================================
// 16. Gemini Multimodal Extraction
// ============================================================

// Monetary values returned by Gemini are expressed in rupees.
// They are validated and converted to paise before calculations.

export interface GeminiExpenseExtraction {
  vendorName: string;

  extractedAmount: number | null;

  category: ExtractedCategory;

  fuelLitres: number | null;
  odometerReading: number | null;

  isGstEligible: boolean;
  gstin: string | null;
  gstAmount: number | null;

  voiceTranscriptOriginal: string | null;
  voiceTranscriptEnglish: string | null;

  legibilityScore: number;

  aiSummary: string;
}

// ============================================================
// 17. Verification Context
// ============================================================

export interface TripContext {
  vehicleId: VehicleId;
  vehicleClass: VehicleClass;
  vehicleModel: string;
  route: string;

  distanceSinceLastFillKm: number | null;
  previousOdometerKm: number | null;

  expectedCostPerKm: Money;
  peerAverageCostPerKm: Money | null;

  recentFuelFillCount: number;
  recentHighFillCount: number;

  historicalDriftPercentage: number | null;
}

export interface VerificationContext {
  transactionId: TransactionId;
  driverId: DriverId;

  merchantName: string;
  merchantCity: string;

  walletDebitAmount: Money;
  declaredCategory: ExpenseCategory;

  transactionTime: ISODateTime;

  tripContext: TripContext;

  previousReceiptHashes: string[];
}

// ============================================================
// 18. Deterministic Verification Checks
// ============================================================

export type VerificationCheckCode =
  | "AMOUNT_MATCH"
  | "DUPLICATE_RECEIPT"
  | "GSTIN_VALIDATION"
  | "TAX_CLASSIFICATION"
  | "FUEL_QUANTITY"
  | "CORRIDOR_BASELINE"
  | "MULTI_TRIP_DRIFT"
  | "RECEIPT_LEGIBILITY"
  | "CATEGORY_MATCH"
  | "CONSENT_CHECK";

export type VerificationCheckStatus =
  | "PASS"
  | "FAIL"
  | "WARNING"
  | "NOT_APPLICABLE"
  | "INSUFFICIENT_DATA";

export interface VerificationCheck {
  code: VerificationCheckCode;
  label: string;
  status: VerificationCheckStatus;
  description: string;
}

// ============================================================
// 19. GST & Tax Assessment
// ============================================================

export interface TaxAssessment {
  classification: TaxClassification;

  gstin: string | null;
  gstinFormatValid: boolean;

  taxableAmount: Money;
  gstAmount: Money;
  recoverableItc: Money;

  reason: string;
}

// ============================================================
// 20. Privacy & Consent Audit
// ============================================================

export interface DpdpAudit {
  consentGiven: boolean;
  consentGivenAt: ISODateTime | null;

  backgroundGps: false;

  txCityCheck: string;

  audioProvided: boolean;
  audioPurgedAt: ISODateTime | null;

  processingSource:
    | "SEEDED"
    | "LIVE_AI";
}

// ============================================================
// 21. Final Verification Result
// ============================================================

export interface VerificationResult {
  bucket: VerificationBucket;

  summary: string;
  reasons: string[];

  extraction: GeminiExpenseExtraction;

  extractedAmountPaise: Money | null;
  amountDifference: Money | null;

  duplicateDetected: boolean;
  receiptHash: string;

  checks: VerificationCheck[];

  taxAssessment: TaxAssessment;

  dpdpAudit: DpdpAudit;

  modelUsed: string | null;
  verifiedAt: ISODateTime;
}

// ============================================================
// 22. Owner Resolution History
// ============================================================

export interface ResolutionRecord {
  id: string;
  transactionId: TransactionId;

  action: OwnerResolution;
  note: string | null;

  adjustmentAmount: Money | null;

  resolvedAt: ISODateTime;
}

// ============================================================
// 23. Main Transaction Record
// ============================================================

export interface Transaction {
  id: TransactionId;
  paymentRequestId: string;

  merchantId: string;
  driverId: DriverId;
  vehicleId: VehicleId;

  merchantName: string;
  merchantCity: string;

  category: ExpenseCategory;
  amount: Money;

  paymentRail: HistoricalPaymentRail;
  operatingMode: OperatingMode;

  walletBalanceAfter: Money | null;

  transactionTime: ISODateTime;

  proofRequired: boolean;
  proofDeadline: ISODateTime;

  status: TransactionStatus;

  evidence: EvidenceRecord | null;
  verification: VerificationResult | null;

  ownerResolution: OwnerResolution;
  resolutionHistory: ResolutionRecord[];

  emergencyRequestId: EmergencyRequestId | null;

  source: DataSource;

  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

// ============================================================
// 24. Trip History & Fuel Analytics
// ============================================================

export interface TripRecord {
  id: string;
  driverId: DriverId;
  vehicleId: VehicleId;

  date: CalendarDate;
  route: string;

  distanceKm: number;
  dieselSpend: Money;
  fuelLitres: number;

  openingOdometerKm: number;
  closingOdometerKm: number;

  linkedTransactionIds: TransactionId[];

  source: DataSource;
}

export interface FleetHistoryRecord {
  id: string;
  date: CalendarDate;
  driverId: DriverId;
  vehicleId: VehicleId;

  dieselSpend: Money;
  tyresSparesSpend: Money;
  repairSpend: Money;
  bhattaSpend: Money;

  totalSpend: Money;

  includedTransactionIds: TransactionId[];
}

export interface VehicleFuelAnalytics {
  vehicleId: VehicleId;
  driverId: DriverId;

  vehicleNumber: string;
  vehicleModel: string;
  fleetNumber: number;

  totalDistanceKm: number;
  totalDieselSpend: Money;

  averageCostPerKm: Money;
  averageCostPer100Km: Money;

  baselineCostPerKm: Money;
  peerAverageCostPerKm: Money | null;

  driftPercentage: number | null;

  status:
    | "NORMAL"
    | "ELEVATED"
    | "FLAGGED"
    | "INSUFFICIENT_DATA";

  explanation: string;
}

// ============================================================
// 25. Owner Dashboard Analytics
// ============================================================

export interface DashboardMetrics {
  monthlyFleetSpend: Money;
  totalWalletBalance: Money;

  greenCount: number;
  yellowCount: number;
  redCount: number;

  pendingProofCount: number;
  pendingReviewCount: number;
  pendingEmergencyCount: number;

  potentialRecoverableItc: Money;
  scheduledDeductions: Money;

  activeDriverCount: number;
}

export interface DriverSpendBreakdown {
  driverId: DriverId;
  driverName: string;

  vehicleId: VehicleId;
  vehicleNumber: string;

  diesel: Money;
  tyresSpares: Money;
  repair: Money;
  bhatta: Money;

  totalSpend: Money;

  transactionCount: number;
  flaggedCount: number;

  potentialRecoverableItc: Money;
}

export interface TaxSummary {
  nonGstSpend: Money;
  nonGstCount: number;

  gstEligibleSpend: Money;
  gstEligibleCount: number;

  gstReviewSpend: Money;
  gstReviewCount: number;

  potentialRecoverableItc: Money;
}

// ============================================================
// 26. AI Policy Compiler
// ============================================================

export interface PolicyDriverContext {
  id: DriverId;
  name: string;
}

export interface CompilePolicyRequest {
  inputType: "TEXT" | "AUDIO";

  text: string | null;
  audio: AudioEvidence | null;

  drivers: PolicyDriverContext[];

  consentGiven: boolean;
}

export interface CompiledPolicy {
  targetDriver: PolicyTarget;

  changes: PolicyChanges;

  originalTranscript: string;

  summary: string;

  inputType: "TEXT" | "AUDIO";

  modelUsed: string;
  compiledAt: ISODateTime;
}

export interface PolicyPreviewItem {
  driverId: DriverId;
  driverName: string;

  previousPolicy: SpendingPolicy;
  proposedPolicy: SpendingPolicy;

  changedFields: (keyof PolicyChanges)[];
}

// ============================================================
// 27. Expense Verification API
// ============================================================

export interface VerifyExpenseRequest {
  proof: ProofSubmission;
  context: VerificationContext;
}

// ============================================================
// 28. API Response Contracts
// ============================================================

export type ApiErrorCode =
  | "MISSING_API_KEY"
  | "INVALID_INPUT"
  | "INVALID_MEDIA"
  | "FILE_TOO_LARGE"
  | "CONSENT_REQUIRED"
  | "MODEL_UNAVAILABLE"
  | "RATE_LIMITED"
  | "INVALID_AI_RESPONSE"
  | "REQUEST_TIMEOUT"
  | "DRIVER_NOT_FOUND"
  | "AMBIGUOUS_DRIVER"
  | "INVALID_POLICY"
  | "NETWORK_ERROR"
  | "INTERNAL_ERROR";

export interface ApiError {
  code: ApiErrorCode;
  message: string;
  retryable: boolean;
}

export type ApiResponse<T> =
  | {
      success: true;
      data: T;
    }
  | {
      success: false;
      error: ApiError;
    };

export type CompilePolicyResponse =
  ApiResponse<CompiledPolicy>;

export type VerifyExpenseResponse =
  ApiResponse<VerificationResult>;

// ============================================================
// 29. Application State
// ============================================================

export interface FieldPayState {
  schemaVersion: number;

  merchant: Merchant;

  drivers: Driver[];
  vehicles: Vehicle[];

  transactions: Transaction[];

  trips: TripRecord[];
  fleetHistory: FleetHistoryRecord[];

  fundingBatches: FundingBatch[];
  emergencyRequests: EmergencyRequest[];

  scheduledDeductions: ScheduledDeduction[];
  policyHistory: PolicyChangeRecord[];

  operatingMode: OperatingMode;

  initializedAt: ISODateTime;
  lastUpdatedAt: ISODateTime;
}

// ============================================================
// 30. UI State
// ============================================================

export interface FieldPayUIState {
  viewMode: ViewMode;
  activeOwnerTab: OwnerTab;

  selectedDriverId: DriverId;
  selectedTransactionId: TransactionId | null;

  isOfflineMode: boolean;
  isJudgeGuideOpen: boolean;

  isHydrated: boolean;
}

// ============================================================
// 31. Toast Notifications
// ============================================================

export type ToastType =
  | "SUCCESS"
  | "ERROR"
  | "WARNING"
  | "INFO";

export interface ToastNotification {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
  duration?: number;
}