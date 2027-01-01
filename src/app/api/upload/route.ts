import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/http";
import { sniffImageMimeType } from "@/lib/image-sniff";
import { requireAuthenticated } from "@/lib/permissions";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json(
        { error: auth.allowed ? "Authentication required" : auth.reason },
        { status: auth.allowed ? 401 : auth.status }
      );
    }

    const ip = getClientIp(request);
    const rate = await consumeRateLimit({
      key: `upload:${user.id}:${ip}`,
      limit: 30,
      windowMs: 10 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(
        rate.retryAfterSeconds,
        "Upload limit reached temporarily. Please wait a moment."
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: "Image file is empty" }, { status: 400 });
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image must be 2 MB or smaller" },
        { status: 400 }
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const sniffedMime = sniffImageMimeType(bytes);
    if (!sniffedMime) {
      return NextResponse.json(
        { error: "Invalid image data. Only PNG, JPEG, and WebP images are allowed." },
        { status: 400 }
      );
    }

    if (file.type && file.type !== sniffedMime) {
      return NextResponse.json(
        { error: "File extension/type does not match actual image format." },
        { status: 400 }
      );
    }

    const ext = ALLOWED_TYPES[sniffedMime];
    const filename = `${crypto.randomUUID()}${ext}`;

    await prisma.uploadedFile.create({
      data: {
        filename,
        mimeType: sniffedMime,
        data: bytes,
        uploadedById: user.id,
      },
    });

    return NextResponse.json({ url: `/api/uploads/${filename}` }, { status: 201 });
  } catch (err) {
    console.error("Upload error:", err);
    return NextResponse.json({ error: "Failed to upload image" }, { status: 500 });
  }
}
