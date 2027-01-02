"use client";

import * as React from "react";
import { Bell, BellOff, BellRing, CheckCircle2, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  disableBrowserPushNotifications,
  enableBrowserPushNotifications,
  syncExistingPushSubscription,
  type BrowserPushState,
} from "@/lib/push-client";
import { cn } from "@/lib/utils";

const DISMISS_STORAGE_KEY = "touchline:push-prompt-dismissed";

export function PushNotificationBanner({
  variant = "banner",
  className,
}: {
  variant?: "banner" | "card" | "compact";
  className?: string;
}) {
  const [state, setState] = React.useState<BrowserPushState>({
    supported: false,
    permission: "unsupported",
    subscribed: false,
    endpoint: null,
  });
  const [ready, setReady] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    try {
      setDismissed(window.localStorage.getItem(DISMISS_STORAGE_KEY) === "1");
    } catch {
      // Ignore storage restriction
    }

    void (async () => {
      const synced = await syncExistingPushSubscription();
      if (!active) return;
      setState(synced);
      setReady(true);
    })();

    return () => {
      active = false;
    };
  }, []);

  async function handleEnable() {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await enableBrowserPushNotifications();
      setState(res.state);
      if (!res.ok) {
        setError(res.error ?? "Could not enable browser notifications");
        return;
      }
      setDismissed(false);
      try {
        window.localStorage.removeItem(DISMISS_STORAGE_KEY);
      } catch {
        // Ignore
      }
      setFeedback("DM push notifications enabled for this browser.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const next = await disableBrowserPushNotifications();
      setState(next);
      setFeedback("Push notifications turned off on this device.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTestPush() {
    setTesting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not send test notification");
        return;
      }
      setFeedback("Test alert dispatched! Check your browser/device notifications.");
    } catch {
      setError("Network error sending test notification");
    } finally {
      setTesting(false);
    }
  }

  function handleDismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      // Ignore
    }
  }

  if (!ready || !state.supported) {
    return null;
  }

  if (variant === "compact") {
    if (state.subscribed) {
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900",
            className
          )}
        >
          <BellRing className="h-3 w-3 text-emerald-700" />
          Alerts On
        </span>
      );
    }

    if (state.permission === "denied") {
      return (
        <span
          title="Unblock notifications in browser site settings to get offline DM alerts"
          className={cn(
            "inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900",
            className
          )}
        >
          <BellOff className="h-3 w-3" />
          Alerts Blocked
        </span>
      );
    }

    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => void handleEnable()}
        className={cn("h-7 gap-1.5 px-2.5 text-[11px]", className)}
      >
        <Bell className="h-3 w-3 text-pitch-700" />
        {busy ? "Enabling..." : "Enable Alerts"}
      </Button>
    );
  }

  if (variant === "banner") {
    if (dismissed || state.subscribed || state.permission === "denied") {
      return null;
    }

    return (
      <div
        className={cn(
          "border-t border-pitch-700 bg-pitch-800/95 px-3 py-2 text-xs text-chalk sm:px-6",
          className
        )}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BellRing className="h-4 w-4 shrink-0 text-volt" />
            <span className="truncate sm:whitespace-normal">
              Get instant DM alerts even when Touchline is closed.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="accent"
              disabled={busy}
              onClick={() => void handleEnable()}
              className="h-7 px-2.5 text-[11px]"
            >
              {busy ? "Enabling..." : "Allow Notifications"}
            </Button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss notification prompt"
              className="rounded p-1 text-chalk/70 hover:bg-pitch-700 hover:text-chalk"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        {error && (
          <p className="mx-auto mt-1 max-w-7xl text-[11px] text-amber-200">{error}</p>
        )}
      </div>
    );
  }

  // variant === "card" (Notifications & Settings page)
  return (
    <div
      className={cn(
        "rounded-lg border border-pitch-900/15 bg-white p-4 shadow-xs space-y-2.5",
        className
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          {state.subscribed ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          ) : state.permission === "denied" ? (
            <BellOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          ) : (
            <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-pitch-700" />
          )}
          <div>
            <p className="text-sm font-bold text-pitch-900">
              Browser DM Push Notifications
            </p>
            <p className="text-xs text-muted-foreground">
              {state.subscribed
                ? "Active on this device — you will receive DM alerts even when Touchline is closed."
                : state.permission === "denied"
                  ? "Blocked in your browser settings. Allow notifications for touchline-wine.vercel.app in browser site settings, then reload."
                  : "Turn on browser notifications to get instant alerts for new direct messages like WhatsApp."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {state.subscribed ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={testing}
                onClick={() => void handleTestPush()}
                className="gap-1.5 text-xs"
              >
                <Send className="h-3.5 w-3.5" />
                {testing ? "Sending..." : "Send Test Alert"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void handleDisable()}
                className="text-xs text-muted-foreground hover:text-destructive"
              >
                {busy ? "Updating..." : "Turn Off"}
              </Button>
            </>
          ) : (
            state.permission !== "denied" && (
              <Button
                type="button"
                size="sm"
                variant="accent"
                disabled={busy}
                onClick={() => void handleEnable()}
                className="gap-1.5 text-xs"
              >
                <Bell className="h-3.5 w-3.5" />
                {busy ? "Requesting..." : "Allow Notifications"}
              </Button>
            )
          )}
        </div>
      </div>

      {feedback && (
        <p className="text-xs font-medium text-emerald-800">{feedback}</p>
      )}
      {error && (
        <p className="text-xs font-medium text-destructive">{error}</p>
      )}
    </div>
  );
}
