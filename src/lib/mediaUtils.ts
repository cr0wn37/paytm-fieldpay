import type {
  ImageEvidence,
  ReceiptMimeType,
} from "./types";

import {
  ACCEPTED_IMAGE_TYPES,
  MEDIA_CONFIG,
} from "./constants";

// ============================================================
// Image Validation
// ============================================================

export function validateImageFile(
  file: File
): void {
  if (
    !ACCEPTED_IMAGE_TYPES.some(
      (type) => type === file.type
    )
  ) {
    throw new Error(
      "Please upload a JPG, PNG or WebP image."
    );
  }

  if (file.size <= 0) {
    throw new Error("Selected image is empty.");
  }

  if (file.size > MEDIA_CONFIG.MAX_IMAGE_BYTES) {
    throw new Error(
      "Image must be smaller than 5 MB."
    );
  }
}

// ============================================================
// File to Base64
// ============================================================

export function fileToDataUrl(
  file: Blob
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Unable to read image."));
        return;
      }

      resolve(reader.result);
    };

    reader.onerror = () => {
      reject(new Error("Unable to read image."));
    };

    reader.readAsDataURL(file);
  });
}

// ============================================================
// Load Browser Image
// ============================================================

function loadImage(
  src: string
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => resolve(image);

    image.onerror = () => {
      reject(
        new Error(
          "This image could not be opened."
        )
      );
    };

    image.src = src;
  });
}

// ============================================================
// Base64 Size Calculation
// ============================================================

export function getDataUrlSize(
  dataUrl: string
): number {
  const base64 = dataUrl.split(",")[1] ?? "";

  const padding = base64.endsWith("==")
    ? 2
    : base64.endsWith("=")
      ? 1
      : 0;

  return Math.max(
    0,
    Math.floor((base64.length * 3) / 4) - padding
  );
}

// ============================================================
// Receipt Image Processing
// ============================================================

export async function processImageFile(
  file: File
): Promise<ImageEvidence> {
  validateImageFile(file);

  const originalDataUrl = await fileToDataUrl(file);

  const image = await loadImage(originalDataUrl);

  const maxDimension =
    MEDIA_CONFIG.MAX_IMAGE_DIMENSION;

  const originalWidth = image.naturalWidth;
  const originalHeight = image.naturalHeight;

  const targetBytes = 900 * 1024;

  if (
    originalWidth <= maxDimension &&
    originalHeight <= maxDimension &&
    file.size <= targetBytes
  ) {
    return {
      dataUrl: originalDataUrl,

      mimeType: file.type as ReceiptMimeType,

      fileName: file.name,

      sizeBytes: file.size,
    };
  }

  const scale = Math.min(
    1,
    maxDimension /
      Math.max(originalWidth, originalHeight)
  );

  const canvas = document.createElement("canvas");

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error(
      "Image processing is unavailable."
    );
  }

  let width = Math.max(
    1,
    Math.round(originalWidth * scale)
  );

  let height = Math.max(
    1,
    Math.round(originalHeight * scale)
  );

  let compressed = "";

  for (let attempt = 0; attempt < 5; attempt++) {
    canvas.width = width;
    canvas.height = height;

    context.fillStyle = "#FFFFFF";

    context.fillRect(0, 0, width, height);

    context.imageSmoothingEnabled = true;

    context.imageSmoothingQuality = "high";

    context.drawImage(
      image,
      0,
      0,
      width,
      height
    );

    compressed = canvas.toDataURL(
      "image/jpeg",
      MEDIA_CONFIG.IMAGE_QUALITY
    );

    if (getDataUrlSize(compressed) <= targetBytes) {
      break;
    }

    width = Math.max(1, Math.round(width * 0.8));

    height = Math.max(1, Math.round(height * 0.8));
  }

  if (getDataUrlSize(compressed) > targetBytes) {
    throw new Error(
      "Image is too large. Please take a closer photo."
    );
  }

  return {
    dataUrl: compressed,

    mimeType: "image/jpeg",

    fileName:
      file.name.replace(/\.[^.]+$/, "") + ".jpg",

    sizeBytes: getDataUrlSize(compressed),
  };
}

// ============================================================
// Canvas Generated Image Evidence
// ============================================================

export function createImageEvidence(
  dataUrl: string,
  fileName: string
): ImageEvidence {
  const match = dataUrl.match(
    /^data:(image\/(?:jpeg|png|webp));base64,/
  );

  if (!match) {
    throw new Error("Invalid generated image.");
  }

  return {
    dataUrl,

    mimeType: match[1] as ReceiptMimeType,

    fileName,

    sizeBytes: getDataUrlSize(dataUrl),
  };
}

// ============================================================
// File Size Formatting
// ============================================================

export function formatFileSize(
  bytes: number
): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(
    bytes /
    (1024 * 1024)
  ).toFixed(2)} MB`;
}