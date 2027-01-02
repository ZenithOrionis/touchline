"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PushNotificationBanner } from "@/components/shared/PushNotificationBanner";
import { formatDateShort } from "@/lib/utils";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  linkUrl: string;
  read: boolean;
  createdAt: string;
}

export function NotificationsClient({
  notifications,
}: {
  notifications: NotificationItem[];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  async function markOneRead(id: string) {
    await fetch(`/api/notifications/${id}/read`, { method: "PATCH" });
    router.refresh();
  }

  async function markAllRead() {
    setBusy(true);
    try {
      await fetch("/api/notifications", { method: "POST" });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="mx-auto max-w-3xl px-3.5 py-5 sm:px-6 sm:py-8 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase text-pitch-900">
            Notifications
          </h1>
          <p className="text-sm text-muted-foreground">
            {unreadCount} unread updates across trials, applications, and guardian safeguarding.
          </p>
        </div>
        {unreadCount > 0 && (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={markAllRead}>
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </Button>
        )}
      </div>

      <PushNotificationBanner variant="card" />

      {notifications.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            <Bell className="mx-auto mb-2 h-6 w-6 text-pitch-700" />
            No notifications yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <Card
              key={n.id}
              className={n.read ? "bg-white" : "border-pitch-700/40 bg-pitch-50/60"}
            >
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!n.read && <Badge variant="accent">New</Badge>}
                    <span className="font-semibold text-sm text-pitch-900">{n.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateShort(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">{n.body}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button asChild size="sm" variant="outline">
                    <Link href={n.linkUrl}>Open</Link>
                  </Button>
                  {!n.read && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => markOneRead(n.id)}>
                      Mark read
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
