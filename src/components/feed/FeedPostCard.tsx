"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Crop, Heart, MessageCircle, Pencil, Share2, Trash2, Upload, UserCheck, UserPlus, Video, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ImageCropDialog } from "@/components/shared/ImageCropDialog";
import { ZoomableImage } from "@/components/shared/ZoomableImage";
import { ReportDialog } from "@/components/shared/ReportDialog";
import { fetchImageUrlAsFile, uploadImageFile } from "@/lib/upload-client";
import { formatDateShort } from "@/lib/utils";
import type { FeedCommentItem, FeedPostItem, ViewerAuthorIdentity } from "@/lib/feed-posts";

export function FeedPostCard({
  post,
  canComment,
  viewerIdentity,
  viewerPlayerProfileId,
  isAuthenticated = true,
  isFollowingAuthor = false,
  onToggleFollowPlayer,
  onPostUpdated,
  onPostDeleted,
}: {
  post: FeedPostItem;
  canComment: boolean;
  viewerIdentity: ViewerAuthorIdentity;
  viewerPlayerProfileId: string | null;
  isAuthenticated?: boolean;
  isFollowingAuthor?: boolean;
  onToggleFollowPlayer?: (playerProfileId: string) => Promise<void>;
  onPostUpdated?: (updated: FeedPostItem) => void;
  onPostDeleted?: (postId: string) => void;
}) {
  const router = useRouter();
  const [liked, setLiked] = React.useState(post.likedByMe);
  const [likeCount, setLikeCount] = React.useState(post.likeCount);
  const likeSeqRef = React.useRef(0);

  const [comments, setComments] = React.useState<FeedCommentItem[]>(post.comments);
  const [showComments, setShowComments] = React.useState(post.comments.length > 0);
  const [commentText, setCommentText] = React.useState("");
  const [deletingCommentId, setDeletingCommentId] = React.useState<string | null>(null);
  const [confirmDeletePost, setConfirmDeletePost] = React.useState(false);
  const [deletingPost, setDeletingPost] = React.useState(false);
  const [editingPost, setEditingPost] = React.useState(false);
  const [editBody, setEditBody] = React.useState(post.body);
  const [editVideoUrl, setEditVideoUrl] = React.useState(post.videoUrl ?? "");
  const [editImageUrl, setEditImageUrl] = React.useState(post.imageUrl ?? "");
  const [editCropFile, setEditCropFile] = React.useState<File | null>(null);
  const [uploadingEditImage, setUploadingEditImage] = React.useState(false);
  const [savingEdit, setSavingEdit] = React.useState(false);
  const editFileRef = React.useRef<HTMLInputElement>(null);
  const [followingBusy, setFollowingBusy] = React.useState(false);

  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Sync local state whenever server props refresh
  React.useEffect(() => {
    setLiked(post.likedByMe);
    setLikeCount(post.likeCount);
    setComments(post.comments);
    if (!editingPost) {
      setEditBody(post.body);
      setEditVideoUrl(post.videoUrl ?? "");
      setEditImageUrl(post.imageUrl ?? "");
    }
  }, [post.id, post.likedByMe, post.likeCount, post.comments, post.body, post.videoUrl, post.imageUrl, editingPost]);

  async function handleEditImageUpload(file: File) {
    setError(null);
    setEditCropFile(null);
    setUploadingEditImage(true);
    try {
      const result = await uploadImageFile(file);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setEditImageUrl(result.url);
    } finally {
      setUploadingEditImage(false);
      if (editFileRef.current) editFileRef.current.value = "";
    }
  }

  async function handleSavePostEdit(e: React.FormEvent) {
    e.preventDefault();
    if (savingEdit || uploadingEditImage) return;
    setSavingEdit(true);
    setError(null);
    try {
      const res = await fetch(`/api/posts/${post.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: editBody,
          imageUrl: editImageUrl || null,
          videoUrl: editVideoUrl || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not update post");
        return;
      }
      if (data.post) {
        onPostUpdated?.(data.post as FeedPostItem);
      }
      setEditingPost(false);
      router.refresh();
    } catch {
      setError("Network error updating post");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleLike() {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    const reqSeq = ++likeSeqRef.current;
    const prevLiked = liked;
    const prevCount = likeCount;
    const nextLiked = !prevLiked;
    const nextCount = nextLiked ? prevCount + 1 : Math.max(0, prevCount - 1);

    setError(null);
    setLiked(nextLiked);
    setLikeCount(nextCount);
    onPostUpdated?.({
      ...post,
      likedByMe: nextLiked,
      likeCount: nextCount,
      comments,
      commentCount: comments.length,
    });

    try {
      const res = await fetch(`/api/posts/${post.id}/like`, { method: "POST" });
      const data = await res.json();
      if (reqSeq !== likeSeqRef.current) return;

      if (!res.ok) {
        setLiked(prevLiked);
        setLikeCount(prevCount);
        setError(data.error ?? "Could not update like");
        return;
      }

      const confirmedLiked = Boolean(data.liked);
      const confirmedCount =
        typeof data.likeCount === "number" ? data.likeCount : nextCount;
      setLiked(confirmedLiked);
      setLikeCount(confirmedCount);
      onPostUpdated?.({
        ...post,
        likedByMe: confirmedLiked,
        likeCount: confirmedCount,
        comments,
        commentCount: comments.length,
      });
    } catch {
      if (reqSeq !== likeSeqRef.current) return;
      setLiked(prevLiked);
      setLikeCount(prevCount);
      setError("Network error updating like");
    }
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimisticComment: FeedCommentItem = {
      id: tempId,
      body: trimmed,
      createdAt: new Date().toISOString(),
      authorName: viewerIdentity.authorName,
      authorBadge: viewerIdentity.authorBadge,
      authorHref: viewerIdentity.authorHref,
      authorAvatarUrl: viewerIdentity.authorAvatarUrl,
      canDelete: true,
    };

    setError(null);
    setCommentText("");
    setShowComments(true);
    const optimisticList = [...comments, optimisticComment];
    setComments(optimisticList);

    try {
      const res = await fetch(`/api/posts/${post.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setComments((prev) => prev.filter((c) => c.id !== tempId));
        setCommentText(trimmed);
        setError(data.error ?? "Could not post comment");
        return;
      }

      const confirmed = data.comment as FeedCommentItem | null;
      setComments((prev) => {
        const replaced = confirmed
          ? prev.map((c) => (c.id === tempId ? confirmed : c))
          : prev;
        onPostUpdated?.({
          ...post,
          likedByMe: liked,
          likeCount,
          comments: replaced,
          commentCount: replaced.length,
        });
        return replaced;
      });
    } catch {
      setComments((prev) => prev.filter((c) => c.id !== tempId));
      setCommentText(trimmed);
      setError("Network error posting comment");
    }
  }

  async function handleDeleteComment(commentId: string) {
    if (deletingCommentId || commentId.startsWith("temp-")) return;
    const prevComments = comments;
    const nextComments = prevComments.filter((c) => c.id !== commentId);

    setError(null);
    setDeletingCommentId(commentId);
    setComments(nextComments);

    try {
      const res = await fetch(`/api/posts/${post.id}/comments/${commentId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setComments(prevComments);
        setError(data.error ?? "Could not delete comment");
        return;
      }
      onPostUpdated?.({
        ...post,
        likedByMe: liked,
        likeCount,
        comments: nextComments,
        commentCount: nextComments.length,
      });
    } catch {
      setComments(prevComments);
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

  const canFollowPostAuthor =
    !post.isClub &&
    Boolean(post.authorPlayerProfileId) &&
    post.authorPlayerProfileId !== viewerPlayerProfileId &&
    Boolean(onToggleFollowPlayer);

  return (
    <>
      <ImageCropDialog
        file={editCropFile}
        title="Crop Post Photo"
        defaultPreset="free"
        onCancel={() => {
          setEditCropFile(null);
          if (editFileRef.current) editFileRef.current.value = "";
        }}
        onConfirm={(croppedFile) => {
          void handleEditImageUpload(croppedFile);
        }}
      />
      <Card id={`post-${post.id}`} className="scroll-mt-24">
      <CardContent className="p-3.5 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {post.authorAvatarUrl && (
              <img
                src={post.authorAvatarUrl}
                alt=""
                className="h-10 w-10 shrink-0 rounded-lg border object-cover object-top"
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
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
                {canFollowPostAuthor && post.authorPlayerProfileId && (
                  <Button
                    type="button"
                    size="sm"
                    variant={isFollowingAuthor ? "secondary" : "outline"}
                    disabled={followingBusy}
                    onClick={async () => {
                      if (!post.authorPlayerProfileId || !onToggleFollowPlayer) return;
                      setFollowingBusy(true);
                      try {
                        await onToggleFollowPlayer(post.authorPlayerProfileId);
                      } finally {
                        setFollowingBusy(false);
                      }
                    }}
                    className="h-6 gap-1 px-2 text-[11px]"
                  >
                    {isFollowingAuthor ? (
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
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Badge variant={post.isClub ? "success" : "secondary"}>
                  {post.authorBadge}
                </Badge>
                <span>{formatDateShort(post.createdAt)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {post.canEdit && !editingPost && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Edit post"
                title="Edit post"
                onClick={() => {
                  setEditBody(post.body);
                  setEditVideoUrl(post.videoUrl ?? "");
                  setEditImageUrl(post.imageUrl ?? "");
                  setConfirmDeletePost(false);
                  setEditingPost(true);
                }}
                className="h-8 w-8 text-muted-foreground hover:text-pitch-900"
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}
            {post.canDelete && (
              confirmDeletePost ? (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={deletingPost}
                    onClick={async () => {
                      setError(null);
                      setDeletingPost(true);
                      try {
                        const res = await fetch(`/api/posts/${post.id}`, {
                          method: "DELETE",
                        });
                        const data = await res.json();
                        if (!res.ok) {
                          setError(data.error ?? "Could not delete post");
                          setConfirmDeletePost(false);
                          return;
                        }
                        onPostDeleted?.(post.id);
                        router.refresh();
                      } catch {
                        setError("Network error deleting post");
                        setConfirmDeletePost(false);
                      } finally {
                        setDeletingPost(false);
                      }
                    }}
                    className="h-7 px-2 text-xs"
                  >
                    {deletingPost ? "Deleting..." : "Confirm"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={deletingPost}
                    onClick={() => setConfirmDeletePost(false)}
                    className="h-7 px-2 text-xs"
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Delete post"
                  title="Delete post"
                  onClick={() => setConfirmDeletePost(true)}
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )
            )}
            <ReportDialog
              targetType="POST"
              targetId={post.id}
              targetLabel="post"
              isAuthenticated={isAuthenticated}
              compact
            />
          </div>
        </div>

        {editingPost ? (
          <form onSubmit={handleSavePostEdit} className="space-y-3 rounded-lg border bg-pitch-50/40 p-3.5">
            <div className="space-y-1">
              <Label htmlFor={`edit-body-${post.id}`} className="text-xs font-semibold">
                Post Text
              </Label>
              <Textarea
                id={`edit-body-${post.id}`}
                required
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                className="bg-white text-sm"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor={`edit-video-${post.id}`} className="text-xs font-semibold">
                Optional Video Highlight Link
              </Label>
              <Input
                id={`edit-video-${post.id}`}
                type="url"
                value={editVideoUrl}
                onChange={(e) => setEditVideoUrl(e.target.value)}
                placeholder="https://..."
                className="bg-white text-xs"
              />
            </div>

            {editImageUrl && (
              <div className="space-y-2">
                <img
                  src={editImageUrl}
                  alt="Edited post preview"
                  className="block h-auto w-auto max-h-72 max-w-full rounded-md border"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const f = await fetchImageUrlAsFile(editImageUrl, "post-photo");
                      if (f) setEditCropFile(f);
                    }}
                    className="h-7 gap-1 text-xs"
                  >
                    <Crop className="h-3.5 w-3.5" />
                    Crop photo
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setEditImageUrl("")}
                    className="h-7 gap-1 text-xs"
                  >
                    <X className="h-3.5 w-3.5" />
                    Remove photo
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Label
                htmlFor={`edit-image-${post.id}`}
                className="cursor-pointer inline-flex h-8 items-center gap-1.5 rounded-md border bg-white px-3 text-xs font-semibold hover:bg-pitch-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploadingEditImage ? "Uploading..." : editImageUrl ? "Change Photo" : "Add Photo"}
              </Label>
              <input
                ref={editFileRef}
                id={`edit-image-${post.id}`}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setError(null);
                    setEditCropFile(file);
                  }
                }}
              />
              <div className="ml-auto flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={savingEdit || uploadingEditImage}
                  onClick={() => setEditingPost(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  variant="accent"
                  disabled={savingEdit || uploadingEditImage}
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <>
            <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
              {post.body}
            </p>

            {post.imageUrl && (
              <div className="w-full">
                <ZoomableImage
                  src={post.imageUrl}
                  alt="Post attachment"
                  loading="lazy"
                  decoding="async"
                  className="block h-auto w-auto max-h-[34rem] max-w-full rounded-lg border"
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
          </>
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
          <div className="space-y-3 border-t bg-pitch-50/40 -mx-3.5 -mb-3.5 px-3.5 sm:-mx-5 sm:-mb-5 sm:px-5 py-3.5 rounded-b-lg">
            {comments.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No comments yet. Start the conversation.
              </p>
            ) : (
              <div className="space-y-2.5">
                {comments.map((comment) => {
                  const isTemp = comment.id.startsWith("temp-");
                  return (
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
                            · {isTemp ? "Sending..." : formatDateShort(comment.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-line text-foreground">
                          {comment.body}
                        </p>
                      </div>
                      {comment.canDelete && !isTemp && (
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
                  );
                })}
              </div>
            )}

            {!isAuthenticated ? (
              <p className="text-xs text-muted-foreground">
                <Link href="/login" className="font-semibold text-pitch-900 underline">
                  Sign in
                </Link>{" "}
                to like or comment on posts.
              </p>
            ) : canComment ? (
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
                  disabled={!commentText.trim()}
                >
                  Reply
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
    </>
  );
}
