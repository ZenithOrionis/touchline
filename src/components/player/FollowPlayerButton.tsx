"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { UserCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";

export function FollowPlayerButton({
  playerProfileId,
  initialFollowing,
  initialCount,
  isAuthenticated,
  compact = false,
  onFollowChange,
}: {
  playerProfileId: string;
  initialFollowing: boolean;
  initialCount: number;
  isAuthenticated: boolean;
  compact?: boolean;
  onFollowChange?: (following: boolean, followerCount: number) => void;
}) {
  const router = useRouter();
  const [following, setFollowing] = React.useState(initialFollowing);
  const [count, setCount] = React.useState(initialCount);
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    setFollowing(initialFollowing);
    setCount(initialCount);
  }, [initialFollowing, initialCount]);

  async function toggle() {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    if (pending) return;

    const prevFollowing = following;
    const prevCount = count;
    const nextFollowing = !prevFollowing;
    const nextCount = nextFollowing ? prevCount + 1 : Math.max(0, prevCount - 1);

    setFollowing(nextFollowing);
    setCount(nextCount);
    onFollowChange?.(nextFollowing, nextCount);
    window.dispatchEvent(
      new CustomEvent("touchline:follower-count", {
        detail: { endpoint: `/api/players/${playerProfileId}/connections`, count: nextCount },
      })
    );
    setPending(true);

    try {
      const res = await fetch(`/api/players/${playerProfileId}/follow`, {
        method: "POST",
      });
      if (!res.ok) {
        setFollowing(prevFollowing);
        setCount(prevCount);
        onFollowChange?.(prevFollowing, prevCount);
        return;
      }
      const data = await res.json();
      const confirmedFollowing = Boolean(data.following);
      const confirmedCount =
        typeof data.followerCount === "number" ? data.followerCount : nextCount;
      setFollowing(confirmedFollowing);
      setCount(confirmedCount);
      onFollowChange?.(confirmedFollowing, confirmedCount);
      window.dispatchEvent(
        new CustomEvent("touchline:follower-count", {
          detail: { endpoint: `/api/players/${playerProfileId}/connections`, count: confirmedCount },
        })
      );
      router.refresh();
    } catch {
      setFollowing(prevFollowing);
      setCount(prevCount);
      onFollowChange?.(prevFollowing, prevCount);
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant={following ? "secondary" : compact ? "outline" : "accent"}
      size="sm"
      disabled={pending}
      onClick={toggle}
      className={compact ? "h-7 px-2.5 text-xs" : undefined}
    >
      {following ? (
        <>
          <UserCheck className="h-3.5 w-3.5" />
          {compact ? "Following" : `Following (${count})`}
        </>
      ) : (
        <>
          <UserPlus className="h-3.5 w-3.5" />
          {compact ? "Follow" : `Follow (${count})`}
        </>
      )}
    </Button>
  );
}
