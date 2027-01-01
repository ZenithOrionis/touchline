"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FeedPostCard } from "@/components/feed/FeedPostCard";
import type { FeedPostItem, ViewerAuthorIdentity } from "@/lib/feed-posts";

/** Renders interactive posts (Like, Comment, Share, Delete) on player and club profile pages. */
export function PostsSectionClient({
  title,
  initialPosts,
  emptyMessage,
  isAuthenticated,
  canComment,
  viewerIdentity,
  viewerPlayerProfileId,
  headerAction,
}: {
  title: string;
  initialPosts: FeedPostItem[];
  emptyMessage: string;
  isAuthenticated: boolean;
  canComment: boolean;
  viewerIdentity: ViewerAuthorIdentity;
  viewerPlayerProfileId: string | null;
  headerAction?: React.ReactNode;
}) {
  const [posts, setPosts] = React.useState<FeedPostItem[]>(initialPosts);

  React.useEffect(() => {
    setPosts(initialPosts);
  }, [initialPosts]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-2xl uppercase text-pitch-900">
          {title} ({posts.length})
        </CardTitle>
        {headerAction}
      </CardHeader>
      <CardContent className="space-y-4">
        {posts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyMessage}</p>
        ) : (
          posts.map((post) => (
            <FeedPostCard
              key={post.id}
              post={post}
              canComment={canComment}
              isAuthenticated={isAuthenticated}
              viewerIdentity={viewerIdentity}
              viewerPlayerProfileId={viewerPlayerProfileId}
              onPostUpdated={(updated) => {
                setPosts((prev) =>
                  prev.map((item) => (item.id === updated.id ? updated : item))
                );
              }}
              onPostDeleted={(postId) => {
                setPosts((prev) => prev.filter((item) => item.id !== postId));
              }}
            />
          ))
        )}
      </CardContent>
    </Card>
  );
}
