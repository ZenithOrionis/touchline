"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { UserCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";

export function FollowClubButton({
  slug,
  initialFollowing,
  initialCount,
  isAuthenticated,
}: {
  slug: string;
  initialFollowing: boolean;
  initialCount: number;
  isAuthenticated: boolean;
}) {
  const router = useRouter();
  const [following, setFollowing] = React.useState(initialFollowing);
  const [count, setCount] = React.useState(initialCount);
  const [loading, setLoading] = React.useState(false);

  async function toggle() {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/clubs/${slug}/follow`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setFollowing(data.following);
        const updatedCount =
          typeof data.followerCount === "number"
            ? data.followerCount
            : data.following
              ? count + 1
              : Math.max(0, count - 1);
        setCount(updatedCount);
        window.dispatchEvent(
          new CustomEvent("touchline:follower-count", {
            detail: { endpoint: `/api/clubs/${slug}/connections`, count: updatedCount },
          })
        );
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      type="button"
      variant={following ? "secondary" : "accent"}
      size="sm"
      disabled={loading}
      onClick={toggle}
    >
      {following ? (
        <>
          <UserCheck className="h-4 w-4" />
          Following ({count})
        </>
      ) : (
        <>
          <UserPlus className="h-4 w-4" />
          Follow Club ({count})
        </>
      )}
    </Button>
  );
}
