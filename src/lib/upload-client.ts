const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

/** Upload a PNG, JPEG, or WebP image (max 2 MB) to Touchline media storage. */
export async function uploadImageFile(
  file: File
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return { ok: false, error: "Only PNG, JPEG, and WebP images are allowed" };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "Image must be 2 MB or smaller" };
  }

  try {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: fd });

    let data: { url?: string; error?: string } = {};
    try {
      data = (await res.json()) as { url?: string; error?: string };
    } catch {
      return {
        ok: false,
        error:
          res.status === 413
            ? "Image must be 2 MB or smaller"
            : "Failed to upload image",
      };
    }

    if (!res.ok || !data.url) {
      return { ok: false, error: data.error ?? "Upload failed" };
    }

    return { ok: true, url: data.url };
  } catch {
    return { ok: false, error: "Network error uploading image" };
  }
}

/** Fetches an existing uploaded image URL as a File so users can crop already-attached photos. */
export async function fetchImageUrlAsFile(
  url: string,
  filenameBase = "photo"
): Promise<File | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const mime = ALLOWED_MIME_TYPES.has(blob.type) ? blob.type : "image/jpeg";
    const ext = mime === "image/png" ? ".png" : mime === "image/webp" ? ".webp" : ".jpg";
    return new File([blob], `${filenameBase}${ext}`, { type: mime });
  } catch {
    return null;
  }
}
