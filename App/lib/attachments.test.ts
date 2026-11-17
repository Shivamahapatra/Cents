import { describe, expect, it } from "vitest";
import {
  ATTACHMENT_ERRORS,
  formatAttachmentSize,
  generateAttachmentStoragePath,
  sanitizeAttachmentFileName,
  validateAttachmentMagicBytes,
} from "./attachments";

describe("validateAttachmentMagicBytes", () => {
  it("detects valid JPEG files", () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    const res = validateAttachmentMagicBytes(bytes);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.mimeType).toBe("image/jpeg");
      expect(res.extension).toBe("jpg");
    }
  });

  it("detects valid PNG files", () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const res = validateAttachmentMagicBytes(bytes);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.mimeType).toBe("image/png");
      expect(res.extension).toBe("png");
    }
  });

  it("detects valid WebP files", () => {
    // RIFF .... WEBP
    const bytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, // RIFF
      0x20, 0x00, 0x00, 0x00, // size
      0x57, 0x45, 0x42, 0x50, // WEBP
      0x56, 0x50, 0x38, 0x20, // VP8
    ]);
    const res = validateAttachmentMagicBytes(bytes);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.mimeType).toBe("image/webp");
      expect(res.extension).toBe("webp");
    }
  });

  it("detects valid PDF files", () => {
    // %PDF-1.4
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
    const res = validateAttachmentMagicBytes(bytes);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.mimeType).toBe("application/pdf");
      expect(res.extension).toBe("pdf");
    }
  });

  it("rejects non-matching formats with friendly error", () => {
    // plain text
    const textBytes = new TextEncoder().encode("Hello world, this is a plain text invoice.");
    const res = validateAttachmentMagicBytes(textBytes);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBe(ATTACHMENT_ERRORS.INVALID_TYPE);
    }
  });

  it("rejects HTML masquerading as an image", () => {
    const htmlBytes = new TextEncoder().encode("<html><body><script>alert(1)</script></body></html>");
    const res = validateAttachmentMagicBytes(htmlBytes);
    expect(res.ok).toBe(false);
  });

  it("rejects buffers shorter than 4 bytes", () => {
    const short = new Uint8Array([0xff, 0xd8]);
    const res = validateAttachmentMagicBytes(short);
    expect(res.ok).toBe(false);
  });
});

describe("sanitizeAttachmentFileName", () => {
  it("strips Unix path traversal", () => {
    const clean = sanitizeAttachmentFileName("../../../etc/passwd.pdf");
    expect(clean).toBe("passwd.pdf");
  });

  it("strips Windows path traversal", () => {
    const clean = sanitizeAttachmentFileName("..\\..\\Windows\\System32\\calc.exe.png");
    expect(clean).toBe("calc_exe.png");
  });

  it("replaces spaces and special characters with underscores", () => {
    const clean = sanitizeAttachmentFileName("My Medical Bill (July 2026) #123.jpg");
    expect(clean).toBe("My_Medical_Bill_July_2026_123.jpg");
  });

  it("falls back to default name if stripped completely", () => {
    const clean = sanitizeAttachmentFileName("???***.pdf");
    expect(clean).toBe("receipt.pdf");
  });

  it("truncates excessively long file names", () => {
    const longName = "a".repeat(100) + ".pdf";
    const clean = sanitizeAttachmentFileName(longName);
    expect(clean.length).toBeLessThanOrEqual(65);
    expect(clean.endsWith(".pdf")).toBe(true);
  });
});

describe("generateAttachmentStoragePath", () => {
  it("formats path as <customerId>/<targetType>_<targetId>_<timestamp>_<cleanFileName>", () => {
    const custId = "c7a4b8f0-1234-5678-90ab-cdef12345678";
    const txId = "tx-1234-abcd";
    const path = generateAttachmentStoragePath(custId, "transaction", txId, "receipt.pdf", 1700000000000);
    expect(path).toBe("c7a4b8f0-1234-5678-90ab-cdef12345678/transaction_tx-1234-abcd_1700000000000_receipt.pdf");
  });
});

describe("formatAttachmentSize", () => {
  it("formats bytes, kilobytes, and megabytes correctly", () => {
    expect(formatAttachmentSize(0)).toBe("0 B");
    expect(formatAttachmentSize(500)).toBe("500 B");
    expect(formatAttachmentSize(1024)).toBe("1 KB");
    expect(formatAttachmentSize(250 * 1024)).toBe("250 KB");
    expect(formatAttachmentSize(1024 * 1024)).toBe("1.0 MB");
    expect(formatAttachmentSize(5.5 * 1024 * 1024)).toBe("5.5 MB");
  });
});
