import type {
  ImageEvidence,
  Transaction,
  TransactionId,
} from "./types";

import {
  ACCEPTED_IMAGE_TYPES,
  MEDIA_CONFIG,
} from "./constants";

// ============================================================
// Duplicate Detection Result
// ============================================================

export interface DuplicateReceiptResult {
  isDuplicate: boolean;
  receiptHash: string;
  matchedTransactionId: TransactionId | null;
  matchedDriverId: string | null;
  matchedMerchantName: string | null;
  matchedTransactionTime: string | null;
}

// ============================================================
// Extract Base64 Image Data
// ============================================================

export function extractBase64(
  dataUrl: string
): string {
  const match = dataUrl.match(
    /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i
  );

  if (!match || !match[1]) {
    throw new Error("Invalid receipt image data.");
  }

  return match[1];
}

// ============================================================
// Convert Base64 to Image Bytes
// ============================================================

export function base64ToBytes(
  base64: string
): Uint8Array<ArrayBuffer> {
  const maximumEncodedLength =
    Math.ceil(MEDIA_CONFIG.MAX_IMAGE_BYTES / 3) * 4;

  if (base64.length > maximumEncodedLength) {
    throw new Error(
      "Receipt image exceeds the maximum file size."
    );
  }

  let binary: string;

  try {
    binary = atob(base64);
  } catch {
    throw new Error("Invalid Base64 image encoding.");
  }

  if (binary.length === 0) {
    throw new Error("Receipt image is empty.");
  }

  if (binary.length > MEDIA_CONFIG.MAX_IMAGE_BYTES) {
    throw new Error(
      "Receipt image exceeds the maximum file size."
    );
  }

  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

// ============================================================
// Compute SHA-256 Hash
// ============================================================

export async function computeSHA256(
  bytes: Uint8Array<ArrayBuffer>
): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      "Secure receipt hashing is unavailable."
    );
  }

  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    bytes
  );

  return Array.from(new Uint8Array(digest))
    .map((byte) =>
      byte.toString(16).padStart(2, "0")
    )
    .join("");
}

// ============================================================
// Generate Receipt Hash From Data URL
// ============================================================

export async function hashReceiptDataUrl(
  dataUrl: string
): Promise<string> {
  const base64 = extractBase64(dataUrl);

  const bytes = base64ToBytes(base64);

  return computeSHA256(bytes);
}

// ============================================================
// Generate Receipt Hash From Image Evidence
// ============================================================

export async function hashReceiptImage(
  receipt: ImageEvidence
): Promise<string> {
  if (
    !ACCEPTED_IMAGE_TYPES.includes(receipt.mimeType)
  ) {
    throw new Error(
      "Only JPG, PNG and WebP receipts are supported."
    );
  }

  if (
    !receipt.dataUrl.startsWith(
      `data:${receipt.mimeType};base64,`
    )
  ) {
    throw new Error(
      "Receipt MIME type does not match its data URL."
    );
  }

  if (
    receipt.sizeBytes <= 0 ||
    receipt.sizeBytes > MEDIA_CONFIG.MAX_IMAGE_BYTES
  ) {
    throw new Error(
      "Invalid receipt image size."
    );
  }

  return hashReceiptDataUrl(receipt.dataUrl);
}

// ============================================================
// Generate Receipt Hash From Uploaded File
// ============================================================

export async function hashReceiptFile(
  file: File
): Promise<string> {
  if (
    !ACCEPTED_IMAGE_TYPES.some(
      (type) => type === file.type
    )
  ) {
    throw new Error("Unsupported receipt format.");
  }

  if (
    file.size <= 0 ||
    file.size > MEDIA_CONFIG.MAX_IMAGE_BYTES
  ) {
    throw new Error("Invalid receipt file size.");
  }

  const buffer = await file.arrayBuffer();

  const bytes = new Uint8Array(buffer);

  return computeSHA256(bytes);
}

// ============================================================
// Validate SHA-256 Format
// ============================================================

export function isValidReceiptHash(
  hash: string | null | undefined
): hash is string {
  return (
    typeof hash === "string" &&
    /^[a-f0-9]{64}$/i.test(hash)
  );
}

// ============================================================
// Collect Previously Submitted Receipt Hashes
// ============================================================

export function getPreviousReceiptHashes(
  transactions: Transaction[],
  excludeTransactionId?: TransactionId
): string[] {
  const hashes = new Set<string>();

  for (const transaction of transactions) {
    if (transaction.id === excludeTransactionId) {
      continue;
    }

    const hash =
      transaction.evidence?.receiptHash ??
      transaction.verification?.receiptHash;

    if (isValidReceiptHash(hash)) {
      hashes.add(hash.toLowerCase());
    }
  }

  return Array.from(hashes);
}

// ============================================================
// Compare Against Existing Hashes
// ============================================================

export function isDuplicateReceiptHash(
  receiptHash: string,
  previousReceiptHashes: string[]
): boolean {
  if (!isValidReceiptHash(receiptHash)) {
    throw new Error("Invalid SHA-256 receipt hash.");
  }

  const normalizedHash = receiptHash.toLowerCase();

  return previousReceiptHashes.some(
    (hash) =>
      isValidReceiptHash(hash) &&
      hash.toLowerCase() === normalizedHash
  );
}

// ============================================================
// Find Matching Historical Transaction
// ============================================================

export function findDuplicateReceipt(
  receiptHash: string,
  transactions: Transaction[],
  excludeTransactionId?: TransactionId
): DuplicateReceiptResult {
  if (!isValidReceiptHash(receiptHash)) {
    throw new Error("Invalid SHA-256 receipt hash.");
  }

  const normalizedHash = receiptHash.toLowerCase();

  const matchingTransaction = transactions.find(
    (transaction) => {
      if (transaction.id === excludeTransactionId) {
        return false;
      }

      const existingHash =
        transaction.evidence?.receiptHash ??
        transaction.verification?.receiptHash;

      return (
        isValidReceiptHash(existingHash) &&
        existingHash.toLowerCase() === normalizedHash
      );
    }
  );

  return {
    isDuplicate: Boolean(matchingTransaction),

    receiptHash: normalizedHash,

    matchedTransactionId:
      matchingTransaction?.id ?? null,

    matchedDriverId:
      matchingTransaction?.driverId ?? null,

    matchedMerchantName:
      matchingTransaction?.merchantName ?? null,

    matchedTransactionTime:
      matchingTransaction?.transactionTime ?? null,
  };
}

// ============================================================
// Complete Receipt Duplicate Detection
// ============================================================

export async function detectDuplicateReceipt(
  receipt: ImageEvidence,
  transactions: Transaction[],
  excludeTransactionId?: TransactionId
): Promise<DuplicateReceiptResult> {
  const receiptHash = await hashReceiptImage(receipt);

  return findDuplicateReceipt(
    receiptHash,
    transactions,
    excludeTransactionId
  );
}