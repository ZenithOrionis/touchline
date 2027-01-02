import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getClientIp } from "@/lib/http";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { isWebPushConfigured, sendTestPushNotification } from "@/lib/push";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const ip = getClientIp(request);
    const rate = await consumeRateLimit({
      key: `push:test:${user.id}:${ip}`,
      limit: 6,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    if (!isWebPushConfigured()) {
      return NextResponse.json(
        { error: "Web Push is not configured on the server" },
        { status: 503 }
      );
    }

    const result = await sendTestPushNotification(user.id);
    if (result.sent === 0) {
      return NextResponse.json(
        { error: "No active push subscriptions found for this account." },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, sent: result.sent });
  } catch (err) {
    console.error("Test push notification error:", err);
    return NextResponse.json(
      { error: "Failed to send test push notification" },
      { status: 500 }
    );
  }
}
