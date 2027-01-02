import { sendNotification, setVapidDetails } from "web-push";
import { prisma } from "./db";

let vapidConfiguredForKey: string | null = null;

export function getVapidConfig(): {
  publicKey: string;
  privateKey: string;
  subject: string;
} | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) {
    return null;
  }

  const subject =
    process.env.VAPID_SUBJECT?.trim() || "https://touchline-wine.vercel.app";
  return { publicKey, privateKey, subject };
}

export function isWebPushConfigured(): boolean {
  return getVapidConfig() !== null;
}

function ensureVapidConfigured(): boolean {
  const config = getVapidConfig();
  if (!config) return false;

  const signature = `${config.subject}|${config.publicKey}|${config.privateKey}`;
  if (vapidConfiguredForKey !== signature) {
    setVapidDetails(config.subject, config.publicKey, config.privateKey);
    vapidConfiguredForKey = signature;
  }
  return true;
}

/**
 * Validate Web Push subscription endpoint URLs against SSRF vectors
 * (require https:// and block loopback or private/local network hosts).
 */
export function isValidPushEndpoint(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === "::1" ||
      host === "[::1]"
    ) {
      return false;
    }
    return raw.length <= 1500;
  } catch {
    return false;
  }
}

export interface DmPushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export function buildDmPushPayload({
  senderUserId,
  senderName,
  conversationId,
  body,
  hasImage,
}: {
  senderUserId: string;
  senderName: string;
  conversationId: string;
  body: string;
  hasImage: boolean;
}): DmPushPayload {
  const trimmedBody = body.trim();
  const preview = trimmedBody
    ? trimmedBody.slice(0, 140)
    : hasImage
      ? "Sent you a photo"
      : "Sent you a message";

  return {
    title: senderName,
    body: preview,
    url: `/messages?friend=${senderUserId}`,
    tag: `touchline-dm-${conversationId}`,
  };
}

async function deliverPushToUserSubscriptions(
  userId: string,
  payload: DmPushPayload
): Promise<{ sent: number; removed: number }> {
  const config = getVapidConfig();
  if (!config || !ensureVapidConfigured()) {
    return { sent: 0, removed: 0 };
  }

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });

  if (subscriptions.length === 0) {
    return { sent: 0, removed: 0 };
  }

  const serialized = JSON.stringify(payload);
  const expiredIds: string[] = [];
  let sent = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          serialized,
          {
            TTL: 86_400,
            urgency: "high",
            vapidDetails: config,
          }
        );
        sent += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        } else {
          console.warn("Web Push delivery failed:", statusCode || err);
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await prisma.pushSubscription
      .deleteMany({ where: { id: { in: expiredIds } } })
      .catch(() => {});
  }

  return { sent, removed: expiredIds.length };
}

export async function sendDmPushNotification(params: {
  recipientUserId: string;
  senderUserId: string;
  senderName: string;
  conversationId: string;
  body: string;
  hasImage: boolean;
}): Promise<void> {
  const payload = buildDmPushPayload(params);
  await deliverPushToUserSubscriptions(params.recipientUserId, payload);
}

export async function sendTestPushNotification(userId: string): Promise<{
  sent: number;
  removed: number;
}> {
  return deliverPushToUserSubscriptions(userId, {
    title: "Touchline Alerts Active",
    body: "You will receive direct message notifications even when Touchline is closed.",
    url: "/messages",
    tag: "touchline-test-alert",
  });
}
