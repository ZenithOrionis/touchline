"use client";

import * as React from "react";
import { Check, Forward, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  DirectMessageDTO,
  FriendConversationSummary,
} from "@/lib/direct-messages-shared";
import { cn } from "@/lib/utils";

export function ForwardMessageDialog({
  message,
  friends,
  onClose,
  onForwarded,
}: {
  message: DirectMessageDTO | null;
  friends: FriendConversationSummary[];
  onClose: () => void;
  onForwarded: (targetUserIds: string[]) => Promise<boolean>;
}) {
  const [query, setQuery] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (!message) return null;

  const eligibleFriends = friends.filter((f) => {
    if (!f.isMutualFriend) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      f.displayName.toLowerCase().includes(q) ||
      f.badge.toLowerCase().includes(q)
    );
  });

  function toggleTarget(userId: string) {
    setSelectedIds((prev) => {
      if (prev.includes(userId)) {
        return prev.filter((id) => id !== userId);
      }
      if (prev.length >= 10) return prev;
      return [...prev, userId];
    });
  }

  async function handleConfirm() {
    if (selectedIds.length === 0 || submitting) return;
    setSubmitting(true);
    setError(null);
    const ok = await onForwarded(selectedIds);
    setSubmitting(false);
    if (ok) {
      onClose();
    } else {
      setError("Could not forward to the selected friends.");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Forward message"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-md rounded-xl border bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <Forward className="h-4 w-4 text-pitch-800" />
            <h2 className="font-display text-lg font-bold uppercase text-pitch-900">
              Forward Message
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close forward dialog"
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-pitch-50 hover:text-pitch-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="rounded-md border bg-pitch-50/70 px-3 py-2 text-xs text-pitch-900">
            <p className="font-semibold text-[11px] text-pitch-700 uppercase">Preview</p>
            <p className="mt-0.5 line-clamp-2">
              {message.body || (message.imageUrl ? "Photo attachment" : "")}
            </p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Select friends (up to 10)..."
              aria-label="Search friends to forward to"
              className="h-9 pl-8 text-xs"
            />
          </div>

          <div className="max-h-60 divide-y overflow-y-auto rounded-md border">
            {eligibleFriends.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                No mutual friends available to forward to.
              </p>
            ) : (
              eligibleFriends.map((friend) => {
                const selected = selectedIds.includes(friend.friendUserId);
                return (
                  <button
                    key={friend.friendUserId}
                    type="button"
                    onClick={() => toggleTarget(friend.friendUserId)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-pitch-50",
                      selected && "bg-pitch-50 font-semibold"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {friend.avatarUrl ? (
                        <img
                          src={friend.avatarUrl}
                          alt=""
                          className="h-8 w-8 shrink-0 rounded-md border object-cover object-top"
                        />
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-pitch-900 text-[10px] font-bold text-volt">
                          {friend.displayName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-pitch-900">{friend.displayName}</p>
                        <p className="truncate text-[10px] text-muted-foreground">
                          {friend.badge}
                        </p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded border",
                        selected
                          ? "border-pitch-900 bg-pitch-900 text-volt"
                          : "border-pitch-900/25 bg-white"
                      )}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {error && (
            <p className="text-xs text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between border-t bg-pitch-50/40 px-4 py-3">
          <span className="text-xs text-muted-foreground">
            {selectedIds.length} selected
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="accent"
              size="sm"
              disabled={selectedIds.length === 0 || submitting}
              onClick={() => void handleConfirm()}
            >
              {submitting ? "Forwarding..." : "Forward"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
