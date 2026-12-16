import type {
  FieldPayState,
  OfflineProofItem,
  ImageEvidence,
} from "./types";

import {
  STORAGE_KEYS,
  SCHEMA_VERSION,
} from "./constants";

import { createInitialState } from "./seedData";

// ============================================================
// Storage Configuration
// ============================================================

const DATABASE_VERSION = 1;

type MediaStoreName =
  | typeof STORAGE_KEYS.RECEIPTS
  | typeof STORAGE_KEYS.ODOMETER_IMAGES
  | typeof STORAGE_KEYS.OFFLINE_QUEUE;

// ============================================================
// Browser Detection
// ============================================================

export function isBrowser(): boolean {
  return typeof window !== "undefined";
}

// ============================================================
// Application State Validation
// ============================================================

export function isValidStoredState(
  value: unknown
): value is FieldPayState {
  if (
    !value ||
    typeof value !== "object"
  ) {
    return false;
  }

  const state = value as Partial<FieldPayState>;

  return (
    state.schemaVersion === SCHEMA_VERSION &&
    Boolean(state.merchant?.bankAccount) &&
    Array.isArray(state.drivers) &&
    state.drivers.length > 0 &&
    state.drivers.every(
      (driver) =>
        driver &&
        typeof driver.id === "string" &&
        driver.wallet &&
        Number.isSafeInteger(driver.wallet.balance) &&
        driver.wallet.balance >= 0 &&
        driver.policy
    ) &&
    Array.isArray(state.vehicles) &&
    Array.isArray(state.transactions) &&
    Array.isArray(state.trips) &&
    Array.isArray(state.fleetHistory) &&
    Array.isArray(state.fundingBatches) &&
    Array.isArray(state.emergencyRequests) &&
    Array.isArray(state.scheduledDeductions) &&
    Array.isArray(state.policyHistory) &&
    (
      state.operatingMode === "WALLET" ||
      state.operatingMode === "SHADOW"
    ) &&
    typeof state.initializedAt === "string" &&
    typeof state.lastUpdatedAt === "string"
  );
}

// ============================================================
// Load Application State
// ============================================================

export function loadAppState(): FieldPayState {
  if (!isBrowser()) {
    return createInitialState();
  }

  try {
    const stored = window.localStorage.getItem(
      STORAGE_KEYS.APP_STATE
    );

    if (!stored) {
      return createInitialState();
    }

    const parsed: unknown = JSON.parse(stored);

    if (!isValidStoredState(parsed)) {
      console.warn(
        "FieldPay: Stored state is incompatible. Loading fresh demo data."
      );

      return createInitialState();
    }

    return parsed;
  } catch {
    console.warn(
      "FieldPay: Unable to restore browser storage."
    );

    return createInitialState();
  }
}

// ============================================================
// Save Application State
// ============================================================

export function saveAppState(
  state: FieldPayState
): boolean {
  if (!isBrowser()) {
    return false;
  }

  try {
    window.localStorage.setItem(
      STORAGE_KEYS.APP_STATE,
      JSON.stringify(state)
    );

    return true;
  } catch {
    console.warn(
      "FieldPay: Unable to save application state."
    );

    return false;
  }
}

// ============================================================
// Clear Application State
// ============================================================

export function clearAppState(): void {
  if (!isBrowser()) {
    return;
  }

  window.localStorage.removeItem(
    STORAGE_KEYS.APP_STATE
  );

  window.localStorage.removeItem(
    STORAGE_KEYS.UI_PREFERENCES
  );
}

// ============================================================
// IndexedDB Connection
// ============================================================

function openMediaDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (
      !isBrowser() ||
      !window.indexedDB
    ) {
      reject(
        new Error(
          "Browser media storage is unavailable."
        )
      );

      return;
    }

    const request = window.indexedDB.open(
      STORAGE_KEYS.MEDIA_DATABASE,
      DATABASE_VERSION
    );

    request.onupgradeneeded = () => {
      const database = request.result;

      if (
        !database.objectStoreNames.contains(
          STORAGE_KEYS.RECEIPTS
        )
      ) {
        database.createObjectStore(
          STORAGE_KEYS.RECEIPTS
        );
      }

      if (
        !database.objectStoreNames.contains(
          STORAGE_KEYS.ODOMETER_IMAGES
        )
      ) {
        database.createObjectStore(
          STORAGE_KEYS.ODOMETER_IMAGES
        );
      }

      if (
        !database.objectStoreNames.contains(
          STORAGE_KEYS.OFFLINE_QUEUE
        )
      ) {
        database.createObjectStore(
          STORAGE_KEYS.OFFLINE_QUEUE
        );
      }
    };

    request.onsuccess = () => {
      const database = request.result;

      database.onversionchange = () => {
        database.close();
      };

      resolve(database);
    };

    request.onerror = () => {
      reject(
        request.error ??
          new Error(
            "Unable to open FieldPay media storage."
          )
      );
    };

    request.onblocked = () => {
      reject(
        new Error(
          "Media storage is blocked by another browser tab."
        )
      );
    };
  });
}

// ============================================================
// Generic IndexedDB Operations
// ============================================================

async function writeRecord<T>(
  storeName: MediaStoreName,
  key: string,
  value: T
): Promise<void> {
  const database = await openMediaDatabase();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(
        storeName,
        "readwrite"
      );

      const store =
        transaction.objectStore(storeName);

      store.put(value, key);

      transaction.oncomplete = () => resolve();

      transaction.onerror = () =>
        reject(
          transaction.error ??
            new Error("Unable to save media.")
        );

      transaction.onabort = () =>
        reject(
          transaction.error ??
            new Error("Media storage was interrupted.")
        );
    });
  } finally {
    database.close();
  }
}

async function readRecord<T>(
  storeName: MediaStoreName,
  key: string
): Promise<T | null> {
  const database = await openMediaDatabase();

  try {
    return await new Promise<T | null>(
      (resolve, reject) => {
        const transaction = database.transaction(
          storeName,
          "readonly"
        );

        const request = transaction
          .objectStore(storeName)
          .get(key);

        request.onsuccess = () => {
          resolve(
            (request.result as T | undefined) ?? null
          );
        };

        request.onerror = () => {
          reject(
            request.error ??
              new Error("Unable to read media.")
          );
        };
      }
    );
  } finally {
    database.close();
  }
}

async function deleteRecord(
  storeName: MediaStoreName,
  key: string
): Promise<void> {
  const database = await openMediaDatabase();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(
        storeName,
        "readwrite"
      );

      transaction
        .objectStore(storeName)
        .delete(key);

      transaction.oncomplete = () => resolve();

      transaction.onerror = () =>
        reject(
          transaction.error ??
            new Error("Unable to delete media.")
        );

      transaction.onabort = () =>
        reject(
          transaction.error ??
            new Error("Media deletion was interrupted.")
        );
    });
  } finally {
    database.close();
  }
}

// ============================================================
// Receipt Storage
// ============================================================

export async function saveReceipt(
  transactionId: string,
  receipt: ImageEvidence
): Promise<string> {
  const key = `receipt-${transactionId}`;

  await writeRecord(
    STORAGE_KEYS.RECEIPTS,
    key,
    receipt
  );

  return key;
}

export async function getReceipt(
  storageKey: string
): Promise<ImageEvidence | null> {
  return readRecord<ImageEvidence>(
    STORAGE_KEYS.RECEIPTS,
    storageKey
  );
}

export async function deleteReceipt(
  storageKey: string
): Promise<void> {
  await deleteRecord(
    STORAGE_KEYS.RECEIPTS,
    storageKey
  );
}

// ============================================================
// Odometer Image Storage
// ============================================================

export async function saveOdometerImage(
  transactionId: string,
  image: ImageEvidence
): Promise<string> {
  const key = `odometer-${transactionId}`;

  await writeRecord(
    STORAGE_KEYS.ODOMETER_IMAGES,
    key,
    image
  );

  return key;
}

export async function getOdometerImage(
  storageKey: string
): Promise<ImageEvidence | null> {
  return readRecord<ImageEvidence>(
    STORAGE_KEYS.ODOMETER_IMAGES,
    storageKey
  );
}

export async function deleteOdometerImage(
  storageKey: string
): Promise<void> {
  await deleteRecord(
    STORAGE_KEYS.ODOMETER_IMAGES,
    storageKey
  );
}

// ============================================================
// Offline Proof Queue
// ============================================================

export async function saveOfflineProof(
  item: OfflineProofItem
): Promise<void> {
  if (!item.proof.consentGiven) {
    throw new Error(
      "Driver consent is required before queuing proof."
    );
  }

  if (
    item.transactionId !== item.proof.transactionId
  ) {
    throw new Error(
      "Proof transaction ID mismatch."
    );
  }

  await writeRecord(
    STORAGE_KEYS.OFFLINE_QUEUE,
    item.transactionId,
    item
  );
}

export async function getOfflineProof(
  transactionId: string
): Promise<OfflineProofItem | null> {
  return readRecord<OfflineProofItem>(
    STORAGE_KEYS.OFFLINE_QUEUE,
    transactionId
  );
}

export async function getOfflineQueue(): Promise<
  OfflineProofItem[]
> {
  const database = await openMediaDatabase();

  try {
    return await new Promise<OfflineProofItem[]>(
      (resolve, reject) => {
        const transaction = database.transaction(
          STORAGE_KEYS.OFFLINE_QUEUE,
          "readonly"
        );

        const request = transaction
          .objectStore(STORAGE_KEYS.OFFLINE_QUEUE)
          .getAll();

        request.onsuccess = () => {
          const items =
            request.result as OfflineProofItem[];

          resolve(
            items.sort(
              (first, second) =>
                new Date(first.queuedAt).getTime() -
                new Date(second.queuedAt).getTime()
            )
          );
        };

        request.onerror = () => {
          reject(
            request.error ??
              new Error(
                "Unable to load offline submissions."
              )
          );
        };
      }
    );
  } finally {
    database.close();
  }
}

export async function removeOfflineProof(
  transactionId: string
): Promise<void> {
  await deleteRecord(
    STORAGE_KEYS.OFFLINE_QUEUE,
    transactionId
  );
}

// ============================================================
// Remove Queued Raw Audio After Transcription
// ============================================================

export async function purgeQueuedAudio(
  transactionId: string
): Promise<void> {
  const item = await getOfflineProof(
    transactionId
  );

  if (!item || !item.proof.voiceAudio) {
    return;
  }

  await saveOfflineProof({
    ...item,

    proof: {
      ...item.proof,
      voiceAudio: null,
    },
  });
}

// ============================================================
// Clear All IndexedDB Media
// ============================================================

export async function clearMediaStorage(): Promise<void> {
  if (!isBrowser()) {
    return;
  }

  const database = await openMediaDatabase();

  const stores: MediaStoreName[] = [
    STORAGE_KEYS.RECEIPTS,
    STORAGE_KEYS.ODOMETER_IMAGES,
    STORAGE_KEYS.OFFLINE_QUEUE,
  ];

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(
        stores,
        "readwrite"
      );

      for (const storeName of stores) {
        transaction.objectStore(storeName).clear();
      }

      transaction.oncomplete = () => resolve();

      transaction.onerror = () =>
        reject(
          transaction.error ??
            new Error("Unable to clear media storage.")
        );

      transaction.onabort = () =>
        reject(
          transaction.error ??
            new Error("Media reset was interrupted.")
        );
    });
  } finally {
    database.close();
  }
}

// ============================================================
// Complete Demo Reset
// ============================================================

export async function resetDemoStorage(): Promise<FieldPayState> {
  await clearMediaStorage();

  clearAppState();

  const freshState = createInitialState();

  saveAppState(freshState);

  return freshState;
}