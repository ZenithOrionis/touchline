"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  ImagePlus,
  MessageSquare,
  Pencil,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ImageCropDialog } from "@/components/shared/ImageCropDialog";
import { ZoomableImage } from "@/components/shared/ZoomableImage";
import { uploadImageFile } from "@/lib/upload-client";
import { cn, formatDateShort } from "@/lib/utils";
import type {
  DirectMessageDTO,
  FollowBackCandidate,
  FriendConversationSummary,
} from "@/lib/direct-messages";

type FilterMode = "all" | "unread" | "friends";

function formatMsgTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function MessagesClient({
  viewerId,
  initialFriends,
  initialFollowBackCandidates = [],
  initialSelectedFriendId,
  initialMessages,
  initialCanSend,
  initialClearedUnread = 0,
}: {
  viewerId: string;
  initialFriends: FriendConversationSummary[];
  initialFollowBackCandidates?: FollowBackCandidate[];
  initialSelectedFriendId: string | null;
  initialMessages: DirectMessageDTO[];
  initialCanSend: boolean;
  initialClearedUnread?: number;
}) {
  const router = useRouter();
  const [friends, setFriends] = React.useState<FriendConversationSummary[]>(initialFriends);
  const [followBackCandidates, setFollowBackCandidates] = React.useState<
    FollowBackCandidate[]
  >(initialFollowBackCandidates);
  const [followingCandidateId, setFollowingCandidateId] = React.useState<string | null>(
    null
  );
  const [selectedFriendId, setSelectedFriendId] = React.useState<string | null>(
    initialSelectedFriendId
  );
  const [messages, setMessages] = React.useState<DirectMessageDTO[]>(initialMessages);
  const [canSend, setCanSend] = React.useState(initialCanSend);
  const [loadingThread, setLoadingThread] = React.useState(false);

  const threadCacheRef = React.useRef<
    Map<
      string,
      {
        conversationId: string | null;
        canSend: boolean;
        messages: DirectMessageDTO[];
      }
    >
  >(new Map());

  React.useEffect(() => {
    if (initialSelectedFriendId) {
      threadCacheRef.current.set(initialSelectedFriendId, {
        conversationId:
          initialFriends.find((f) => f.friendUserId === initialSelectedFriendId)
            ?.conversationId ?? null,
        canSend: initialCanSend,
        messages: initialMessages,
      });
    }
    if (initialClearedUnread > 0) {
      window.dispatchEvent(
        new CustomEvent("touchline:dm-read", {
          detail: { clearedCount: initialClearedUnread },
        })
      );
      router.refresh();
    }
    // Seed initial thread cache once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [search, setSearch] = React.useState("");
  const [filterMode, setFilterMode] = React.useState<FilterMode>("all");

  const [draft, setDraft] = React.useState("");
  const [imageUrl, setImageUrl] = React.useState("");
  const [cropFile, setCropFile] = React.useState<File | null>(null);
  const [uploadingImage, setUploadingImage] = React.useState(false);
  const [replyTo, setReplyTo] = React.useState<DirectMessageDTO | null>(null);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editDraft, setEditDraft] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const bottomRef = React.useRef<HTMLDivElement>(null);
  const lastLocalMutationRef = React.useRef(0);
  const prevViewerIdRef = React.useRef(viewerId);
  const pendingFollowCommitsRef = React.useRef<Map<string, Promise<boolean>>>(new Map());

  React.useEffect(() => {
    if (prevViewerIdRef.current !== viewerId) {
      prevViewerIdRef.current = viewerId;
      setFriends(initialFriends);
      setFollowBackCandidates(initialFollowBackCandidates);
      setSelectedFriendId(initialSelectedFriendId);
      setMessages(initialMessages);
      setCanSend(initialCanSend);
      setReplyTo(null);
      setEditingId(null);
      setError(null);
      threadCacheRef.current.clear();
      if (initialSelectedFriendId) {
        threadCacheRef.current.set(initialSelectedFriendId, {
          conversationId:
            initialFriends.find((f) => f.friendUserId === initialSelectedFriendId)
              ?.conversationId ?? null,
          canSend: initialCanSend,
          messages: initialMessages,
        });
      }
    }
  }, [
    viewerId,
    initialFriends,
    initialFollowBackCandidates,
    initialSelectedFriendId,
    initialMessages,
    initialCanSend,
  ]);

  const activeFriend = React.useMemo(
    () => friends.find((f) => f.friendUserId === selectedFriendId) ?? null,
    [friends, selectedFriendId]
  );
  const unreadMapRef = React.useRef<Map<string, number>>(new Map());
  React.useEffect(() => {
    unreadMapRef.current = new Map(friends.map((f) => [f.friendUserId, f.unreadCount]));
  }, [friends]);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedFriendId]);

  const loadThread = React.useCallback(
    async (friendUserId: string, silent = false) => {
      if (!friendUserId || friendUserId === viewerId) return;
      if (!silent) {
        setLoadingThread(true);
        setError(null);
      }
      try {
        const startedAt = Date.now();
        const res = await fetch(`/api/messages/with/${friendUserId}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          if (!silent) setError(data.error ?? "Could not load conversation");
          return;
        }
        if (lastLocalMutationRef.current > startedAt) return;

        const loadedMessages = Array.isArray(data.messages)
          ? (data.messages as DirectMessageDTO[])
          : [];
        const loadedCanSend =
          typeof data.canSend === "boolean"
            ? data.canSend
            : (threadCacheRef.current.get(friendUserId)?.canSend ?? true);
        const loadedConvId =
          typeof data.conversationId === "string" ? data.conversationId : null;

        threadCacheRef.current.set(friendUserId, {
          conversationId: loadedConvId,
          canSend: loadedCanSend,
          messages: loadedMessages,
        });

        setMessages(loadedMessages);
        if (typeof data.canSend === "boolean") {
          setCanSend(data.canSend);
        }
        const serverCleared =
          typeof data.clearedUnreadCount === "number" ? data.clearedUnreadCount : 0;
        const clearedFromFriend =
          serverCleared > 0 ? serverCleared : (unreadMapRef.current.get(friendUserId) ?? 0);

        setFriends((prev) =>
          prev.map((f) =>
            f.friendUserId === friendUserId
              ? {
                  ...f,
                  unreadCount: 0,
                  conversationId: loadedConvId ?? f.conversationId,
                }
              : f
          )
        );
        if (clearedFromFriend > 0) {
          window.dispatchEvent(
            new CustomEvent("touchline:dm-read", {
              detail: { clearedCount: clearedFromFriend },
            })
          );
          router.refresh();
        }
      } catch {
        if (!silent) setError("Network error loading messages");
      } finally {
        if (!silent) setLoadingThread(false);
      }
    },
    [viewerId, router]
  );

  const refreshDirectory = React.useCallback(async () => {
    try {
      const res = await fetch("/api/messages/conversations", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        friends?: FriendConversationSummary[];
        followBackCandidates?: FollowBackCandidate[];
      };
      if (Array.isArray(data.friends)) {
        setFriends(data.friends);
      }
      if (Array.isArray(data.followBackCandidates)) {
        setFollowBackCandidates(data.followBackCandidates);
      }
    } catch {
      // Ignore background refresh network error
    }
  }, []);

  // Sequential non-overlapping background sync when tab is visible
  React.useEffect(() => {
    let cancelled = false;
    let timeoutId: number | undefined;
    let inFlight = false;

    async function tick() {
      if (cancelled) return;
      if (!inFlight && document.visibilityState === "visible") {
        inFlight = true;
        try {
          await Promise.all([
            selectedFriendId ? loadThread(selectedFriendId, true) : Promise.resolve(),
            refreshDirectory(),
          ]);
        } finally {
          inFlight = false;
        }
      }
      if (!cancelled) {
        timeoutId = window.setTimeout(() => {
          void tick();
        }, 7000);
      }
    }

    timeoutId = window.setTimeout(() => {
      void tick();
    }, 7000);

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [selectedFriendId, loadThread, refreshDirectory]);

  async function selectFriend(friendUserId: string) {
    setSelectedFriendId(friendUserId);
    setReplyTo(null);
    setEditingId(null);
    setError(null);

    const cached = threadCacheRef.current.get(friendUserId);
    if (cached) {
      setMessages(cached.messages);
      setCanSend(cached.canSend);
      setLoadingThread(false);
      void loadThread(friendUserId, true);
      return;
    }

    setMessages([]);
    await loadThread(friendUserId);
  }

  async function handleFollowBack(candidate: FollowBackCandidate) {
    setError(null);
    setFollowingCandidateId(candidate.userId);
    const prevCandidates = followBackCandidates;
    const prevFriends = friends;
    const optimisticFriend: FriendConversationSummary = {
      friendUserId: candidate.userId,
      displayName: candidate.displayName,
      badge: candidate.badge,
      region: candidate.region,
      href: null,
      avatarUrl: candidate.avatarUrl,
      isMutualFriend: true,
      conversationId: null,
      lastMessagePreview: null,
      lastMessageAt: null,
      unreadCount: 0,
    };

    setFollowBackCandidates((prev) =>
      prev.filter((c) => c.userId !== candidate.userId)
    );
    setFriends((prev) =>
      prev.some((f) => f.friendUserId === candidate.userId)
        ? prev
        : [optimisticFriend, ...prev]
    );
    setSelectedFriendId(candidate.userId);
    setMessages([]);
    setCanSend(true);
    setLoadingThread(false);

    const commitPromise = (async (): Promise<boolean> => {
      try {
        const res = await fetch(candidate.followEndpoint, { method: "POST" });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setFollowBackCandidates(prevCandidates);
          setFriends(prevFriends);
          setError(data.error ?? "Could not follow back");
          return false;
        }
        void Promise.all([refreshDirectory(), loadThread(candidate.userId, true)]);
        return true;
      } catch {
        setFollowBackCandidates(prevCandidates);
        setFriends(prevFriends);
        setError("Network error following user");
        return false;
      } finally {
        pendingFollowCommitsRef.current.delete(candidate.userId);
        setFollowingCandidateId(null);
      }
    })();

    pendingFollowCommitsRef.current.set(candidate.userId, commitPromise);
    await commitPromise;
  }

  async function handleImageUpload(file: File) {
    setError(null);
    setCropFile(null);
    setUploadingImage(true);
    try {
      const res = await uploadImageFile(file);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setImageUrl(res.url);
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSendMessage(e?: React.FormEvent) {
    e?.preventDefault();
    if (!selectedFriendId || !canSend || uploadingImage) return;
    const text = draft.trim();
    if (!text && !imageUrl) return;

    lastLocalMutationRef.current = Date.now();
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const targetFriendId = selectedFriendId;
    const attachedImg = imageUrl || null;
    const replyTarget = replyTo;

    const optimistic: DirectMessageDTO = {
      id: tempId,
      conversationId: activeFriend?.conversationId ?? "temp-conv",
      senderId: viewerId,
      recipientId: targetFriendId,
      isMine: true,
      body: text,
      imageUrl: attachedImg,
      deleted: false,
      editedAt: null,
      readAt: null,
      createdAt: new Date().toISOString(),
      replyTo: replyTarget
        ? {
            id: replyTarget.id,
            senderId: replyTarget.senderId,
            body: replyTarget.body,
            deleted: replyTarget.deleted,
          }
        : null,
    };

    setError(null);
    setDraft("");
    setImageUrl("");
    setReplyTo(null);
    setMessages((prev) => [...prev, optimistic]);
    setFriends((prev) =>
      prev.map((f) =>
        f.friendUserId === targetFriendId
          ? {
              ...f,
              lastMessagePreview: text || "Sent a photo",
              lastMessageAt: optimistic.createdAt,
            }
          : f
      )
    );

    try {
      const pendingFollow = pendingFollowCommitsRef.current.get(targetFriendId);
      if (pendingFollow) {
        const followed = await pendingFollow;
        if (!followed) {
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
          setDraft(text);
          setImageUrl(attachedImg ?? "");
          return;
        }
      }

      const res = await fetch(`/api/messages/with/${targetFriendId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: text,
          imageUrl: attachedImg,
          replyToId:
            replyTarget && !replyTarget.id.startsWith("temp-")
              ? replyTarget.id
              : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setDraft(text);
        setImageUrl(attachedImg ?? "");
        setError(data.error ?? "Could not send message");
        return;
      }

      const confirmed = data.message as DirectMessageDTO;
      setMessages((prev) => {
        const next = prev.map((m) => (m.id === tempId ? confirmed : m));
        threadCacheRef.current.set(targetFriendId, {
          conversationId: data.conversationId ?? activeFriend?.conversationId ?? null,
          canSend: true,
          messages: next,
        });
        return next;
      });
      setFriends((prev) =>
        prev.map((f) =>
          f.friendUserId === targetFriendId
            ? {
                ...f,
                conversationId: data.conversationId ?? f.conversationId,
                lastMessagePreview: confirmed.body || "Sent a photo",
                lastMessageAt: confirmed.createdAt,
              }
            : f
        )
      );
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(text);
      setImageUrl(attachedImg ?? "");
      setError("Network error sending message");
    }
  }

  async function handleSaveEdit(messageId: string) {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    lastLocalMutationRef.current = Date.now();
    const prevMessages = messages;
    setEditingId(null);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, body: trimmed, editedAt: new Date().toISOString() }
          : m
      )
    );

    try {
      const res = await fetch(`/api/messages/${messageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages(prevMessages);
        setError(data.error ?? "Could not edit message");
        return;
      }
      if (data.message) {
        setMessages((prev) => {
          const next = prev.map((m) =>
            m.id === messageId ? (data.message as DirectMessageDTO) : m
          );
          if (selectedFriendId) {
            const cached = threadCacheRef.current.get(selectedFriendId);
            if (cached) {
              threadCacheRef.current.set(selectedFriendId, { ...cached, messages: next });
            }
          }
          return next;
        });
      }
    } catch {
      setMessages(prevMessages);
      setError("Network error editing message");
    }
  }

  async function handleDeleteMessage(messageId: string) {
    lastLocalMutationRef.current = Date.now();
    const prevMessages = messages;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, body: "This message was deleted", imageUrl: null, deleted: true }
          : m
      )
    );

    try {
      const res = await fetch(`/api/messages/${messageId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setMessages(prevMessages);
        setError(data.error ?? "Could not delete message");
        return;
      }
      if (data.message) {
        setMessages((prev) => {
          const next = prev.map((m) =>
            m.id === messageId ? (data.message as DirectMessageDTO) : m
          );
          if (selectedFriendId) {
            const cached = threadCacheRef.current.get(selectedFriendId);
            if (cached) {
              threadCacheRef.current.set(selectedFriendId, { ...cached, messages: next });
            }
          }
          return next;
        });
      }
    } catch {
      setMessages(prevMessages);
      setError("Network error deleting message");
    }
  }

  const filteredFriends = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return friends.filter((f) => {
      if (filterMode === "unread" && f.unreadCount === 0) return false;
      if (filterMode === "friends" && !f.isMutualFriend) return false;
      if (!q) return true;
      return (
        f.displayName.toLowerCase().includes(q) ||
        f.badge.toLowerCase().includes(q) ||
        (f.region?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [friends, filterMode, search]);

  const totalUnread = friends.reduce((s, f) => s + f.unreadCount, 0);

  return (
    <>
      <ImageCropDialog
        file={cropFile}
        title="Crop Message Photo"
        defaultPreset="free"
        onCancel={() => {
          setCropFile(null);
          if (fileInputRef.current) fileInputRef.current.value = "";
        }}
        onConfirm={(croppedFile) => {
          void handleImageUpload(croppedFile);
        }}
      />

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-pitch-700">
              Mutual Friends Messaging
            </p>
            <h1 className="font-display text-3xl font-bold uppercase text-pitch-900">
              Direct Messages
            </h1>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-md border border-pitch-900/15 bg-pitch-50 px-3 py-1.5 text-xs text-pitch-900">
            <ShieldCheck className="h-4 w-4 text-pitch-700" />
            <span>Friends who follow each other can message</span>
          </div>
        </div>

        <Card className="overflow-hidden">
          <div className="grid min-h-[600px] grid-cols-1 lg:grid-cols-12">
            {/* Left Sidebar: Friends & Conversations */}
            <aside
              className={cn(
                "border-b lg:col-span-4 lg:border-b-0 lg:border-r bg-white flex flex-col",
                selectedFriendId ? "hidden lg:flex" : "flex"
              )}
            >
              <div className="space-y-3 border-b p-3.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search friends..."
                    aria-label="Search friends"
                    className="h-9 pl-8 text-xs"
                  />
                </div>
                <div className="flex gap-1.5">
                  {(
                    [
                      { key: "all", label: `All (${friends.length})` },
                      { key: "unread", label: `Unread (${totalUnread})` },
                      { key: "friends", label: "Mutual Friends" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilterMode(tab.key)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors",
                        filterMode === tab.key
                          ? "bg-pitch-900 text-chalk"
                          : "bg-pitch-50 text-pitch-800 hover:bg-pitch-100"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 divide-y overflow-y-auto">
                {followBackCandidates.length > 0 && (
                  <div className="bg-pitch-50/50 p-3 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-pitch-700">
                      Followed You · Follow Back
                    </p>
                    <div className="space-y-2">
                      {followBackCandidates.map((cand) => (
                        <div
                          key={cand.userId}
                          className="flex items-center justify-between gap-2 rounded-md border bg-white px-2.5 py-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {cand.avatarUrl ? (
                              <img
                                src={cand.avatarUrl}
                                alt=""
                                className="h-8 w-8 shrink-0 rounded-md border object-cover object-top"
                              />
                            ) : (
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-pitch-900 text-[10px] font-bold text-volt">
                                {cand.displayName.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-pitch-900">
                                {cand.displayName}
                              </p>
                              <p className="truncate text-[10px] text-muted-foreground">
                                {cand.badge}
                                {cand.region ? ` · ${cand.region}` : ""}
                              </p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={followingCandidateId === cand.userId}
                            onClick={() => void handleFollowBack(cand)}
                            className="h-7 shrink-0 gap-1 px-2 text-[11px]"
                          >
                            <UserPlus className="h-3 w-3" />
                            Follow Back
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {filteredFriends.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted-foreground space-y-2">
                    <Users className="mx-auto h-7 w-7 text-pitch-700/60" />
                    <p>
                      {friends.length === 0
                        ? "You have no mutual friends yet. Follow players or clubs and have them follow you back to unlock DMs."
                        : "No friends match this filter."}
                    </p>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/feed">Discover Players on Feed</Link>
                    </Button>
                  </div>
                ) : (
                  filteredFriends.map((friend) => {
                    const active = friend.friendUserId === selectedFriendId;
                    return (
                      <button
                        key={friend.friendUserId}
                        type="button"
                        onClick={() => void selectFriend(friend.friendUserId)}
                        className={cn(
                          "flex w-full items-start gap-3 p-3.5 text-left transition-colors hover:bg-pitch-50/70",
                          active && "bg-pitch-50 border-l-4 border-l-pitch-800"
                        )}
                      >
                        {friend.avatarUrl ? (
                          <img
                            src={friend.avatarUrl}
                            alt=""
                            className="h-10 w-10 shrink-0 rounded-lg border object-cover object-top"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-pitch-900 text-xs font-bold text-volt">
                            {friend.displayName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-semibold text-sm text-pitch-900">
                              {friend.displayName}
                            </span>
                            {friend.lastMessageAt && (
                              <span className="shrink-0 text-[10px] text-muted-foreground">
                                {formatDateShort(friend.lastMessageAt)}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <p className="truncate text-xs text-muted-foreground">
                              {friend.lastMessagePreview ??
                                `${friend.badge}${friend.region ? ` · ${friend.region}` : ""}`}
                            </p>
                            {friend.unreadCount > 0 && (
                              <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-volt px-1.5 text-[10px] font-bold text-volt-dark">
                                {friend.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Right Pane: Active Conversation */}
            <section
              className={cn(
                "lg:col-span-8 flex flex-col bg-chalk/40",
                selectedFriendId ? "flex" : "hidden lg:flex"
              )}
            >
              {!activeFriend ? (
                <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-sm text-muted-foreground space-y-2">
                  <MessageSquare className="h-10 w-10 text-pitch-700/50" />
                  <p className="font-semibold text-pitch-900">
                    Select a friend to start chatting
                  </p>
                  <p className="max-w-sm text-xs">
                    When you and another player or club follow each other, they appear in your friends list automatically.
                  </p>
                </div>
              ) : (
                <>
                  {/* Thread Header */}
                  <div className="flex items-center justify-between gap-3 border-b bg-white px-4 py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Back to friends list"
                        onClick={() => setSelectedFriendId(null)}
                        className="lg:hidden h-8 w-8"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </Button>
                      {activeFriend.avatarUrl && (
                        <img
                          src={activeFriend.avatarUrl}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-lg border object-cover object-top"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {activeFriend.href ? (
                            <Link
                              href={activeFriend.href}
                              className="truncate font-display text-lg font-bold text-pitch-900 hover:underline"
                            >
                              {activeFriend.displayName}
                            </Link>
                          ) : (
                            <span className="truncate font-display text-lg font-bold text-pitch-900">
                              {activeFriend.displayName}
                            </span>
                          )}
                          <Badge variant="secondary" className="text-[10px]">
                            {activeFriend.badge}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {canSend
                            ? "Friends · Mutual Follow"
                            : "Read-only · Follow each other again to send messages"}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Messages Feed */}
                  <div className="flex-1 space-y-3 overflow-y-auto p-4 max-h-[460px]">
                    {loadingThread ? (
                      <p className="py-8 text-center text-xs text-muted-foreground">
                        Loading messages...
                      </p>
                    ) : messages.length === 0 ? (
                      <p className="py-10 text-center text-xs text-muted-foreground">
                        No messages yet. Say hello to {activeFriend.displayName}!
                      </p>
                    ) : (
                      messages.map((msg, idx) => {
                        const prev = idx > 0 ? messages[idx - 1] : null;
                        const day = formatDateShort(msg.createdAt);
                        const showDay = !prev || formatDateShort(prev.createdAt) !== day;
                        const isTemp = msg.id.startsWith("temp-");

                        return (
                          <React.Fragment key={msg.id}>
                            {showDay && (
                              <div className="my-2 flex justify-center">
                                <span className="rounded-full bg-white px-3 py-0.5 text-[10px] font-semibold text-muted-foreground border">
                                  {day}
                                </span>
                              </div>
                            )}

                            <div
                              className={cn(
                                "flex flex-col gap-1",
                                msg.isMine ? "items-end" : "items-start"
                              )}
                            >
                              <div
                                className={cn(
                                  "max-w-[85%] sm:max-w-[75%] rounded-xl px-3.5 py-2.5 text-sm shadow-sm space-y-1.5",
                                  msg.deleted
                                    ? "border bg-white/70 italic text-muted-foreground"
                                    : msg.isMine
                                      ? "bg-pitch-900 text-chalk"
                                      : "border bg-white text-foreground"
                                )}
                              >
                                {msg.replyTo && (
                                  <div
                                    className={cn(
                                      "rounded border-l-2 px-2 py-1 text-[11px]",
                                      msg.isMine
                                        ? "border-volt bg-pitch-800/70 text-chalk/80"
                                        : "border-pitch-700 bg-pitch-50 text-muted-foreground"
                                    )}
                                  >
                                    <span className="font-semibold">
                                      {msg.replyTo.senderId === viewerId
                                        ? "You"
                                        : activeFriend.displayName}
                                      :
                                    </span>{" "}
                                    <span className="line-clamp-1">{msg.replyTo.body}</span>
                                  </div>
                                )}

                                {editingId === msg.id ? (
                                  <div className="space-y-2">
                                    <Textarea
                                      value={editDraft}
                                      onChange={(e) => setEditDraft(e.target.value)}
                                      className="min-h-[60px] bg-white text-xs text-foreground"
                                    />
                                    <div className="flex justify-end gap-1.5">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => setEditingId(null)}
                                        className="h-6 px-2 text-[11px] text-chalk"
                                      >
                                        Cancel
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="accent"
                                        onClick={() => void handleSaveEdit(msg.id)}
                                        className="h-6 px-2 text-[11px]"
                                      >
                                        Save
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    {msg.imageUrl && (
                                      <ZoomableImage
                                        src={msg.imageUrl}
                                        alt="Message attachment"
                                        className="block h-auto w-auto max-h-72 max-w-full rounded-md border"
                                      />
                                    )}
                                    {msg.body && (
                                      <p className="whitespace-pre-line leading-relaxed">
                                        {msg.body}
                                      </p>
                                    )}
                                  </>
                                )}

                                <div
                                  className={cn(
                                    "flex items-center justify-end gap-1.5 text-[10px]",
                                    msg.isMine && !msg.deleted
                                      ? "text-chalk/70"
                                      : "text-muted-foreground"
                                  )}
                                >
                                  {msg.editedAt && !msg.deleted && <span>Edited</span>}
                                  <span>{isTemp ? "Sending..." : formatMsgTime(msg.createdAt)}</span>
                                  {msg.isMine && !msg.deleted && !isTemp && (
                                    msg.readAt ? (
                                      <CheckCheck
                                        className="h-3.5 w-3.5 text-volt"
                                        aria-label="Read"
                                      />
                                    ) : (
                                      <Check className="h-3.5 w-3.5" aria-label="Sent" />
                                    )
                                  )}
                                </div>
                              </div>

                              {!msg.deleted && !isTemp && editingId !== msg.id && (
                                <div className="flex items-center gap-1 px-1">
                                  {canSend && (
                                    <button
                                      type="button"
                                      onClick={() => setReplyTo(msg)}
                                      className="inline-flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground hover:text-pitch-900"
                                    >
                                      <Reply className="h-3 w-3" />
                                      Reply
                                    </button>
                                  )}
                                  {msg.isMine && msg.body && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingId(msg.id);
                                        setEditDraft(msg.body);
                                      }}
                                      className="inline-flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground hover:text-pitch-900"
                                    >
                                      <Pencil className="h-3 w-3" />
                                      Edit
                                    </button>
                                  )}
                                  {msg.isMine && (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteMessage(msg.id)}
                                      className="inline-flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground hover:text-destructive"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                      Delete
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </React.Fragment>
                        );
                      })
                    )}
                    <div ref={bottomRef} />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="mx-4 mb-2 rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-900"
                    >
                      {error}
                    </div>
                  )}

                  {/* Message Composer */}
                  {canSend ? (
                    <form onSubmit={handleSendMessage} className="border-t bg-white p-3 space-y-2">
                      {replyTo && (
                        <div className="flex items-center justify-between gap-2 rounded-md border bg-pitch-50 px-3 py-1.5 text-xs">
                          <div className="min-w-0 truncate">
                            <span className="font-semibold text-pitch-900">
                              Replying to{" "}
                              {replyTo.isMine ? "yourself" : activeFriend.displayName}:
                            </span>{" "}
                            <span className="text-muted-foreground">{replyTo.body}</span>
                          </div>
                          <button
                            type="button"
                            aria-label="Cancel reply"
                            onClick={() => setReplyTo(null)}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      {imageUrl && (
                        <div className="flex items-start gap-2">
                          <img
                            src={imageUrl}
                            alt="Attached message photo"
                            className="block h-auto w-auto max-h-32 max-w-full rounded border"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setImageUrl("")}
                            className="h-7 px-2 text-xs"
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}

                      <div className="flex items-end gap-2">
                        <label
                          htmlFor="dm-image"
                          aria-label="Attach photo to message"
                          className="cursor-pointer inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-white text-pitch-800 hover:bg-pitch-50"
                        >
                          <ImagePlus className="h-4 w-4" />
                        </label>
                        <input
                          ref={fileInputRef}
                          id="dm-image"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              setError(null);
                              setCropFile(f);
                            }
                          }}
                        />
                        <Textarea
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              void handleSendMessage();
                            }
                          }}
                          placeholder={`Message ${activeFriend.displayName}...`}
                          aria-label="Message text"
                          rows={1}
                          className="min-h-[40px] max-h-32 resize-none text-sm"
                        />
                        <Button
                          type="submit"
                          variant="accent"
                          disabled={uploadingImage || (!draft.trim() && !imageUrl)}
                          className="h-10 shrink-0 gap-1.5"
                        >
                          <Send className="h-4 w-4" />
                          <span className="hidden sm:inline">Send</span>
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div className="border-t bg-amber-50 px-4 py-3 text-xs text-amber-950">
                      Messaging is locked because you and {activeFriend.displayName} do not currently follow each other.
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        </Card>
      </div>
    </>
  );
}
