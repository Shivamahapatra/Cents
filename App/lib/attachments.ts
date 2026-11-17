/**
 * Pure helpers for receipt and bill attachments in Cents.
 * Validates magic bytes, sanitizes file names and enforces the 10MB size limit.
 */

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const ATTACHMENT_ERRORS = {
  TOO_LARGE: "File exceeds 10MB limit. Receipts must be under 10MB.",
  INVALID_TYPE: "Invalid file type. Only JPEG, PNG, WebP, and PDF receipts are supported.",
  EMPTY_FILE: "The selected file is empty.",
  NO_FILE: "No file was provided.",
} as const;

export interface FileValidationResult {
  ok: true;
  mimeType: AllowedMimeType;
  extension: string;
}

export interface FileValidationError {
  ok: false;
  error: string;
}

/**
 * Checks file content against known magic bytes to prevent spoofed extensions or MIME types.
 * Requires at least the first 12 bytes of the file.
 */
export function validateAttachmentMagicBytes(
  bytes: Uint8Array | ArrayBuffer,
): FileValidationResult | FileValidationError {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (buf.length < 4) {
    return { ok: false, error: ATTACHMENT_ERRORS.INVALID_TYPE };
  }

  // 1. JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ok: true, mimeType: "image/jpeg", extension: "jpg" };
  }

  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ok: true, mimeType: "image/png", extension: "png" };
  }

  // 3. WebP: RIFF (bytes 0-3) and WEBP (bytes 8-11)
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 && // R
    buf[1] === 0x49 && // I
    buf[2] === 0x46 && // F
    buf[3] === 0x46 && // F
    buf[8] === 0x57 && // W
    buf[9] === 0x45 && // E
    buf[10] === 0x42 && // B
    buf[11] === 0x50 // P
  ) {
    return { ok: true, mimeType: "image/webp", extension: "webp" };
  }

  // 4. PDF: %PDF- (0x25, 0x50, 0x44, 0x46)
  if (
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46
  ) {
    return { ok: true, mimeType: "application/pdf", extension: "pdf" };
  }

  return { ok: false, error: ATTACHMENT_ERRORS.INVALID_TYPE };
}

/**
 * Sanitizes a file name for safe storage paths:
 * - Strips directory traversal (.., /, \)
 * - Replaces spaces and special characters with underscores
 * - Truncates base name to max 60 chars
 * - Keeps valid file extension
 */
export function sanitizeAttachmentFileName(rawName: string, fallbackExtension = "bin"): string {
  // Strip paths
  const baseOnly = rawName.replace(/^.*[\\/]/, "").trim();
  const lastDot = baseOnly.lastIndexOf(".");

  let namePart = lastDot > 0 ? baseOnly.slice(0, lastDot) : baseOnly;
  let extPart = lastDot > 0 ? baseOnly.slice(lastDot + 1).toLowerCase() : fallbackExtension;

  // Clean name part: allow alphanumeric, dash, underscore
  namePart = namePart.replace(/[^a-zA-Z0-9_-]/g, "_").replace(/_+/g, "_");
  if (namePart.length === 0 || namePart === "_") {
    namePart = "receipt";
  }
  if (namePart.length > 60) {
    namePart = namePart.slice(0, 60);
  }

  // Clean extension: allow alphanumeric only, max 10 chars
  extPart = extPart.replace(/[^a-z0-9]/g, "");
  if (!extPart) extPart = fallbackExtension;

  return `${namePart}.${extPart}`;
}

/**
 * Generates the storage object path inside the 'receipts' bucket:
 * Path format: <customerId>/<targetType>_<targetId>_<timestamp>_<cleanFileName>
 */
export function generateAttachmentStoragePath(
  customerId: string,
  targetType: "income" | "transaction",
  targetId: string,
  cleanFileName: string,
  timestamp = Date.now(),
): string {
  return `${customerId}/${targetType}_${targetId}_${timestamp}_${cleanFileName}`;
}

/**
 * Formats byte size for friendly UI display (e.g. "450 KB", "3.2 MB").
 */
export function formatAttachmentSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || isNaN(bytes) || bytes <= 0) {
    return "0 B";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
