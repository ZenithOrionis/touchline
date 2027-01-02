"use client";

export type BrowserPushPermission = "default" | "granted" | "denied" | "unsupported";

export interface BrowserPushState {
  supported: boolean;
  permission: BrowserPushPermission;
  subscribed: boolean;
  endpoint: string | null;
}

export function isBrowserPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    view[i] = rawData.charCodeAt(i);
  }
  return buffer;
}

export function broadcastPushState(state: BrowserPushState): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("touchline:push-state", { detail: state }));
}

async function getReadyRegistration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return navigator.serviceWorker.ready;
}

async function getServerVapidPublicKey(): Promise<string | null> {
  const envKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (envKey) return envKey;
  const res = await fetch("/api/push/subscribe", { cache: "no-store" });
  if (!res.ok) return null;
  const data = (await res.json()) as { publicKey?: string | null };
  return data.publicKey ?? null;
}

async function saveSubscriptionOnServer(sub: PushSubscription): Promise<boolean> {
  const json = sub.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!sub.endpoint || !p256dh || !auth) return false;

  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: sub.endpoint,
      keys: { p256dh, auth },
    }),
  });
  return res.ok;
}

export async function getBrowserPushState(): Promise<BrowserPushState> {
  if (!isBrowserPushSupported()) {
    return {
      supported: false,
      permission: "unsupported",
      subscribed: false,
      endpoint: null,
    };
  }

  const permission = Notification.permission as BrowserPushPermission;
  try {
    const existingReg = await navigator.serviceWorker.getRegistration("/");
    const sub = existingReg ? await existingReg.pushManager.getSubscription() : null;
    return {
      supported: true,
      permission,
      subscribed: permission === "granted" && Boolean(sub),
      endpoint: sub?.endpoint ?? null,
    };
  } catch {
    return {
      supported: true,
      permission,
      subscribed: false,
      endpoint: null,
    };
  }
}

/**
 * Silently register /sw.js and sync an existing granted subscription to the logged-in account
 * without triggering a permission prompt.
 */
export async function syncExistingPushSubscription(): Promise<BrowserPushState> {
  if (!isBrowserPushSupported()) {
    return {
      supported: false,
      permission: "unsupported",
      subscribed: false,
      endpoint: null,
    };
  }

  const permission = Notification.permission as BrowserPushPermission;
  if (permission !== "granted") {
    return getBrowserPushState();
  }

  try {
    const registration = await getReadyRegistration();
    let sub = await registration.pushManager.getSubscription();
    if (!sub) {
      const publicKey = await getServerVapidPublicKey();
      if (!publicKey) {
        return { supported: true, permission, subscribed: false, endpoint: null };
      }
      sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    const saved = await saveSubscriptionOnServer(sub);
    const nextState: BrowserPushState = {
      supported: true,
      permission,
      subscribed: saved,
      endpoint: sub.endpoint,
    };
    broadcastPushState(nextState);
    return nextState;
  } catch {
    return getBrowserPushState();
  }
}

async function subscribeWithFreshVapid(
  registration: ServiceWorkerRegistration,
  publicKey: string
): Promise<PushSubscription> {
  const appServerKey = urlBase64ToUint8Array(publicKey);
  const existing = await registration.pushManager.getSubscription();
  if (existing) {
    return existing;
  }
  try {
    return await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: appServerKey,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "InvalidStateError") {
      const stale = await registration.pushManager.getSubscription();
      if (stale) {
        await stale.unsubscribe().catch(() => {});
      }
      return await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey,
      });
    }
    throw err;
  }
}

function formatPushEnableError(err: unknown): string {
  if (err instanceof DOMException || err instanceof Error) {
    const msg = err.message || "";
    const name = err.name || "";
    if (
      name === "AbortError" ||
      msg.toLowerCase().includes("push service error") ||
      msg.toLowerCase().includes("registration failed")
    ) {
      return "Your browser blocked the push service. In Brave, open Settings → Privacy and security and turn on 'Use Google services for push messaging', then try again.";
    }
    if (name === "NotAllowedError") {
      return "Notifications are blocked in your browser settings.";
    }
    if (msg) {
      return `Could not enable notifications: ${msg}`;
    }
  }
  return "Could not enable browser push notifications.";
}

/**
 * Must be triggered from a user click/tap so browsers show the native permission dialog cleanly.
 */
export async function enableBrowserPushNotifications(): Promise<{
  ok: boolean;
  state: BrowserPushState;
  error?: string;
}> {
  if (!isBrowserPushSupported()) {
    return {
      ok: false,
      state: {
        supported: false,
        permission: "unsupported",
        subscribed: false,
        endpoint: null,
      },
      error: "Push notifications are not supported in this browser.",
    };
  }

  try {
    const permissionResult =
      Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();

    if (permissionResult !== "granted") {
      const deniedState: BrowserPushState = {
        supported: true,
        permission: permissionResult as BrowserPushPermission,
        subscribed: false,
        endpoint: null,
      };
      broadcastPushState(deniedState);
      return {
        ok: false,
        state: deniedState,
        error:
          permissionResult === "denied"
            ? "Notifications were blocked in browser settings."
            : "Notification permission was dismissed.",
      };
    }

    const publicKey = await getServerVapidPublicKey();
    if (!publicKey) {
      return {
        ok: false,
        state: await getBrowserPushState(),
        error: "Push notifications are not configured on the server yet.",
      };
    }

    const registration = await getReadyRegistration();
    const sub = await subscribeWithFreshVapid(registration, publicKey);

    const saved = await saveSubscriptionOnServer(sub);
    if (!saved) {
      return {
        ok: false,
        state: await getBrowserPushState(),
        error: "Could not save notification subscription on server.",
      };
    }

    const enabledState: BrowserPushState = {
      supported: true,
      permission: "granted",
      subscribed: true,
      endpoint: sub.endpoint,
    };
    broadcastPushState(enabledState);
    return {
      ok: true,
      state: enabledState,
    };
  } catch (err) {
    console.error("Enable push notifications error:", err);
    return {
      ok: false,
      state: await getBrowserPushState(),
      error: formatPushEnableError(err),
    };
  }
}

export async function disableBrowserPushNotifications(): Promise<BrowserPushState> {
  if (!isBrowserPushSupported()) {
    return {
      supported: false,
      permission: "unsupported",
      subscribed: false,
      endpoint: null,
    };
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const sub = registration ? await registration.pushManager.getSubscription() : null;
    if (sub) {
      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
  } catch {
    // Ignore cleanup errors
  }

  const nextState = await getBrowserPushState();
  broadcastPushState(nextState);
  return nextState;
}

export async function detachCurrentDevicePushOnLogout(): Promise<void> {
  if (!isBrowserPushSupported()) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const sub = registration ? await registration.pushManager.getSubscription() : null;
    if (sub?.endpoint) {
      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {});
    }
  } catch {
    // Ignore logout cleanup failure
  }
}
