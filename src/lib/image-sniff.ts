export type AllowedImageMimeType = "image/png" | "image/jpeg" | "image/webp";

const IMAGE_EXTENSIONS: Record<AllowedImageMimeType, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};

const ACCEPTED_DECLARED_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

/**
 * Inspect file magic bytes to verify actual image format without altering or compressing bytes.
 */
export function sniffImageMimeType(buffer: Buffer): AllowedImageMimeType | null {
  if (buffer.length < 12) {
    if (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    ) {
      return "image/jpeg";
    }
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // WebP: "RIFF" <4 bytes size> "WEBP"
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export type ValidateUploadImageResult =
  | { ok: true; mimeType: AllowedImageMimeType; extension: string }
  | { ok: false; error: string };

/**
 * Validate uploaded image bytes by magic signature and reject non-image declared MIME types.
 * Normalizes storage MIME & file extension to the actual sniffed image format so valid photos
 * with mismatched filename extensions (e.g. WebP saved as .jpg) upload reliably.
 */
export function validateUploadImageBytes(
  buffer: Buffer,
  declaredMime?: string | null
): ValidateUploadImageResult {
  const normalizedDeclared = declaredMime?.trim().toLowerCase() ?? "";
  if (normalizedDeclared && !ACCEPTED_DECLARED_MIMES.has(normalizedDeclared)) {
    return {
      ok: false,
      error: "Only PNG, JPEG, and WebP images are allowed",
    };
  }

  const sniffed = sniffImageMimeType(buffer);
  if (!sniffed) {
    return {
      ok: false,
      error: "Invalid image data. Only PNG, JPEG, and WebP images are allowed.",
    };
  }

  return {
    ok: true,
    mimeType: sniffed,
    extension: IMAGE_EXTENSIONS[sniffed],
  };
}
