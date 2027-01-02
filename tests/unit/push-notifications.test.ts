import { describe, expect, it } from "vitest";
import { sendNotification, setVapidDetails } from "web-push";
import { buildDmPushPayload, isValidPushEndpoint } from "@/lib/push";
import { pushSubscriptionSchema, pushUnsubscribeSchema } from "@/lib/validation";

describe("web-push ESM named exports", () => {
  it("resolves setVapidDetails and sendNotification from web-push v4", () => {
    expect(typeof setVapidDetails).toBe("function");
    expect(typeof sendNotification).toBe("function");
  });
});

describe("Web Push endpoint SSRF guards", () => {
  it("allows standard HTTPS browser push service endpoints", () => {
    expect(
      isValidPushEndpoint(
        "https://fcm.googleapis.com/fcm/send/f1234567890:APA91bExampleToken"
      )
    ).toBe(true);
    expect(
      isValidPushEndpoint(
        "https://updates.push.services.mozilla.com/wpush/v2/gAAAAABexample"
      )
    ).toBe(true);
    expect(
      isValidPushEndpoint("https://web.push.apple.com/QExampleEndpoint")
    ).toBe(true);
  });

  it("blocks insecure http://, loopback, and private network endpoints", () => {
    expect(isValidPushEndpoint("http://fcm.googleapis.com/send/abc")).toBe(false);
    expect(isValidPushEndpoint("https://localhost:3000/hook")).toBe(false);
    expect(isValidPushEndpoint("https://127.0.0.1/hook")).toBe(false);
    expect(isValidPushEndpoint("https://10.0.0.15/hook")).toBe(false);
    expect(isValidPushEndpoint("https://192.168.1.5/hook")).toBe(false);
    expect(isValidPushEndpoint("https://172.16.0.10/hook")).toBe(false);
    expect(isValidPushEndpoint("https://internal.local/hook")).toBe(false);
  });
});

describe("DM Web Push notification payload builder", () => {
  it("builds concise DM notification metadata and photo fallback", () => {
    const textPayload = buildDmPushPayload({
      senderUserId: "user_sender_1",
      senderName: "Aarav Sharma",
      conversationId: "conv_123",
      body: "Training starts at 6:30 AM tomorrow at Cooperage Ground.",
      hasImage: false,
    });
    expect(textPayload).toEqual({
      title: "Aarav Sharma",
      body: "Training starts at 6:30 AM tomorrow at Cooperage Ground.",
      url: "/messages?friend=user_sender_1",
      tag: "touchline-dm-conv_123",
    });

    const photoPayload = buildDmPushPayload({
      senderUserId: "user_sender_1",
      senderName: "Aarav Sharma",
      conversationId: "conv_123",
      body: "   ",
      hasImage: true,
    });
    expect(photoPayload.body).toBe("Sent you a photo");
  });
});

describe("Push subscription validation schemas", () => {
  it("validates push subscription and unsubscribe payloads", () => {
    expect(
      pushSubscriptionSchema.safeParse({
        endpoint: "https://fcm.googleapis.com/fcm/send/example-token",
        keys: {
          p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
          auth: "tBHItJI5svbpez7KI4CCXg",
        },
      }).success
    ).toBe(true);

    expect(
      pushSubscriptionSchema.safeParse({
        endpoint: "not-a-url",
        keys: { p256dh: "short", auth: "x" },
      }).success
    ).toBe(false);

    expect(pushUnsubscribeSchema.safeParse({}).success).toBe(true);
    expect(
      pushUnsubscribeSchema.safeParse({
        endpoint: "https://fcm.googleapis.com/fcm/send/example-token",
      }).success
    ).toBe(true);
  });
});
