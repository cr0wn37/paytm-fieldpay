"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  useFieldPay,
  useFuelAnalytics,
} from "./useFieldPay";

import {
  runFieldPayWatch,
  WATCH_CONFIG,
} from "../lib/fieldPayWatch";

import type {
  WatchAlert,
  WatchScanResult,
} from "../lib/fieldPayWatch";

import {
  getISTDate,
  nowISO,
  addDays,
} from "../lib/utils";

// ============================================================
// Configuration
// ============================================================

const WATCH_STORAGE_KEY =
  "fieldpay_watch_v1";

const CHECK_INTERVAL_MS = 30_000;

const MAX_HISTORY = 30;

const DEFAULT_SCAN_TIME =
  String(
    WATCH_CONFIG.DAILY_SCAN_HOUR_IST
  ).padStart(2, "0") + ":00";

// ============================================================
// Types
// ============================================================

export type WatchScanMode =
  | "AUTOMATIC"
  | "MANUAL";

export interface WatchHistoryEntry {
  scannedAt: string;

  mode: WatchScanMode;

  criticalCount: number;

  warningCount: number;

  infoCount: number;

  totalAlerts: number;
}

interface WatchStorage {
  merchantId: string;

  initializedAt: string;

  scanTime: string;

  lastAutomaticDate: string | null;

  lastScan: WatchScanResult | null;

  dismissed: Record<string, string>;

  read: Record<string, string>;

  history: WatchHistoryEntry[];
}

// ============================================================
// Storage Helpers
// ============================================================

function createWatchStorage(
  merchantId: string,
  initializedAt: string
): WatchStorage {
  return {
    merchantId,

    initializedAt,

    scanTime: DEFAULT_SCAN_TIME,

    lastAutomaticDate: null,

    lastScan: null,

    dismissed: {},

    read: {},

    history: [],
  };
}

function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(
    value
  );
}

function loadWatchStorage(
  merchantId: string,
  initializedAt: string
): WatchStorage {
  const fallback = createWatchStorage(
    merchantId,
    initializedAt
  );

  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const raw = localStorage.getItem(
      WATCH_STORAGE_KEY
    );

    if (!raw) {
      return fallback;
    }

    const stored = JSON.parse(
      raw
    ) as WatchStorage;

    if (
      !stored ||
      stored.merchantId !== merchantId ||
      stored.initializedAt !== initializedAt ||
      !isValidTime(stored.scanTime) ||
      !Array.isArray(stored.history) ||
      !stored.dismissed ||
      !stored.read ||
      (
        stored.lastScan !== null &&
        !Array.isArray(
          stored.lastScan?.alerts
        )
      )
    ) {
      return fallback;
    }

    return stored;
  } catch {
    return fallback;
  }
}

function saveWatchStorage(
  data: WatchStorage
): boolean {
  try {
    localStorage.setItem(
      WATCH_STORAGE_KEY,
      JSON.stringify(data)
    );

    return true;
  } catch {
    return false;
  }
}

// ============================================================
// IST Scheduling
// ============================================================

function getCurrentISTTime(
  reference: string
): string {
  return new Intl.DateTimeFormat(
    "en-GB",
    {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }
  ).format(new Date(reference));
}

export function formatWatchTime(
  value: string
): string {
  const [hour, minute] = value
    .split(":")
    .map(Number);

  const displayHour = hour % 12 || 12;

  const period =
    hour >= 12 ? "PM" : "AM";

  return (
    `${displayHour}:` +
    `${String(minute).padStart(2, "0")} ` +
    period
  );
}

// ============================================================
// Duplicate Alert Prevention
// ============================================================

function getAlertFingerprint(
  alert: WatchAlert
): string {
  return JSON.stringify([
    alert.id,
    alert.severity,
    alert.description,
    alert.financialImpact ?? null,
    alert.transactionId ?? null,
  ]);
}

function retainCurrentAlerts(
  previous: Record<string, string>,
  alerts: WatchAlert[]
): Record<string, string> {
  const retained: Record<string, string> =
    {};

  for (const alert of alerts) {
    const fingerprint =
      getAlertFingerprint(alert);

    if (previous[alert.id] === fingerprint) {
      retained[alert.id] = fingerprint;
    }
  }

  return retained;
}

// ============================================================
// FieldPay Watch Hook
// ============================================================

export function useFieldPayWatch() {
  const {
    state,
    isResetting,
    showToast,
  } = useFieldPay();

  const { vehicles } = useFuelAnalytics();

  const [watch, setWatch] =
    useState<WatchStorage>(() =>
      createWatchStorage(
        state.merchant.id,
        state.initializedAt
      )
    );

  const [isScanning, setIsScanning] =
    useState(false);

  const [ready, setReady] =
    useState(false);

  const watchRef =
    useRef<WatchStorage>(watch);

  const scanningRef = useRef(false);

  const stateRef = useRef(state);

  const vehiclesRef = useRef(vehicles);

  const resettingRef = useRef(isResetting);

  const toastRef = useRef(showToast);

  // Keep the scheduler connected to live data.

  useEffect(() => {
    stateRef.current = state;
    vehiclesRef.current = vehicles;
    resettingRef.current = isResetting;
    toastRef.current = showToast;
  }, [
    state,
    vehicles,
    isResetting,
    showToast,
  ]);

  // ==========================================================
  // Save Monitoring State
  // ==========================================================

  const commitWatch = useCallback(
    (next: WatchStorage) => {
      watchRef.current = next;

      setWatch(next);

      const saved = saveWatchStorage(next);

      if (!saved) {
        toastRef.current(
          "WARNING",
          "Watch history unavailable",
          "The scan completed, but browser storage could not be updated."
        );
      }
    },
    []
  );

  // ==========================================================
  // Execute Monitoring Scan
  // ==========================================================

  const executeScan = useCallback(
    (
      mode: WatchScanMode,
      scheduledDate?: string
    ) => {
      if (
        scanningRef.current ||
        resettingRef.current
      ) {
        return;
      }

      const currentState = stateRef.current;

      const previous = watchRef.current;

      if (
        previous.initializedAt !==
          currentState.initializedAt ||
        previous.merchantId !==
          currentState.merchant.id
      ) {
        return;
      }

      scanningRef.current = true;

      setIsScanning(true);

      try {
        const reference = nowISO();

        const result = runFieldPayWatch(
          currentState,
          vehiclesRef.current,
          reference,
          mode === "AUTOMATIC"
        );

        const dismissed = retainCurrentAlerts(
          previous.dismissed,
          result.alerts
        );

        const read = retainCurrentAlerts(
          previous.read,
          result.alerts
        );

        const previousFingerprints = new Set(
          (
            previous.lastScan?.alerts ?? []
          ).map(getAlertFingerprint)
        );

        const newAlerts = result.alerts.filter(
          (alert) =>
            !previousFingerprints.has(
              getAlertFingerprint(alert)
            )
        );

        const historyEntry: WatchHistoryEntry = {
          scannedAt: result.scannedAt,

          mode,

          criticalCount: result.criticalCount,

          warningCount: result.warningCount,

          infoCount: result.infoCount,

          totalAlerts: result.alerts.length,
        };

        const next: WatchStorage = {
          ...previous,

          lastScan: result,

          lastAutomaticDate:
            mode === "AUTOMATIC"
              ? scheduledDate ??
                getISTDate(reference)
              : previous.lastAutomaticDate,

          dismissed,

          read,

          history: [
            historyEntry,
            ...previous.history,
          ].slice(0, MAX_HISTORY),
        };

        commitWatch(next);

        // Manual scans always provide feedback.

        if (mode === "MANUAL") {
          toastRef.current(
            "SUCCESS",
            "Fleet scan completed",
            result.alerts.length === 0
              ? "No unusual activity detected."
              : `${result.alerts.length} alerts detected. ${newAlerts.length} new or updated.`
          );
        }

        // Automatic scans notify only for new issues.

        if (
          mode === "AUTOMATIC" &&
          newAlerts.length > 0
        ) {
          const critical = newAlerts.filter(
            (alert) =>
              alert.severity === "CRITICAL"
          ).length;

          toastRef.current(
            "WARNING",
            "FieldPay Watch",
            critical > 0
              ? `${critical} new critical alerts require your attention.`
              : `${newAlerts.length} new fleet alerts are available.`
          );
        }
      } catch (error) {
        console.error(
          "[FieldPay Watch] Scan failed",
          error
        );

        toastRef.current(
          "ERROR",
          "Fleet scan unavailable",
          "Unable to complete monitoring. Please retry."
        );
      } finally {
        scanningRef.current = false;

        setIsScanning(false);
      }
    },
    [commitWatch]
  );

  // ==========================================================
  // Check Whether Scheduled Scan Is Due
  // ==========================================================

  const checkSchedule = useCallback(() => {
    if (
      resettingRef.current ||
      scanningRef.current
    ) {
      return;
    }

    const current = watchRef.current;

    const reference = nowISO();

    const today = getISTDate(reference);

    const currentTime =
      getCurrentISTTime(reference);

    const dueDate =
      currentTime >= current.scanTime
        ? today
        : getISTDate(
            addDays(reference, -1)
          );

    const initializationDate = getISTDate(
      current.initializedAt
    );

    if (dueDate < initializationDate) {
      return;
    }

    if (
      current.lastAutomaticDate !== null &&
      current.lastAutomaticDate >= dueDate
    ) {
      return;
    }

    executeScan("AUTOMATIC", dueDate);
  }, [executeScan]);

  // ==========================================================
  // Load Stored Alerts and Start Scheduler
  // ==========================================================

  useEffect(() => {
    const merchantId = state.merchant.id;

    const initializedAt = state.initializedAt;

    const initialize = window.setTimeout(
      () => {
        const stored = loadWatchStorage(
          merchantId,
          initializedAt
        );

        watchRef.current = stored;

        setWatch(stored);

        setReady(true);

        checkSchedule();
      },
      0
    );

    const interval = window.setInterval(
      checkSchedule,
      CHECK_INTERVAL_MS
    );

    function handleVisibility() {
      if (
        document.visibilityState === "visible"
      ) {
        checkSchedule();
      }
    }

    function handleStorage(
      event: StorageEvent
    ) {
      if (
        event.key !== WATCH_STORAGE_KEY ||
        !event.newValue
      ) {
        return;
      }

      const updated = loadWatchStorage(
        merchantId,
        initializedAt
      );

      watchRef.current = updated;

      setWatch(updated);
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibility
    );

    window.addEventListener(
      "focus",
      checkSchedule
    );

    window.addEventListener(
      "storage",
      handleStorage
    );

    return () => {
      window.clearTimeout(initialize);

      window.clearInterval(interval);

      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );

      window.removeEventListener(
        "focus",
        checkSchedule
      );

      window.removeEventListener(
        "storage",
        handleStorage
      );
    };
  }, [
    state.merchant.id,
    state.initializedAt,
    checkSchedule,
  ]);

  // ==========================================================
  // Manual Scan
  // ==========================================================

  const runScanNow = useCallback(() => {
    executeScan("MANUAL");
  }, [executeScan]);

  // ==========================================================
  // Owner-Editable Scan Time
  // ==========================================================

  const updateScanTime = useCallback(
    (time: string) => {
      if (!isValidTime(time)) {
        return;
      }

      const previous = watchRef.current;

      if (previous.scanTime === time) {
        return;
      }

      commitWatch({
        ...previous,
        scanTime: time,
      });

      toastRef.current(
        "SUCCESS",
        "Monitoring schedule updated",
        `Daily fleet scan scheduled for ${formatWatchTime(
          time
        )} IST.`
      );

      checkSchedule();
    },
    [commitWatch, checkSchedule]
  );

  // ==========================================================
  // Mark Individual Notification As Read
  // ==========================================================

  const markAsRead = useCallback(
    (alert: WatchAlert) => {
      const previous = watchRef.current;

      commitWatch({
        ...previous,

        read: {
          ...previous.read,

          [alert.id]:
            getAlertFingerprint(alert),
        },
      });
    },
    [commitWatch]
  );

  // ==========================================================
  // Mark All Notifications As Read
  // ==========================================================

  const markAllAsRead = useCallback(() => {
    const previous = watchRef.current;

    const read = {
      ...previous.read,
    };

    for (const alert of
      previous.lastScan?.alerts ?? []) {
      read[alert.id] =
        getAlertFingerprint(alert);
    }

    commitWatch({
      ...previous,
      read,
    });
  }, [commitWatch]);

  // ==========================================================
  // Dismiss Individual Notification
  // ==========================================================

  const dismissAlert = useCallback(
    (alert: WatchAlert) => {
      const previous = watchRef.current;

      commitWatch({
        ...previous,

        dismissed: {
          ...previous.dismissed,

          [alert.id]:
            getAlertFingerprint(alert),
        },
      });
    },
    [commitWatch]
  );

  // ==========================================================
  // Restore Dismissed Notifications
  // ==========================================================

  const restoreDismissed = useCallback(() => {
    const previous = watchRef.current;

    commitWatch({
      ...previous,

      dismissed: {},
    });
  }, [commitWatch]);

  // ==========================================================
  // Notification Counts
  // ==========================================================

  const alerts = (
    watch.lastScan?.alerts ?? []
  ).filter(
    (alert) =>
      watch.dismissed[alert.id] !==
      getAlertFingerprint(alert)
  );

  const unreadAlerts = alerts.filter(
    (alert) =>
      watch.read[alert.id] !==
      getAlertFingerprint(alert)
  );

  function isUnread(alert: WatchAlert) {
    return (
      watch.read[alert.id] !==
      getAlertFingerprint(alert)
    );
  }

  const criticalCount = alerts.filter(
    (alert) =>
      alert.severity === "CRITICAL"
  ).length;

  const warningCount = alerts.filter(
    (alert) =>
      alert.severity === "WARNING"
  ).length;

  const infoCount = alerts.filter(
    (alert) =>
      alert.severity === "INFO"
  ).length;

  // ==========================================================
  // Public Hook
  // ==========================================================

  return {
    ready,

    alerts,

    unreadCount: unreadAlerts.length,

    criticalCount,

    warningCount,

    infoCount,

    dismissedCount: Object.keys(
      watch.dismissed
    ).length,

    scanTime: watch.scanTime,

    lastScan: watch.lastScan,

    history: watch.history,

    isScanning,

    runScanNow,

    updateScanTime,

    markAsRead,

    markAllAsRead,

    dismissAlert,

    restoreDismissed,

    isUnread,
  };
}