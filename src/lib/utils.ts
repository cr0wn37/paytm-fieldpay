import {
  APP_CURRENCY,
  APP_LOCALE,
  APP_TIMEZONE,
  DAY_MS,
  DEMO_CONFIG,
  GSTIN_REGEX,
  HOUR_MS,
  PAISE_PER_RUPEE,
} from "./constants";

import type {
  CalendarDate,
  ISODateTime,
  Money,
  SimulatedTime,
  TimeOfDay,
} from "./types";

// ============================================================
// Currency Conversion
// ============================================================

export function toPaise(rupees: number): Money {
  if (!Number.isFinite(rupees)) {
    throw new Error("Invalid rupee amount.");
  }

  const paise = Math.round(
    (rupees + Math.sign(rupees) * Number.EPSILON) *
      PAISE_PER_RUPEE
  );

  if (!Number.isSafeInteger(paise)) {
    throw new Error("Amount exceeds safe integer range.");
  }

  return paise;
}

export function toRupees(paise: Money): number {
  if (!Number.isSafeInteger(paise)) {
    throw new Error("Invalid paise amount.");
  }

  return paise / PAISE_PER_RUPEE;
}

export function parseMoney(value: string): Money | null {
  const cleaned = value
    .trim()
    .replace(/[₹,\s]/g, "");

  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }

  const [whole, decimal = ""] = cleaned.split(".");

  const paise =
    Number(whole) * PAISE_PER_RUPEE +
    Number(decimal.padEnd(2, "0"));

  return Number.isSafeInteger(paise) ? paise : null;
}

export function isValidMoney(value: unknown): value is Money {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

// ============================================================
// Indian Currency Formatting
// ============================================================

const currencyFormatter = new Intl.NumberFormat(APP_LOCALE, {
  style: "currency",
  currency: APP_CURRENCY,
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const preciseCurrencyFormatter = new Intl.NumberFormat(
  APP_LOCALE,
  {
    style: "currency",
    currency: APP_CURRENCY,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }
);

export function formatCurrency(
  amount: Money,
  showDecimals = false
): string {
  const rupees = toRupees(amount);

  return showDecimals
    ? preciseCurrencyFormatter.format(rupees)
    : currencyFormatter.format(rupees);
}

export function formatCompactCurrency(
  amount: Money
): string {
  const rupees = toRupees(amount);
  const absolute = Math.abs(rupees);

  const sign = rupees < 0 ? "-" : "";

  if (absolute >= 10000000) {
    return `${sign}₹${Number(
      (absolute / 10000000).toFixed(2)
    )} Cr`;
  }

  if (absolute >= 100000) {
    return `${sign}₹${Number(
      (absolute / 100000).toFixed(2)
    )}L`;
  }

  if (absolute >= 1000) {
    return `${sign}₹${Number(
      (absolute / 1000).toFixed(2)
    )}K`;
  }

  return formatCurrency(amount);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat(APP_LOCALE, {
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPercentage(
  value: number,
  decimals = 1,
  showSign = false
): string {
  if (!Number.isFinite(value)) {
    return "—";
  }

  const sign = showSign && value > 0 ? "+" : "";

  return `${sign}${value.toFixed(decimals)}%`;
}

// ============================================================
// Date and Time
// ============================================================

type DateInput = string | number | Date;

function asDate(value: DateInput): Date {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid date.");
  }

  return date;
}

export function nowISO(): ISODateTime {
  return new Date().toISOString();
}

export function getISTDate(
  value: DateInput = new Date()
): CalendarDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(asDate(value));

  const year = parts.find(
    (part) => part.type === "year"
  )?.value;

  const month = parts.find(
    (part) => part.type === "month"
  )?.value;

  const day = parts.find(
    (part) => part.type === "day"
  )?.value;

  return `${year}-${month}-${day}`;
}

export function getISTTime(
  value: DateInput = new Date()
): TimeOfDay {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(asDate(value));
}

export function createISTDateTime(
  date: CalendarDate,
  time: TimeOfDay
): ISODateTime {
  return asDate(
    `${date}T${time}:00+05:30`
  ).toISOString();
}

export function formatDate(
  value: DateInput
): string {
  return new Intl.DateTimeFormat(APP_LOCALE, {
    timeZone: APP_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(asDate(value));
}

export function formatShortDate(
  value: DateInput
): string {
  return new Intl.DateTimeFormat(APP_LOCALE, {
    timeZone: APP_TIMEZONE,
    day: "2-digit",
    month: "short",
  }).format(asDate(value));
}

export function formatTime(
  value: DateInput
): string {
  return new Intl.DateTimeFormat(APP_LOCALE, {
    timeZone: APP_TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(asDate(value));
}

export function formatDateTime(
  value: DateInput
): string {
  return `${formatShortDate(value)}, ${formatTime(value)}`;
}

export function addHours(
  value: DateInput,
  hours: number
): ISODateTime {
  return new Date(
    asDate(value).getTime() + hours * HOUR_MS
  ).toISOString();
}

export function addDays(
  value: DateInput,
  days: number
): ISODateTime {
  return new Date(
    asDate(value).getTime() + days * DAY_MS
  ).toISOString();
}

export function isToday(
  value: DateInput,
  reference: DateInput = new Date()
): boolean {
  return getISTDate(value) === getISTDate(reference);
}

export function isSameMonth(
  first: DateInput,
  second: DateInput = new Date()
): boolean {
  return (
    getISTDate(first).slice(0, 7) ===
    getISTDate(second).slice(0, 7)
  );
}

export function getWeekStart(
  value: DateInput = new Date()
): CalendarDate {
  const date = new Date(
    `${getISTDate(value)}T00:00:00Z`
  );

  const day = date.getUTCDay();

  const daysSinceMonday = (day + 6) % 7;

  date.setUTCDate(
    date.getUTCDate() - daysSinceMonday
  );

  return date.toISOString().slice(0, 10);
}

export function getNextMonday(
  value: DateInput = new Date()
): CalendarDate {
  const monday = getWeekStart(value);

  return addDays(
    `${monday}T00:00:00Z`,
    7
  ).slice(0, 10);
}

// ============================================================
// Payment Time Simulation
// ============================================================

export function getSimulatedTransactionTime(
  mode: SimulatedTime,
  reference: DateInput = new Date()
): ISODateTime {
  const date = getISTDate(reference);

  if (mode === "DAYTIME") {
    return createISTDateTime(
      date,
      DEMO_CONFIG.DAYTIME
    );
  }

  if (mode === "LATE_NIGHT") {
    return createISTDateTime(
      date,
      DEMO_CONFIG.LATE_NIGHT
    );
  }

  return asDate(reference).toISOString();
}

export function isValidTime(
  value: string
): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function timeToMinutes(
  time: TimeOfDay
): number {
  if (!isValidTime(time)) {
    throw new Error("Invalid time format.");
  }

  const [hours, minutes] = time
    .split(":")
    .map(Number);

  return hours * 60 + minutes;
}

export function isWithinTimeWindow(
  current: TimeOfDay,
  start: TimeOfDay,
  end: TimeOfDay
): boolean {
  const currentMinutes = timeToMinutes(current);
  const startMinutes = timeToMinutes(start);
  const endMinutes = timeToMinutes(end);

  if (startMinutes === endMinutes) {
    return false;
  }

  if (startMinutes < endMinutes) {
    return (
      currentMinutes >= startMinutes &&
      currentMinutes < endMinutes
    );
  }

  return (
    currentMinutes >= startMinutes ||
    currentMinutes < endMinutes
  );
}

// ============================================================
// Proof Deadline
// ============================================================

export function getProofTimeRemaining(
  deadline: ISODateTime,
  reference: DateInput = new Date()
): string {
  const difference =
    asDate(deadline).getTime() -
    asDate(reference).getTime();

  if (difference <= 0) {
    return "Overdue";
  }

  const hours = Math.floor(
    difference / HOUR_MS
  );

  const minutes = Math.floor(
    (difference % HOUR_MS) / 60000
  );

  if (hours === 0) {
    return `${Math.max(1, minutes)}m left`;
  }

  return `${hours}h ${minutes}m left`;
}

// ============================================================
// Financial Calculations
// ============================================================

export function sumMoney(
  amounts: readonly Money[]
): Money {
  return amounts.reduce((total, amount) => {
    if (!Number.isSafeInteger(amount)) {
      throw new Error("Invalid monetary value.");
    }

    const result = total + amount;

    if (!Number.isSafeInteger(result)) {
      throw new Error("Monetary total exceeds safe range.");
    }

    return result;
  }, 0);
}

export function calculatePercentage(
  value: number,
  total: number
): number {
  if (
    !Number.isFinite(value) ||
    !Number.isFinite(total) ||
    total <= 0
  ) {
    return 0;
  }

  return (value / total) * 100;
}

export function calculateDrift(
  actual: number,
  baseline: number
): number | null {
  if (
    !Number.isFinite(actual) ||
    !Number.isFinite(baseline) ||
    baseline <= 0
  ) {
    return null;
  }

  return ((actual - baseline) / baseline) * 100;
}

export function clamp(
  value: number,
  minimum: number,
  maximum: number
): number {
  return Math.min(
    Math.max(value, minimum),
    maximum
  );
}

export function getProgressPercentage(
  value: number,
  maximum: number
): number {
  return clamp(
    calculatePercentage(value, maximum),
    0,
    100
  );
}

// ============================================================
// GSTIN Format Validation
// ============================================================

export function normalizeGSTIN(
  gstin: string
): string {
  return gstin
    .trim()
    .toUpperCase()
    .replace(/\s/g, "");
}

export function isValidGSTINFormat(
  gstin: string | null | undefined
): boolean {
  if (!gstin) {
    return false;
  }

  return GSTIN_REGEX.test(
    normalizeGSTIN(gstin)
  );
}

// ============================================================
// General Helpers
// ============================================================

export function generateId(
  prefix: string
): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function getInitials(
  name: string
): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

export function normalizeText(
  value: string
): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function cn(
  ...classes: Array<
    string | false | null | undefined
  >
): string {
  return classes.filter(Boolean).join(" ");
}

export function getErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  return fallback;
}