import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { parseJsonBody } from "@/lib/http";
import { pushSubscriptionSchema, pushUnsubscribeSchema } from "@/lib/validation";
import {
  getVapidConfig,
  isValidPushEndpoint,
  isWebPushConfigured,
} from "@/lib/push";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const endpoint = request.nextUrl.searchParams.get("endpoint")?.trim();
  const config = getVapidConfig();

  const [count, endpointRow] = await Promise.all([
    prisma.pushSubscription.count({ where: { userId: user.id } }),
    endpoint
      ? prisma.pushSubscription.findFirst({
          where: { userId: user.id, endpoint },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  return NextResponse.json({
    configured: isWebPushConfigured(),
    publicKey: config?.publicKey ?? null,
    count,
    subscribed: endpoint ? Boolean(endpointRow) : count > 0,
  });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    if (!isWebPushConfigured()) {
      return NextResponse.json(
        { error: "Push notifications are not configured on the server" },
        { status: 503 }
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = pushSubscriptionSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid push subscription" },
        { status: 400 }
      );
    }

    const { endpoint, keys } = parsed.data;
    if (!isValidPushEndpoint(endpoint)) {
      return NextResponse.json(
        { error: "Unsupported push subscription endpoint" },
        { status: 400 }
      );
    }

    const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;

    await prisma.pushSubscription.upsert({
      where: { endpoint },
      create: {
        userId: user.id,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent,
      },
      update: {
        userId: user.id,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Save push subscription error:", err);
    return NextResponse.json(
      { error: "Failed to save push subscription" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const text = await request.text();
    let body: unknown = {};
    if (text.trim()) {
      try {
        body = JSON.parse(text);
      } catch {
        return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
      }
    }

    const parsed = pushUnsubscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    if (parsed.data.endpoint) {
      await prisma.pushSubscription.deleteMany({
        where: { userId: user.id, endpoint: parsed.data.endpoint },
      });
    } else {
      await prisma.pushSubscription.deleteMany({
        where: { userId: user.id },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete push subscription error:", err);
    return NextResponse.json(
      { error: "Failed to remove push subscription" },
      { status: 500 }
    );
  }
}
