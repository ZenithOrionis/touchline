"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageSquare, Search, UserCheck, UserPlus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { FollowConnectionEntry } from "@/lib/follow-lists";
import { cn } from "@/lib/utils";

type ConnectionTab = "followers" | "following";

export function FollowConnectionsTrigger({
  endpoint,
  ownerName,
  followerCount,
  followingCount,
  isAuthenticated,
  textClassName,
  strongClassName,
}: {
  endpoint: string;
  ownerName: string;
  followerCount: number;
  followingCount: number;
  isAuthenticated: boolean;
  textClassName?: string;
  strongClassName?: string;
}) {
  const router = useRouter();
  const [liveFollowerCount, setLiveFollowerCount] = React.useState(followerCount);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    setLiveFollowerCount(followerCount);
  }, [followerCount]);

  React.useEffect(() => {
    function onCountEvent(e: Event) {
      const detail = (e as CustomEvent<{ endpoint: string; count: number }>).detail;
      if (detail?.endpoint === endpoint && typeof detail.count === "number") {
        setLiveFollowerCount(detail.count);
      }
    }
    window.addEventListener("touchline:follower-count", onCountEvent);
    return () => window.removeEventListener("touchline:follower-count", onCountEvent);
  }, [endpoint]);
  const [activeTab, setActiveTab] = React.useState<ConnectionTab>("followers");
  const [followers, setFollowers] = React.useState<FollowConnectionEntry[]>([]);
  const [following, setFollowing] = React.useState<FollowConnectionEntry[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const [pendingUserId, setPendingUserId] = React.useState<string | null>(null);

  const fetchConnections = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(endpoint, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not load connections");
        return;
      }
      if (Array.isArray(data.followers)) setFollowers(data.followers);
      if (Array.isArray(data.following)) setFollowing(data.following);
    } catch {
      setError("Network error loading connections");
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  function openTab(tab: ConnectionTab) {
    setActiveTab(tab);
    setSearch("");
    setOpen(true);
    void fetchConnections();
  }

  async function toggleFollow(entry: FollowConnectionEntry) {
    if (!isAuthenticated) {
      setOpen(false);
      router.push("/login");
      return;
    }
    if (!entry.followEndpoint || pendingUserId === entry.userId) return;

    setPendingUserId(entry.userId);
    const updateEntry = (list: FollowConnectionEntry[]) =>
      list.map((item) =>
        item.userId === entry.userId
          ? {
              ...item,
              isFollowingByViewer: !item.isFollowingByViewer,
              isMutualWithViewer: item.isMutualWithViewer
                ? !item.isFollowingByViewer && item.isMutualWithViewer
                : !item.isFollowingByViewer && item.isMutualWithViewer,
            }
          : item
      );

    setFollowers(updateEntry);
    setFollowing(updateEntry);

    try {
      const res = await fetch(entry.followEndpoint, { method: "POST" });
      if (!res.ok) {
        await fetchConnections();
        return;
      }
      await fetchConnections();
      router.refresh();
    } finally {
      setPendingUserId(null);
    }
  }

  const displayedList = activeTab === "followers" ? followers : following;
  const filteredList = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return displayedList;
    return displayedList.filter(
      (item) =>
        item.displayName.toLowerCase().includes(q) ||
        item.badge.toLowerCase().includes(q) ||
        (item.region?.toLowerCase().includes(q) ?? false)
    );
  }, [displayedList, search]);

  return (
    <>
      <div
        className={cn(
          "mt-2 flex flex-wrap items-center gap-3 text-xs text-chalk/80",
          textClassName
        )}
      >
        <button
          type="button"
          onClick={() => openTab("followers")}
          className="rounded px-1 py-0.5 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
        >
          <strong className={cn("text-white", strongClassName)}>{liveFollowerCount}</strong>{" "}
          Followers
        </button>
        <span>·</span>
        <button
          type="button"
          onClick={() => openTab("following")}
          className="rounded px-1 py-0.5 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
        >
          <strong className={cn("text-white", strongClassName)}>{followingCount}</strong>{" "}
          Following
        </button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{ownerName} — Connections</DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex gap-1.5 border-b pb-2.5">
              <button
                type="button"
                onClick={() => setActiveTab("followers")}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                  activeTab === "followers"
                    ? "bg-pitch-900 text-chalk"
                    : "bg-pitch-50 text-pitch-800 hover:bg-pitch-100"
                )}
              >
                Followers ({loading ? liveFollowerCount : followers.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("following")}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                  activeTab === "following"
                    ? "bg-pitch-900 text-chalk"
                    : "bg-pitch-50 text-pitch-800 hover:bg-pitch-100"
                )}
              >
                Following ({loading ? followingCount : following.length})
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Filter ${activeTab}...`}
                aria-label={`Filter ${activeTab}`}
                className="h-9 pl-8 text-xs"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900"
              >
                {error}
              </div>
            )}

            <div className="max-h-80 divide-y overflow-y-auto rounded-md border">
              {loading && displayedList.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Loading {activeTab}...
                </p>
              ) : filteredList.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground space-y-1.5">
                  <Users className="mx-auto h-6 w-6 text-pitch-700/50" />
                  <p>
                    {search
                      ? `No ${activeTab} match "${search}".`
                      : `No ${activeTab} yet.`}
                  </p>
                </div>
              ) : (
                filteredList.map((entry) => (
                  <div
                    key={`${entry.userId}-${entry.href ?? entry.displayName}`}
                    className="flex items-center justify-between gap-3 p-3 text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {entry.avatarUrl ? (
                        <img
                          src={entry.avatarUrl}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-lg border object-cover object-top"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-pitch-900 text-[11px] font-bold text-volt">
                          {entry.displayName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {entry.href ? (
                            <Link
                              href={entry.href}
                              onClick={() => setOpen(false)}
                              className="truncate font-semibold text-pitch-900 hover:underline"
                            >
                              {entry.displayName}
                            </Link>
                          ) : (
                            <span className="truncate font-semibold text-pitch-900">
                              {entry.displayName}
                            </span>
                          )}
                          <Badge variant="secondary" className="text-[10px]">
                            {entry.badge}
                          </Badge>
                        </div>
                        {entry.region && (
                          <p className="truncate text-xs text-muted-foreground">
                            {entry.region}
                          </p>
                        )}
                      </div>
                    </div>

                    {!entry.isSelf && isAuthenticated && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {entry.isMutualWithViewer && (
                          <Button
                            asChild
                            size="icon"
                            variant="ghost"
                            aria-label={`Message ${entry.displayName}`}
                            title="Send direct message"
                            className="h-7 w-7 text-pitch-800 hover:bg-pitch-100"
                          >
                            <Link
                              href={`/messages?friend=${entry.userId}`}
                              onClick={() => setOpen(false)}
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        )}
                        {entry.followEndpoint && (
                          <Button
                            type="button"
                            size="sm"
                            variant={entry.isFollowingByViewer ? "secondary" : "outline"}
                            disabled={pendingUserId === entry.userId}
                            onClick={() => void toggleFollow(entry)}
                            className="h-7 gap-1 px-2.5 text-xs"
                          >
                            {entry.isFollowingByViewer ? (
                              <>
                                <UserCheck className="h-3 w-3" />
                                Following
                              </>
                            ) : (
                              <>
                                <UserPlus className="h-3 w-3" />
                                Follow
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
