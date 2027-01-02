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
      <CardHeader className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <CardTitle className="text-xl uppercase text-pitch-900 sm:text-2xl">
          {title} ({posts.length})
        </CardTitle>
        {headerAction}
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0 space-y-4">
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
