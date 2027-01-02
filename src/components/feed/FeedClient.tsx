"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageSquare, UserCheck, UserPlus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PostComposerClient } from "@/components/feed/PostComposerClient";
import { FeedPostCard } from "@/components/feed/FeedPostCard";
import type {
  DiscoverPlayerOption,
  FeedPostItem,
  SuggestedClubOption,
  ViewerAuthorIdentity,
} from "@/lib/feed-posts";

type FeedTab = "all" | "following_players" | "following_clubs";

export function FeedClient({
  initialPosts,
  initialFollowedClubIds,
  initialFollowedPlayerIds,
  discoverPlayers,
  suggestedClubs,
  canPost,
  canComment,
  isMinorPlayer,
  composerLabel,
  viewerIdentity,
  viewerPlayerProfileId,
}: {
  initialPosts: FeedPostItem[];
  initialFollowedClubIds: string[];
  initialFollowedPlayerIds: string[];
  discoverPlayers: DiscoverPlayerOption[];
  suggestedClubs: SuggestedClubOption[];
  canPost: boolean;
  canComment: boolean;
  isMinorPlayer: boolean;
  composerLabel: string;
  viewerIdentity: ViewerAuthorIdentity;
  viewerPlayerProfileId: string | null;
}) {
  const router = useRouter();
  const [posts, setPosts] = React.useState<FeedPostItem[]>(initialPosts);
  const [followedClubIds, setFollowedClubIds] = React.useState<string[]>(initialFollowedClubIds);
  const [followedPlayerIds, setFollowedPlayerIds] = React.useState<string[]>(
    initialFollowedPlayerIds
  );
  const [playersList, setPlayersList] = React.useState<DiscoverPlayerOption[]>(discoverPlayers);
  const [clubsList, setClubsList] = React.useState<SuggestedClubOption[]>(suggestedClubs);
  const [activeTab, setActiveTab] = React.useState<FeedTab>("all");
  const lastMutationAtRef = React.useRef(0);

  // Sync fresh server props cleanly without requiring manual browser reload
  React.useEffect(() => {
    setPosts(initialPosts);
  }, [initialPosts]);

  React.useEffect(() => {
    setFollowedClubIds(initialFollowedClubIds);
  }, [initialFollowedClubIds]);

  React.useEffect(() => {
    setFollowedPlayerIds(initialFollowedPlayerIds);
  }, [initialFollowedPlayerIds]);

  React.useEffect(() => {
    setPlayersList(discoverPlayers);
  }, [discoverPlayers]);

  React.useEffect(() => {
    setClubsList(suggestedClubs);
  }, [suggestedClubs]);

  // Refresh feed silently from live endpoint on mount and window focus without overriding recent local actions
  React.useEffect(() => {
    async function refreshFeed() {
      const startedAt = Date.now();
      try {
        const res = await fetch("/api/posts", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          posts?: FeedPostItem[];
          followedClubIds?: string[];
          followedPlayerIds?: string[];
        };
        if (lastMutationAtRef.current > startedAt) return;
        if (Array.isArray(data.posts)) setPosts(data.posts);
        if (Array.isArray(data.followedClubIds)) setFollowedClubIds(data.followedClubIds);
        if (Array.isArray(data.followedPlayerIds)) setFollowedPlayerIds(data.followedPlayerIds);
      } catch {
        // Ignore background refresh network glitches
      }
    }

    void refreshFeed();
    const onFocus = () => {
      void refreshFeed();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  async function handleToggleFollowPlayer(playerProfileId: string) {
    lastMutationAtRef.current = Date.now();
    const wasFollowing = followedPlayerIds.includes(playerProfileId);
    const nextFollowed = wasFollowing
      ? followedPlayerIds.filter((id) => id !== playerProfileId)
      : [...followedPlayerIds, playerProfileId];

    setFollowedPlayerIds(nextFollowed);
    setPlayersList((prev) =>
      prev.map((p) =>
        p.id === playerProfileId
          ? {
              ...p,
              isFollowing: !wasFollowing,
              followerCount: wasFollowing
                ? Math.max(0, p.followerCount - 1)
                : p.followerCount + 1,
            }
          : p
      )
    );

    try {
      const res = await fetch(`/api/players/${playerProfileId}/follow`, {
        method: "POST",
      });
      if (!res.ok) {
        setFollowedPlayerIds(followedPlayerIds);
        setPlayersList(playersList);
        return;
      }
      const data = await res.json();
      const confirmedFollowing = Boolean(data.following);
      const confirmedCount =
        typeof data.followerCount === "number" ? data.followerCount : undefined;

      setFollowedPlayerIds((prev) =>
        confirmedFollowing
          ? Array.from(new Set([...prev, playerProfileId]))
          : prev.filter((id) => id !== playerProfileId)
      );
      if (confirmedCount !== undefined) {
        setPlayersList((prev) =>
          prev.map((p) =>
            p.id === playerProfileId
              ? { ...p, isFollowing: confirmedFollowing, followerCount: confirmedCount }
              : p
          )
        );
      }
      router.refresh();
    } catch {
      setFollowedPlayerIds(followedPlayerIds);
      setPlayersList(playersList);
    }
  }

  async function handleToggleFollowClub(club: SuggestedClubOption) {
    lastMutationAtRef.current = Date.now();
    const wasFollowing = followedClubIds.includes(club.id);
    const nextFollowed = wasFollowing
      ? followedClubIds.filter((id) => id !== club.id)
      : [...followedClubIds, club.id];

    setFollowedClubIds(nextFollowed);
    setClubsList((prev) =>
      prev.map((c) =>
        c.id === club.id
          ? {
              ...c,
              isFollowing: !wasFollowing,
              followerCount: wasFollowing
                ? Math.max(0, c.followerCount - 1)
                : c.followerCount + 1,
            }
          : c
      )
    );

    try {
      const res = await fetch(`/api/clubs/${club.slug}/follow`, { method: "POST" });
      if (!res.ok) {
        setFollowedClubIds(followedClubIds);
        setClubsList(clubsList);
        return;
      }
      const feedRes = await fetch("/api/posts", { cache: "no-store" });
      if (feedRes.ok) {
        const feedData = (await feedRes.json()) as {
          posts?: FeedPostItem[];
          followedClubIds?: string[];
          followedPlayerIds?: string[];
        };
        if (Array.isArray(feedData.posts)) setPosts(feedData.posts);
        if (Array.isArray(feedData.followedClubIds)) setFollowedClubIds(feedData.followedClubIds);
      }
      router.refresh();
    } catch {
      setFollowedClubIds(followedClubIds);
      setClubsList(clubsList);
    }
  }

  const followingPlayersPosts = React.useMemo(() => {
    const set = new Set(followedPlayerIds);
    return posts.filter(
      (p) => !p.isClub && p.authorPlayerProfileId && set.has(p.authorPlayerProfileId)
    );
  }, [posts, followedPlayerIds]);

  const followingClubsPosts = React.useMemo(() => {
    const set = new Set(followedClubIds);
    return posts.filter((p) => p.isClub && p.authorClubId && set.has(p.authorClubId));
  }, [posts, followedClubIds]);

  const displayedPosts =
    activeTab === "following_players"
      ? followingPlayersPosts
      : activeTab === "following_clubs"
        ? followingClubsPosts
        : posts;

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 sm:space-y-6 lg:col-span-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-pitch-700">
              Chronological Feed · Newest First
            </p>
            <h1 className="font-display text-2xl font-bold uppercase text-pitch-900 sm:text-3xl">
              Touchline Feed
            </h1>
            <p className="text-sm text-muted-foreground">
              Updates from clubs and players you follow. No ranking algorithm.
            </p>
          </div>

          {canPost ? (
            <PostComposerClient
              label={composerLabel}
              onPostCreated={(newPost) => {
                lastMutationAtRef.current = Date.now();
                setPosts((prev) => [newPost, ...prev.filter((p) => p.id !== newPost.id)]);
                setActiveTab("all");
              }}
            />
          ) : (
            isMinorPlayer && (
              <div className="rounded-lg border border-pitch-900/15 bg-pitch-50 px-4 py-3 text-xs text-pitch-900">
                <strong>Youth Safeguarding:</strong> Under-18 players can read followed club updates and add achievements on their own Scouting Card, but cannot publish public feed posts.
              </div>
            )
          )}

          {/* Feed Subsections */}
          <div
            role="tablist"
            aria-label="Feed view"
            className="flex items-center gap-1.5 overflow-x-auto rounded-lg border bg-white p-1.5 sm:flex-wrap sm:gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "all"}
              onClick={() => setActiveTab("all")}
              className={
                activeTab === "all"
                  ? "shrink-0 whitespace-nowrap rounded-md bg-pitch-900 px-3 py-1.5 text-xs font-bold text-chalk sm:px-3.5 sm:py-2"
                  : "shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold text-pitch-800 hover:bg-pitch-50 sm:px-3.5 sm:py-2"
              }
            >
              All Updates ({posts.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "following_players"}
              onClick={() => setActiveTab("following_players")}
              className={
                activeTab === "following_players"
                  ? "shrink-0 whitespace-nowrap rounded-md bg-pitch-900 px-3 py-1.5 text-xs font-bold text-chalk sm:px-3.5 sm:py-2"
                  : "shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold text-pitch-800 hover:bg-pitch-50 sm:px-3.5 sm:py-2"
              }
            >
              Following Players ({followingPlayersPosts.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "following_clubs"}
              onClick={() => setActiveTab("following_clubs")}
              className={
                activeTab === "following_clubs"
                  ? "shrink-0 whitespace-nowrap rounded-md bg-pitch-900 px-3 py-1.5 text-xs font-bold text-chalk sm:px-3.5 sm:py-2"
                  : "shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold text-pitch-800 hover:bg-pitch-50 sm:px-3.5 sm:py-2"
              }
            >
              Following Clubs ({followingClubsPosts.length})
            </button>
          </div>

          {displayedPosts.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground space-y-2">
                {activeTab === "following_players" ? (
                  <>
                    <p>
                      {followedPlayerIds.length === 0
                        ? "You are not following any players yet."
                        : "None of the players you follow have posted updates yet."}
                    </p>
                    <p className="text-xs">
                      Use the <strong>Follow</strong> buttons on posts or in the <strong>Players to Follow</strong> sidebar to build your player feed.
                    </p>
                  </>
                ) : activeTab === "following_clubs" ? (
                  <p>
                    {followedClubIds.length === 0
                      ? "You are not following any clubs yet. Follow a club to see its announcements here."
                      : "None of the clubs you follow have posted updates yet."}
                  </p>
                ) : (
                  <p>No updates yet. Follow verified clubs or players to see updates here.</p>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {displayedPosts.map((post) => (
                <FeedPostCard
                  key={post.id}
                  post={post}
                  canComment={canComment}
                  viewerIdentity={viewerIdentity}
                  viewerPlayerProfileId={viewerPlayerProfileId}
                  isFollowingAuthor={Boolean(
                    post.authorPlayerProfileId &&
                      followedPlayerIds.includes(post.authorPlayerProfileId)
                  )}
                  onToggleFollowPlayer={handleToggleFollowPlayer}
                  onPostUpdated={(updated) => {
                    lastMutationAtRef.current = Date.now();
                    setPosts((prev) =>
                      prev.map((item) => (item.id === updated.id ? updated : item))
                    );
                  }}
                  onPostDeleted={(postId) => {
                    lastMutationAtRef.current = Date.now();
                    setPosts((prev) => prev.filter((item) => item.id !== postId));
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* Sidebar: Players to Follow + Clubs on Touchline */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-xl uppercase text-pitch-900">
                  Players to Follow
                </CardTitle>
                <Badge variant="outline" className="gap-1 text-[11px]">
                  <Users className="h-3 w-3" />
                  {followedPlayerIds.length}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Players you can follow on Touchline.
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              {playersList.length === 0 ? (
                <p className="text-xs text-muted-foreground">No player profiles available yet.</p>
              ) : (
                playersList.map((player) => {
                  const isFollowing = followedPlayerIds.includes(player.id);
                  return (
                    <div key={player.id} className="flex items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {player.avatarUrl && (
                          <img
                            src={player.avatarUrl}
                            alt=""
                            className="h-8 w-8 shrink-0 rounded-md border object-cover object-top"
                          />
                        )}
                        <div className="min-w-0">
                          <Link
                            href={`/players/${player.id}`}
                            className="block truncate font-semibold text-pitch-900 hover:underline"
                          >
                            {player.displayName}
                          </Link>
                          <p className="truncate text-xs text-muted-foreground">
                            {player.primaryPosition} · {player.region}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {isFollowing && player.followsViewer && (
                          <Button
                            asChild
                            size="icon"
                            variant="ghost"
                            aria-label={`Message ${player.displayName}`}
                            title="Send direct message"
                            className="h-7 w-7 text-pitch-800 hover:bg-pitch-100"
                          >
                            <Link href={`/messages?friend=${player.userId}`}>
                              <MessageSquare className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant={isFollowing ? "secondary" : "outline"}
                          onClick={() => handleToggleFollowPlayer(player.id)}
                          className="h-7 shrink-0 gap-1 px-2.5 text-xs"
                        >
                          {isFollowing ? (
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
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-xl uppercase text-pitch-900">
                Clubs on Touchline
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {clubsList.map((club) => {
                const following = followedClubIds.includes(club.id);
                return (
                  <div key={club.id} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <Link
                        href={`/clubs/${club.slug}`}
                        className="block truncate font-semibold text-pitch-900 hover:underline"
                      >
                        {club.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">{club.region}</p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={following ? "secondary" : "outline"}
                      onClick={() => handleToggleFollowClub(club)}
                      className="h-7 shrink-0 gap-1 px-2.5 text-xs"
                    >
                      {following ? "Following" : "Follow"}
                    </Button>
                  </div>
                );
              })}
              <Link
                href="/clubs"
                className="block pt-2 text-xs font-semibold text-pitch-800 underline"
              >
                Browse all clubs →
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
