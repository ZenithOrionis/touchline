"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Heart, MessageCircle, Share2, Trash2, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ReportDialog } from "@/components/shared/ReportDialog";
import { formatDateShort } from "@/lib/utils";
import type { FeedCommentItem, FeedPostItem } from "@/lib/feed-posts";

export function FeedPostCard({
  post,
  canComment,
}: {
  post: FeedPostItem;
  canComment: boolean;
}) {
  const [liked, setLiked] = React.useState(post.likedByMe);
  const [likeCount, setLikeCount] = React.useState(post.likeCount);
  const [liking, setLiking] = React.useState(false);

  const [comments, setComments] = React.useState<FeedCommentItem[]>(post.comments);
  const [showComments, setShowComments] = React.useState(post.comments.length > 0);
  const [commentText, setCommentText] = React.useState("");
  const [submittingComment, setSubmittingComment] = React.useState(false);
  const [deletingCommentId, setDeletingCommentId] = React.useState<string | null>(null);

  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleToggleLike() {
    if (liking) return;
    const prevLiked = liked;
    const prevCount = likeCount;
    setError(null);
    setLiked(!prevLiked);
    setLikeCount(prevLiked ? Math.max(0, prevCount - 1) : prevCount + 1);
    setLiking(true);

    try {
      const res = await fetch(`/api/posts/${post.id}/like`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setLiked(prevLiked);
        setLikeCount(prevCount);
        setError(data.error ?? "Could not update like");
        return;
      }
      setLiked(Boolean(data.liked));
      if (typeof data.likeCount === "number") {
        setLikeCount(data.likeCount);
      }
    } catch {
      setLiked(prevLiked);
      setLikeCount(prevCount);
      setError("Network error updating like");
    } finally {
      setLiking(false);
    }
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || submittingComment) return;
    setError(null);
    setSubmittingComment(true);

    try {
      const res = await fetch(`/api/posts/${post.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not post comment");
        return;
      }
      if (data.comment) {
        setComments((prev) => [...prev, data.comment as FeedCommentItem]);
      }
      setCommentText("");
      setShowComments(true);
    } catch {
      setError("Network error posting comment");
    } finally {
      setSubmittingComment(false);
    }
  }

  async function handleDeleteComment(commentId: string) {
    if (deletingCommentId) return;
    setError(null);
    setDeletingCommentId(commentId);
    try {
      const res = await fetch(`/api/posts/${post.id}/comments/${commentId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not delete comment");
        return;
      }
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {
      setError("Network error deleting comment");
    } finally {
      setDeletingCommentId(null);
    }
  }

  async function handleShare() {
    setError(null);
    const shareUrl = `${window.location.origin}/feed#post-${post.id}`;
    const snippet = post.body.length > 100 ? `${post.body.slice(0, 97)}...` : post.body;

    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `${post.authorName} on Touchline`,
          text: snippet,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        // Fall through to clipboard copy if Web Share is unavailable or fails
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Could not copy post link. Copy the URL from your address bar.");
    }
  }

  return (
    <Card id={`post-${post.id}`} className="scroll-mt-24">
      <CardContent className="p-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            {post.authorAvatarUrl && (
              <img
                src={post.authorAvatarUrl}
                alt=""
                className="h-10 w-10 rounded-lg border object-cover object-top"
              />
            )}
            <div>
              {post.authorHref ? (
                <Link
                  href={post.authorHref}
                  className="font-display text-lg font-bold text-pitch-900 hover:underline"
                >
                  {post.authorName}
                </Link>
              ) : (
                <span className="font-display text-lg font-bold text-pitch-900">
                  {post.authorName}
                </span>
              )}
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Badge variant={post.isClub ? "success" : "secondary"}>
                  {post.authorBadge}
                </Badge>
                <span>{formatDateShort(post.createdAt)}</span>
              </div>
            </div>
          </div>

          <ReportDialog
            targetType="POST"
            targetId={post.id}
            targetLabel="post"
            isAuthenticated
            compact
          />
        </div>

        <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
          {post.body}
        </p>

        {post.imageUrl && (
          <div className="flex justify-start">
            <img
              src={post.imageUrl}
              alt="Post attachment"
              className="h-auto w-auto max-h-[34rem] max-w-full rounded-lg border object-contain"
            />
          </div>
        )}

        {post.videoUrl && (
          <a
            href={post.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-pitch-800 underline"
          >
            <Video className="h-3.5 w-3.5" />
            Watch linked video
          </a>
        )}

        {error && (
          <div
            role="alert"
            className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-900"
          >
            {error}
          </div>
        )}

        {/* Social Actions Bar: Like, Comment, Share */}
        <div className="flex items-center gap-1 border-t pt-2.5 sm:gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={liked}
            onClick={handleToggleLike}
            disabled={liking}
            className={
              liked
                ? "gap-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                : "gap-1.5 text-xs font-semibold text-muted-foreground hover:text-pitch-900"
            }
          >
            <Heart className={liked ? "h-4 w-4 fill-current" : "h-4 w-4"} />
            <span>Like</span>
            {likeCount > 0 && (
              <span className="tabular-nums text-[11px]">({likeCount})</span>
            )}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={showComments}
            onClick={() => setShowComments((v) => !v)}
            className="gap-1.5 text-xs font-semibold text-muted-foreground hover:text-pitch-900"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Comment</span>
            {comments.length > 0 && (
              <span className="tabular-nums text-[11px]">({comments.length})</span>
            )}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleShare}
            className="ml-auto gap-1.5 text-xs font-semibold text-muted-foreground hover:text-pitch-900"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-700" />
                <span className="text-emerald-700">Link copied</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" />
                <span>Share</span>
              </>
            )}
          </Button>
        </div>

        {/* Expandable Comments Section */}
        {showComments && (
          <div className="space-y-3 border-t bg-pitch-50/40 -mx-5 -mb-5 px-5 py-3.5 rounded-b-lg">
            {comments.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No comments yet. Start the conversation.
              </p>
            ) : (
              <div className="space-y-2.5">
                {comments.map((comment) => (
                  <div
                    key={comment.id}
                    className="flex items-start gap-2.5 rounded-md border bg-white px-3 py-2 text-xs"
                  >
                    {comment.authorAvatarUrl && (
                      <img
                        src={comment.authorAvatarUrl}
                        alt=""
                        className="mt-0.5 h-7 w-7 shrink-0 rounded-md border object-cover object-top"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {comment.authorHref ? (
                          <Link
                            href={comment.authorHref}
                            className="font-semibold text-pitch-900 hover:underline"
                          >
                            {comment.authorName}
                          </Link>
                        ) : (
                          <span className="font-semibold text-pitch-900">
                            {comment.authorName}
                          </span>
                        )}
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                          {comment.authorBadge}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground">
                          · {formatDateShort(comment.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-line text-foreground">
                        {comment.body}
                      </p>
                    </div>
                    {comment.canDelete && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive"
                        aria-label="Delete comment"
                        disabled={deletingCommentId === comment.id}
                        onClick={() => handleDeleteComment(comment.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {canComment ? (
              <form onSubmit={handleAddComment} className="flex items-center gap-2">
                <Label htmlFor={`comment-${post.id}`} className="sr-only">
                  Write a comment
                </Label>
                <Input
                  id={`comment-${post.id}`}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment..."
                  maxLength={500}
                  className="h-9 bg-white text-xs"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  disabled={submittingComment || !commentText.trim()}
                >
                  {submittingComment ? "Posting..." : "Reply"}
                </Button>
              </form>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Youth safeguarding: Under-18 accounts can read and like updates, but cannot post public feed comments.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
