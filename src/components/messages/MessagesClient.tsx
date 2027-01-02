"use client";

import * as React from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Eraser,
  Forward,
  ImagePlus,
  MailOpen,
  MessageSquare,
  MoreVertical,
  Pencil,
  Pin,
  PinOff,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Star,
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
import { PushNotificationBanner } from "@/components/shared/PushNotificationBanner";
import { ZoomableImage } from "@/components/shared/ZoomableImage";
import { ForwardMessageDialog } from "@/components/messages/ForwardMessageDialog";
import { ThreadInfoDrawer } from "@/components/messages/ThreadInfoDrawer";
import { uploadImageFile } from "@/lib/upload-client";
import { cn, formatDateShort } from "@/lib/utils";
import {
  ALLOWED_DM_REACTION_EMOJIS,
  sortDmConversationsForDirectory,
  type DirectMessageDTO,
  type FollowBackCandidate,
  type FriendConversationSummary,
  type StarredMessageItem,
} from "@/lib/direct-messages-shared";

type FilterMode = "all" | "unread" | "starred" | "archived";
type ChatPreferenceAction =
  | "pin"
  | "unpin"
  | "archive"
  | "unarchive"
  | "mute"
  | "unmute"
  | "mark_unread"
  | "mark_read"
  | "clear";

function formatMsgTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function renderMessageTextWithSafeLinks(text: string, isMine: boolean) {
  const urlRegex = /(https:\/\/[^\s<>"{}|\\^`[\]]+)/gi;
  const parts = text.split(urlRegex);
  return parts.map((part, idx) => {
    if (/^https:\/\/[^\s<>"{}|\\^`[\]]+$/i.test(part)) {
      const cleaned = part.replace(/[.,!?;:)\]]+$/, "");
      const trailing = part.slice(cleaned.length);
      return (
        <React.Fragment key={idx}>
          <a
            href={cleaned}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "underline break-all",
              isMine ? "text-volt hover:text-volt/85" : "text-pitch-800 hover:text-pitch-900"
            )}
          >
            {cleaned}
          </a>
          {trailing}
        </React.Fragment>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MessagesClient({
  viewerId,
  initialFriends,
  initialFollowBackCandidates = [],
  initialSelectedFriendId,
  initialAutoOpenThread = false,
  initialMessages,
  initialHasMoreOlder = false,
  initialCanSend,
  initialClearedUnread = 0,
}: {
  viewerId: string;
  initialFriends: FriendConversationSummary[];
  initialFollowBackCandidates?: FollowBackCandidate[];
  initialSelectedFriendId: string | null;
  initialAutoOpenThread?: boolean;
  initialMessages: DirectMessageDTO[];
  initialHasMoreOlder?: boolean;
  initialCanSend: boolean;
  initialClearedUnread?: number;
}) {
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
  const [mobileChatOpen, setMobileChatOpen] = React.useState(
    initialAutoOpenThread && Boolean(initialSelectedFriendId)
  );
  const [messages, setMessages] = React.useState<DirectMessageDTO[]>(initialMessages);
  const [hasMoreOlder, setHasMoreOlder] = React.useState(initialHasMoreOlder);
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const [canSend, setCanSend] = React.useState(initialCanSend);
  const [loadingThread, setLoadingThread] = React.useState(false);

  const threadCacheRef = React.useRef<
    Map<
      string,
      {
        conversationId: string | null;
        canSend: boolean;
        hasMoreOlder: boolean;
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
        hasMoreOlder: initialHasMoreOlder,
        messages: initialMessages,
      });
    }
    if (initialClearedUnread > 0) {
      window.dispatchEvent(
        new CustomEvent("touchline:dm-read", {
          detail: { clearedCount: initialClearedUnread },
        })
      );
    }
    // Seed initial thread cache once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [search, setSearch] = React.useState("");
  const [filterMode, setFilterMode] = React.useState<FilterMode>("all");
  const [starredGlobal, setStarredGlobal] = React.useState<StarredMessageItem[]>([]);
  const [loadingStarredGlobal, setLoadingStarredGlobal] = React.useState(false);

  const [draft, setDraft] = React.useState("");
  const [imageUrl, setImageUrl] = React.useState("");
  const [cropFile, setCropFile] = React.useState<File | null>(null);
  const [uploadingImage, setUploadingImage] = React.useState(false);
  const [replyTo, setReplyTo] = React.useState<DirectMessageDTO | null>(null);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editDraft, setEditDraft] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  // WhatsApp UI controls
  const [threadSearchOpen, setThreadSearchOpen] = React.useState(false);
  const [threadSearchQuery, setThreadSearchQuery] = React.useState("");
  const [infoDrawerTab, setInfoDrawerTab] = React.useState<
    "starred" | "media" | "links" | null
  >(null);
  const [headerMenuOpen, setHeaderMenuOpen] = React.useState(false);
  const [sidebarMenuFriendId, setSidebarMenuFriendId] = React.useState<string | null>(null);
  const [confirmClearFriendId, setConfirmClearFriendId] = React.useState<string | null>(null);
  const [activeMenuMsgId, setActiveMenuMsgId] = React.useState<string | null>(null);
  const [forwardTargetMsg, setForwardTargetMsg] = React.useState<DirectMessageDTO | null>(null);
  const [copiedMsgId, setCopiedMsgId] = React.useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = React.useState<string | null>(null);
  const [pinnedBannerIndex, setPinnedBannerIndex] = React.useState(0);
  const [showScrollBottom, setShowScrollBottom] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const messagesScrollRef = React.useRef<HTMLDivElement>(null);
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
      setMobileChatOpen(initialAutoOpenThread && Boolean(initialSelectedFriendId));
      setMessages(initialMessages);
      setHasMoreOlder(initialHasMoreOlder);
      setCanSend(initialCanSend);
      setReplyTo(null);
      setEditingId(null);
      setError(null);
      setInfoDrawerTab(null);
      setThreadSearchOpen(false);
      setThreadSearchQuery("");
      threadCacheRef.current.clear();
      if (initialSelectedFriendId) {
        threadCacheRef.current.set(initialSelectedFriendId, {
          conversationId:
            initialFriends.find((f) => f.friendUserId === initialSelectedFriendId)
              ?.conversationId ?? null,
          canSend: initialCanSend,
          hasMoreOlder: initialHasMoreOlder,
          messages: initialMessages,
        });
      }
    }
  }, [
    viewerId,
    initialFriends,
    initialFollowBackCandidates,
    initialSelectedFriendId,
    initialAutoOpenThread,
    initialMessages,
    initialHasMoreOlder,
    initialCanSend,
  ]);

  const activeFriend = React.useMemo(
    () => friends.find((f) => f.friendUserId === selectedFriendId) ?? null,
    [friends, selectedFriendId]
  );

  React.useEffect(() => {
    if (!activeMenuMsgId && !headerMenuOpen && !sidebarMenuFriendId) return;
    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-dm-popover]")) return;
      setActiveMenuMsgId(null);
      setHeaderMenuOpen(false);
      setSidebarMenuFriendId(null);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setActiveMenuMsgId(null);
        setHeaderMenuOpen(false);
        setSidebarMenuFriendId(null);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeMenuMsgId, headerMenuOpen, sidebarMenuFriendId]);

  const unreadMapRef = React.useRef<Map<string, number>>(new Map());
  React.useEffect(() => {
    unreadMapRef.current = new Map(friends.map((f) => [f.friendUserId, f.unreadCount]));
  }, [friends]);

  const shouldAutoScrollRef = React.useRef(true);
  React.useEffect(() => {
    if (!shouldAutoScrollRef.current) return;
    const container = messagesScrollRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages.length, selectedFriendId, mobileChatOpen]);

  const pinnedMessages = React.useMemo(
    () =>
      messages
        .filter((m) => !m.deleted && Boolean(m.pinnedAt))
        .sort((a, b) => (b.pinnedAt ?? "").localeCompare(a.pinnedAt ?? "")),
    [messages]
  );

  React.useEffect(() => {
    if (pinnedBannerIndex >= pinnedMessages.length) {
      setPinnedBannerIndex(0);
    }
  }, [pinnedBannerIndex, pinnedMessages.length]);

  const scrollToMessage = React.useCallback((messageId: string) => {
    const container = messagesScrollRef.current;
    const el = document.getElementById(`dm-msg-${messageId}`);
    if (!container || !el) return;
    const containerRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const targetTop =
      container.scrollTop +
      (elRect.top - containerRect.top) -
      container.clientHeight / 2 +
      elRect.height / 2;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
    setHighlightedMsgId(messageId);
    window.setTimeout(() => {
      setHighlightedMsgId((cur) => (cur === messageId ? null : cur));
    }, 1800);
  }, []);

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
        const loadedMore = Boolean(data.hasMoreOlder);
        const loadedConvId =
          typeof data.conversationId === "string" ? data.conversationId : null;
        const meta = data.threadMeta as
          | {
              pinnedAt?: string | null;
              archivedAt?: string | null;
              muted?: boolean;
              markedUnread?: boolean;
              clearedAt?: string | null;
            }
          | undefined;

        threadCacheRef.current.set(friendUserId, {
          conversationId: loadedConvId,
          canSend: loadedCanSend,
          hasMoreOlder: loadedMore,
          messages: loadedMessages,
        });

        setMessages(loadedMessages);
        setHasMoreOlder(loadedMore);
        if (typeof data.canSend === "boolean") {
          setCanSend(data.canSend);
        }
        const serverCleared =
          typeof data.clearedUnreadCount === "number" ? data.clearedUnreadCount : 0;
        const clearedFromFriend =
          serverCleared > 0 ? serverCleared : (unreadMapRef.current.get(friendUserId) ?? 0);

        setFriends((prev) =>
          sortDmConversationsForDirectory(
            prev.map((f) =>
              f.friendUserId === friendUserId
                ? {
                    ...f,
                    unreadCount: 0,
                    markedUnread: false,
                    conversationId: loadedConvId ?? f.conversationId,
                    ...(meta
                      ? {
                          pinnedAt: meta.pinnedAt ?? f.pinnedAt,
                          archivedAt: meta.archivedAt ?? f.archivedAt,
                          muted: typeof meta.muted === "boolean" ? meta.muted : f.muted,
                          clearedAt: meta.clearedAt ?? f.clearedAt,
                        }
                      : {}),
                  }
                : f
            )
          )
        );
        if (clearedFromFriend > 0) {
          window.dispatchEvent(
            new CustomEvent("touchline:dm-read", {
              detail: { clearedCount: clearedFromFriend },
            })
          );
        }
      } catch {
        if (!silent) setError("Network error loading messages");
      } finally {
        if (!silent) setLoadingThread(false);
      }
    },
    [viewerId]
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
      // Ignore background refresh error
    }
  }, []);

  const loadGlobalStarred = React.useCallback(async () => {
    setLoadingStarredGlobal(true);
    try {
      const res = await fetch("/api/messages/starred", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { starred?: StarredMessageItem[] };
      if (Array.isArray(data.starred)) {
        setStarredGlobal(data.starred);
      }
    } finally {
      setLoadingStarredGlobal(false);
    }
  }, []);

  // Fast, low-overhead sync: refresh active thread + directory only when tab is visible
  React.useEffect(() => {
    let cancelled = false;
    let timeoutId: number | undefined;
    let inFlight = false;
    let cycle = 0;

    async function tick() {
      if (cancelled) return;
      if (!inFlight && document.visibilityState === "visible") {
        inFlight = true;
        cycle += 1;
        try {
          await loadThread(selectedFriendId ?? "", true);
          // Refresh directory every other tick when a thread is already open to cut DB calls in half
          if (!selectedFriendId || cycle % 2 === 0) {
            await refreshDirectory();
          }
        } finally {
          inFlight = false;
        }
      }
      if (!cancelled) {
        timeoutId = window.setTimeout(() => {
          void tick();
        }, 5500);
      }
    }

    timeoutId = window.setTimeout(() => {
      void tick();
    }, 5500);

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [selectedFriendId, loadThread, refreshDirectory]);

  async function selectFriend(friendUserId: string) {
    shouldAutoScrollRef.current = true;
    setSelectedFriendId(friendUserId);
    setMobileChatOpen(true);
    setReplyTo(null);
    setEditingId(null);
    setError(null);
    setHeaderMenuOpen(false);
    setSidebarMenuFriendId(null);
    setActiveMenuMsgId(null);
    setThreadSearchOpen(false);
    setThreadSearchQuery("");
    setInfoDrawerTab(null);

    const cached = threadCacheRef.current.get(friendUserId);
    if (cached) {
      setMessages(cached.messages);
      setCanSend(cached.canSend);
      setHasMoreOlder(cached.hasMoreOlder);
      setLoadingThread(false);
      void loadThread(friendUserId, true);
      return;
    }

    setMessages([]);
    setHasMoreOlder(false);
    await loadThread(friendUserId);
  }

  async function handleLoadOlder() {
    if (!selectedFriendId || loadingOlder || messages.length === 0) return;
    const oldestIso = messages[0]?.createdAt;
    if (!oldestIso) return;
    shouldAutoScrollRef.current = false;
    setLoadingOlder(true);
    try {
      const res = await fetch(
        `/api/messages/with/${selectedFriendId}?before=${encodeURIComponent(oldestIso)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      const older = Array.isArray(data.messages)
        ? (data.messages as DirectMessageDTO[])
        : [];
      setHasMoreOlder(Boolean(data.hasMoreOlder));
      if (older.length > 0) {
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const merged = [...older.filter((m) => !existingIds.has(m.id)), ...prev];
          const cached = threadCacheRef.current.get(selectedFriendId);
          if (cached) {
            threadCacheRef.current.set(selectedFriendId, {
              ...cached,
              hasMoreOlder: Boolean(data.hasMoreOlder),
              messages: merged,
            });
          }
          return merged;
        });
      }
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleChatPreference(friendUserId: string, action: ChatPreferenceAction) {
    lastLocalMutationRef.current = Date.now();
    setHeaderMenuOpen(false);
    setSidebarMenuFriendId(null);
    setConfirmClearFriendId(null);
    setError(null);

    const prevFriends = friends;
    const prevMessages = messages;
    const nowIso = new Date().toISOString();

    setFriends((prev) =>
      sortDmConversationsForDirectory(
        prev.map((f) => {
          if (f.friendUserId !== friendUserId) return f;
          switch (action) {
            case "pin":
              return { ...f, pinnedAt: nowIso };
            case "unpin":
              return { ...f, pinnedAt: null };
            case "archive":
              return { ...f, archivedAt: nowIso, pinnedAt: null };
            case "unarchive":
              return { ...f, archivedAt: null };
            case "mute":
              return { ...f, muted: true };
            case "unmute":
              return { ...f, muted: false };
            case "mark_unread":
              return { ...f, markedUnread: true };
            case "mark_read":
              return { ...f, markedUnread: false, unreadCount: 0 };
            case "clear":
              return {
                ...f,
                clearedAt: nowIso,
                lastMessagePreview: null,
                lastMessageAt: null,
                unreadCount: 0,
                markedUnread: false,
              };
          }
        })
      )
    );

    if (action === "clear") {
      if (selectedFriendId === friendUserId) {
        setMessages((prev) =>
          prev.filter((m) => !m.deleted && (m.starred || Boolean(m.pinnedAt)))
        );
        setHasMoreOlder(false);
      }
      threadCacheRef.current.delete(friendUserId);
    }

    try {
      const res = await fetch(`/api/messages/with/${friendUserId}/preferences`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setFriends(prevFriends);
        if (action === "clear" && selectedFriendId === friendUserId) {
          setMessages(prevMessages);
        }
        setError(data.error ?? "Failed to update chat settings");
        return;
      }
      if (action === "mark_read" || action === "clear") {
        window.dispatchEvent(
          new CustomEvent("touchline:dm-read", { detail: { clearedCount: 1 } })
        );
      }
    } catch {
      setFriends(prevFriends);
      if (action === "clear" && selectedFriendId === friendUserId) {
        setMessages(prevMessages);
      }
      setError("Network error updating chat settings");
    }
  }

  async function handleMessageAction(
    messageId: string,
    payload: {
      action: "star" | "unstar" | "pin" | "unpin" | "react" | "delete_for_me";
      emoji?: (typeof ALLOWED_DM_REACTION_EMOJIS)[number];
    }
  ) {
    lastLocalMutationRef.current = Date.now();
    setActiveMenuMsgId(null);
    setError(null);

    const prevMessages = messages;
    const nowIso = new Date().toISOString();

    setMessages((prev) => {
      let next: DirectMessageDTO[];
      if (payload.action === "delete_for_me") {
        next = prev.filter((m) => m.id !== messageId);
      } else {
        next = prev.map((m) => {
          if (m.id !== messageId) return m;
          if (payload.action === "star") return { ...m, starred: true };
          if (payload.action === "unstar") return { ...m, starred: false };
          if (payload.action === "pin") {
            return { ...m, pinnedAt: nowIso, pinnedByUserId: viewerId };
          }
          if (payload.action === "unpin") {
            return { ...m, pinnedAt: null, pinnedByUserId: null };
          }
          if (payload.action === "react" && payload.emoji) {
            const emoji = payload.emoji;
            const currentMine = m.reactions.find((r) => r.reactedByMe);
            let nextReactions = m.reactions
              .map((r) => {
                if (!r.reactedByMe) return r;
                return { ...r, count: r.count - 1, reactedByMe: false };
              })
              .filter((r) => r.count > 0);
            if (!currentMine || currentMine.emoji !== emoji) {
              const targetIdx = nextReactions.findIndex((r) => r.emoji === emoji);
              if (targetIdx >= 0) {
                const target = nextReactions[targetIdx]!;
                nextReactions[targetIdx] = {
                  ...target,
                  count: target.count + 1,
                  reactedByMe: true,
                };
              } else {
                nextReactions = [
                  ...nextReactions,
                  { emoji, count: 1, reactedByMe: true },
                ];
              }
            }
            return { ...m, reactions: nextReactions };
          }
          return m;
        });
      }

      if (selectedFriendId) {
        const cached = threadCacheRef.current.get(selectedFriendId);
        if (cached) {
          threadCacheRef.current.set(selectedFriendId, { ...cached, messages: next });
        }
      }
      return next;
    });

    try {
      const res = await fetch(`/api/messages/${messageId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages(prevMessages);
        setError(data.error ?? "Action failed");
        return;
      }

      if (payload.action === "react" && Array.isArray(data.reactions)) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, reactions: data.reactions } : m
          )
        );
      }
      if (payload.action === "pin" && selectedFriendId) {
        // Sync if an older pinned message was displaced past the 3-pin cap
        void loadThread(selectedFriendId, true);
      }
      if (filterMode === "starred") {
        void loadGlobalStarred();
      }
    } catch {
      setMessages(prevMessages);
      setError("Network error updating message");
    }
  }

  async function handleForwardMessage(targetUserIds: string[]): Promise<boolean> {
    if (!forwardTargetMsg) return false;
    try {
      const res = await fetch(`/api/messages/${forwardTargetMsg.id}/forward`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserIds }),
      });
      if (!res.ok) return false;
      void refreshDirectory();
      if (selectedFriendId && targetUserIds.includes(selectedFriendId)) {
        void loadThread(selectedFriendId, true);
      }
      return true;
    } catch {
      return false;
    }
  }

  async function handleCopyMessage(msg: DirectMessageDTO) {
    const textToCopy = msg.body || msg.imageUrl || "";
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedMsgId(msg.id);
      setActiveMenuMsgId(null);
      window.setTimeout(() => {
        setCopiedMsgId((cur) => (cur === msg.id ? null : cur));
      }, 1500);
    } catch {
      // Clipboard blocked
    }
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
      pinnedAt: null,
      archivedAt: null,
      muted: false,
      markedUnread: false,
      clearedAt: null,
    };

    setFollowBackCandidates((prev) =>
      prev.filter((c) => c.userId !== candidate.userId)
    );
    setFriends((prev) =>
      prev.some((f) => f.friendUserId === candidate.userId)
        ? prev
        : sortDmConversationsForDirectory([optimisticFriend, ...prev])
    );
    setSelectedFriendId(candidate.userId);
    setMobileChatOpen(true);
    setMessages([]);
    setHasMoreOlder(false);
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

    shouldAutoScrollRef.current = true;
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
      forwarded: false,
      pinnedAt: null,
      pinnedByUserId: null,
      starred: false,
      reactions: [],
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
      sortDmConversationsForDirectory(
        prev.map((f) =>
          f.friendUserId === targetFriendId
            ? {
                ...f,
                archivedAt: null,
                markedUnread: false,
                lastMessagePreview: text || "Sent a photo",
                lastMessageAt: optimistic.createdAt,
              }
            : f
        )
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
          hasMoreOlder,
          messages: next,
        });
        return next;
      });
      setFriends((prev) =>
        sortDmConversationsForDirectory(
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

  async function handleDeleteMessageForEveryone(messageId: string) {
    lastLocalMutationRef.current = Date.now();
    const prevMessages = messages;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              body: "This message was deleted",
              imageUrl: null,
              deleted: true,
              pinnedAt: null,
              pinnedByUserId: null,
              starred: false,
              reactions: [],
            }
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

  const archivedCount = React.useMemo(
    () => friends.filter((f) => Boolean(f.archivedAt)).length,
    [friends]
  );

  const activeChatsCount = friends.length - archivedCount;
  const totalUnread = React.useMemo(
    () =>
      friends.reduce(
        (s, f) =>
          s + (f.archivedAt ? 0 : f.unreadCount > 0 ? f.unreadCount : f.markedUnread ? 1 : 0),
        0
      ),
    [friends]
  );

  const filteredFriends = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return friends.filter((f) => {
      if (filterMode === "archived") {
        if (!f.archivedAt) return false;
      } else if (filterMode === "unread") {
        if (f.archivedAt || (f.unreadCount === 0 && !f.markedUnread)) return false;
      } else {
        if (f.archivedAt) return false;
      }

      if (!q) return true;
      return (
        f.displayName.toLowerCase().includes(q) ||
        f.badge.toLowerCase().includes(q) ||
        (f.region?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [friends, filterMode, search]);

  const visibleMessages = React.useMemo(() => {
    const q = threadSearchQuery.trim().toLowerCase();
    if (!threadSearchOpen || !q) return messages;
    return messages.filter(
      (m) => !m.deleted && m.body.toLowerCase().includes(q)
    );
  }, [messages, threadSearchOpen, threadSearchQuery]);

  const currentPinnedMsg =
    pinnedMessages[pinnedBannerIndex] ?? pinnedMessages[0] ?? null;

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

      <ForwardMessageDialog
        key={forwardTargetMsg?.id ?? "none"}
        message={forwardTargetMsg}
        friends={friends}
        onClose={() => setForwardTargetMsg(null)}
        onForwarded={handleForwardMessage}
      />

      <div
        data-dm-shell="true"
        className={cn(
          "mx-auto w-full max-w-6xl flex-1 min-h-0 flex flex-col lg:flex-none",
          mobileChatOpen
            ? "px-0 py-0 lg:px-6 lg:py-6 lg:space-y-4"
            : "px-0 py-0 lg:px-6 lg:py-6 lg:space-y-4"
        )}
      >
        <div
          className={cn(
            "flex-wrap items-center justify-between gap-2 px-3.5 pt-3 pb-2 lg:px-0 lg:pt-0 lg:pb-0 shrink-0",
            mobileChatOpen ? "hidden lg:flex" : "flex"
          )}
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-pitch-700 sm:text-xs">
              Mutual Friends Messaging
            </p>
            <h1 className="font-display text-2xl font-bold uppercase text-pitch-900 sm:text-3xl">
              Direct Messages
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <PushNotificationBanner variant="compact" />
            <div className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-pitch-900/15 bg-pitch-50 px-3 py-1.5 text-xs text-pitch-900">
              <ShieldCheck className="h-4 w-4 text-pitch-700" />
              <span>Friends who follow each other can message</span>
            </div>
          </div>
        </div>

        <Card className="overflow-hidden flex-1 min-h-0 flex flex-col rounded-none border-x-0 border-b-0 lg:flex-none lg:rounded-lg lg:border">
          <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 h-full lg:h-[680px]">
            {/* Left Sidebar: Friends, Pin/Archive/Unread/Starred Tabs */}
            <aside
              className={cn(
                "border-b lg:col-span-4 lg:border-b-0 lg:border-r bg-white flex flex-col min-h-0",
                mobileChatOpen ? "hidden lg:flex" : "flex"
              )}
            >
              <div className="space-y-3 border-b p-3.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search chats..."
                    aria-label="Search chats"
                    className="h-9 pl-8 text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: "all", label: `Chats (${activeChatsCount})` },
                      { key: "unread", label: `Unread (${totalUnread})` },
                      { key: "starred", label: "Starred" },
                      { key: "archived", label: `Archived (${archivedCount})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setFilterMode(tab.key);
                        if (tab.key === "starred") {
                          void loadGlobalStarred();
                        }
                      }}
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
                {filterMode === "starred" ? (
                  <div className="p-3 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-pitch-700">
                      Starred Messages Across Chats
                    </p>
                    {loadingStarredGlobal ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        Loading starred messages...
                      </p>
                    ) : starredGlobal.length === 0 ? (
                      <p className="py-8 text-center text-xs text-muted-foreground">
                        No starred messages yet. Tap the star button on any message to save it here.
                      </p>
                    ) : (
                      starredGlobal.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setFilterMode("all");
                            void selectFriend(item.peerUserId).then(() => {
                              window.setTimeout(() => scrollToMessage(item.id), 150);
                            });
                          }}
                          className="w-full rounded-md border bg-pitch-50/40 p-2.5 text-left text-xs hover:bg-pitch-50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-pitch-900 truncate">
                              {item.peerDisplayName}
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {formatDateShort(item.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-muted-foreground">
                            {item.isMine ? "You: " : ""}
                            {item.body || "Photo attachment"}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                ) : (
                  <>
                    {filterMode === "all" && followBackCandidates.length > 0 && (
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
                            : filterMode === "archived"
                              ? "No archived chats."
                              : "No chats match this filter."}
                        </p>
                        {friends.length === 0 && (
                          <Button asChild size="sm" variant="outline">
                            <Link href="/feed">Discover Players on Feed</Link>
                          </Button>
                        )}
                      </div>
                    ) : (
                      filteredFriends.map((friend) => {
                        const active = friend.friendUserId === selectedFriendId;
                        const menuOpen = sidebarMenuFriendId === friend.friendUserId;
                        const unreadDisplay =
                          friend.unreadCount > 0 ? friend.unreadCount : friend.markedUnread ? "•" : null;

                        return (
                          <div
                            key={friend.friendUserId}
                            className={cn(
                              "relative group flex items-start gap-2 p-3 transition-colors hover:bg-pitch-50/70",
                              active && "bg-pitch-50 border-l-4 border-l-pitch-800"
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => void selectFriend(friend.friendUserId)}
                              className="flex flex-1 min-w-0 items-start gap-3 text-left"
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
                                  <span className="flex items-center gap-1 truncate font-semibold text-sm text-pitch-900">
                                    <span className="truncate">{friend.displayName}</span>
                                    {friend.pinnedAt && !friend.archivedAt && (
                                      <Pin className="h-3 w-3 shrink-0 text-pitch-700" aria-label="Pinned chat" />
                                    )}
                                    {friend.muted && (
                                      <BellOff className="h-3 w-3 shrink-0 text-muted-foreground" aria-label="Muted chat" />
                                    )}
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
                                  {unreadDisplay !== null && (
                                    <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-volt px-1.5 text-[10px] font-bold text-volt-dark">
                                      {unreadDisplay}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              data-dm-popover
                              aria-label={`Chat options for ${friend.displayName}`}
                              onClick={() =>
                                setSidebarMenuFriendId((cur) =>
                                  cur === friend.friendUserId ? null : friend.friendUserId
                                )
                              }
                              className="mt-0.5 shrink-0 rounded p-1 text-muted-foreground opacity-80 hover:bg-pitch-100 hover:text-pitch-900"
                            >
                              <ChevronDown className="h-4 w-4" />
                            </button>

                            {menuOpen && (
                              <div
                                data-dm-popover
                                className="absolute right-3 top-10 z-30 w-44 rounded-lg border bg-white py-1 shadow-lg text-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleChatPreference(
                                      friend.friendUserId,
                                      friend.pinnedAt ? "unpin" : "pin"
                                    )
                                  }
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-pitch-50"
                                >
                                  {friend.pinnedAt ? (
                                    <PinOff className="h-3.5 w-3.5" />
                                  ) : (
                                    <Pin className="h-3.5 w-3.5" />
                                  )}
                                  {friend.pinnedAt ? "Unpin chat" : "Pin chat"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleChatPreference(
                                      friend.friendUserId,
                                      friend.muted ? "unmute" : "mute"
                                    )
                                  }
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-pitch-50"
                                >
                                  {friend.muted ? (
                                    <Bell className="h-3.5 w-3.5" />
                                  ) : (
                                    <BellOff className="h-3.5 w-3.5" />
                                  )}
                                  {friend.muted ? "Unmute alerts" : "Mute alerts"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleChatPreference(
                                      friend.friendUserId,
                                      friend.unreadCount > 0 || friend.markedUnread
                                        ? "mark_read"
                                        : "mark_unread"
                                    )
                                  }
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-pitch-50"
                                >
                                  <MailOpen className="h-3.5 w-3.5" />
                                  {friend.unreadCount > 0 || friend.markedUnread
                                    ? "Mark as read"
                                    : "Mark as unread"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleChatPreference(
                                      friend.friendUserId,
                                      friend.archivedAt ? "unarchive" : "archive"
                                    )
                                  }
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-pitch-50"
                                >
                                  {friend.archivedAt ? (
                                    <ArchiveRestore className="h-3.5 w-3.5" />
                                  ) : (
                                    <Archive className="h-3.5 w-3.5" />
                                  )}
                                  {friend.archivedAt ? "Unarchive chat" : "Archive chat"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSidebarMenuFriendId(null);
                                    setConfirmClearFriendId(friend.friendUserId);
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-destructive hover:bg-red-50"
                                >
                                  <Eraser className="h-3.5 w-3.5" />
                                  Clear chat
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </>
                )}
              </div>
            </aside>

            {/* Right Pane: Active Conversation */}
            <section
              className={cn(
                "lg:col-span-8 flex flex-col min-h-0 bg-chalk/40 relative",
                mobileChatOpen ? "flex" : "hidden lg:flex"
              )}
            >
              {!activeFriend ? (
                <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-sm text-muted-foreground space-y-2">
                  <MessageSquare className="h-10 w-10 text-pitch-700/50" />
                  <p className="font-semibold text-pitch-900">
                    Select a friend to start chatting
                  </p>
                  <p className="max-w-sm text-xs">
                    Pin chats, star messages, react with emojis, forward updates, search threads, or clear your chat history anytime.
                  </p>
                </div>
              ) : (
                <>
                  {/* Thread Header */}
                  <div className="relative flex items-center justify-between gap-2 border-b bg-white px-2.5 py-2.5 sm:px-4 sm:py-3">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Back to friends list"
                        onClick={() => setMobileChatOpen(false)}
                        className="lg:hidden h-8 w-8 shrink-0"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </Button>
                      {activeFriend.avatarUrl && (
                        <img
                          src={activeFriend.avatarUrl}
                          alt=""
                          className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-lg border object-cover object-top"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {activeFriend.href ? (
                            <Link
                              href={activeFriend.href}
                              className="truncate font-display text-base sm:text-lg font-bold text-pitch-900 hover:underline"
                            >
                              {activeFriend.displayName}
                            </Link>
                          ) : (
                            <span className="truncate font-display text-base sm:text-lg font-bold text-pitch-900">
                              {activeFriend.displayName}
                            </span>
                          )}
                          <Badge variant="secondary" className="hidden sm:inline-flex text-[10px] shrink-0">
                            {activeFriend.badge}
                          </Badge>
                          {activeFriend.muted && (
                            <BellOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Notifications muted" />
                          )}
                        </div>
                        <p className="truncate text-[10px] sm:text-[11px] text-muted-foreground">
                          {canSend
                            ? `${activeFriend.badge} · Mutual Follow`
                            : "Read-only · Follow each other again to send"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                      <Button
                        type="button"
                        variant={threadSearchOpen ? "secondary" : "ghost"}
                        size="icon"
                        aria-label="Search in chat"
                        onClick={() => {
                          setThreadSearchOpen((cur) => !cur);
                          setThreadSearchQuery("");
                        }}
                        className="h-8 w-8"
                      >
                        <Search className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant={infoDrawerTab ? "secondary" : "ghost"}
                        size="icon"
                        aria-label="Starred, media, and links"
                        onClick={() =>
                          setInfoDrawerTab((cur) => (cur ? null : "starred"))
                        }
                        className="h-8 w-8"
                      >
                        <Star className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        data-dm-popover
                        variant="ghost"
                        size="icon"
                        aria-label="Conversation menu"
                        onClick={() => setHeaderMenuOpen((cur) => !cur)}
                        className="h-8 w-8"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </div>

                    {headerMenuOpen && (
                      <div
                        data-dm-popover
                        className="absolute right-4 top-14 z-30 w-48 rounded-lg border bg-white py-1 shadow-lg text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            void handleChatPreference(
                              activeFriend.friendUserId,
                              activeFriend.pinnedAt ? "unpin" : "pin"
                            )
                          }
                          className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-pitch-50"
                        >
                          {activeFriend.pinnedAt ? (
                            <PinOff className="h-3.5 w-3.5" />
                          ) : (
                            <Pin className="h-3.5 w-3.5" />
                          )}
                          {activeFriend.pinnedAt ? "Unpin chat" : "Pin chat"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleChatPreference(
                              activeFriend.friendUserId,
                              activeFriend.muted ? "unmute" : "mute"
                            )
                          }
                          className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-pitch-50"
                        >
                          {activeFriend.muted ? (
                            <Bell className="h-3.5 w-3.5" />
                          ) : (
                            <BellOff className="h-3.5 w-3.5" />
                          )}
                          {activeFriend.muted ? "Unmute notifications" : "Mute notifications"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleChatPreference(
                              activeFriend.friendUserId,
                              "mark_unread"
                            )
                          }
                          className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-pitch-50"
                        >
                          <MailOpen className="h-3.5 w-3.5" />
                          Mark as unread
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleChatPreference(
                              activeFriend.friendUserId,
                              activeFriend.archivedAt ? "unarchive" : "archive"
                            )
                          }
                          className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-pitch-50"
                        >
                          {activeFriend.archivedAt ? (
                            <ArchiveRestore className="h-3.5 w-3.5" />
                          ) : (
                            <Archive className="h-3.5 w-3.5" />
                          )}
                          {activeFriend.archivedAt ? "Unarchive chat" : "Archive chat"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHeaderMenuOpen(false);
                            setConfirmClearFriendId(activeFriend.friendUserId);
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-destructive hover:bg-red-50"
                        >
                          <Eraser className="h-3.5 w-3.5" />
                          Clear chat for me
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Confirmation bar for Clear Chat */}
                  {confirmClearFriendId === activeFriend.friendUserId && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
                      <span>
                        Clear all messages in this chat for your account? ({activeFriend.displayName} keeps their copy.)
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setConfirmClearFriendId(null)}
                          className="h-7 px-2 text-xs"
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() =>
                            void handleChatPreference(activeFriend.friendUserId, "clear")
                          }
                          className="h-7 px-2.5 text-xs"
                        >
                          Clear chat
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* In-chat Search Bar */}
                  {threadSearchOpen && (
                    <div className="flex items-center gap-2 border-b bg-pitch-50/60 px-4 py-2">
                      <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                      <Input
                        value={threadSearchQuery}
                        onChange={(e) => setThreadSearchQuery(e.target.value)}
                        placeholder="Search messages in this chat..."
                        aria-label="Search messages in this chat"
                        className="h-8 bg-white text-xs"
                      />
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {visibleMessages.length} matches
                      </span>
                      <button
                        type="button"
                        aria-label="Close thread search"
                        onClick={() => {
                          setThreadSearchOpen(false);
                          setThreadSearchQuery("");
                        }}
                        className="rounded p-1 text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  {/* Starred / Media / Links Drawer */}
                  <ThreadInfoDrawer
                    openTab={infoDrawerTab}
                    friendName={activeFriend.displayName}
                    messages={messages}
                    onClose={() => setInfoDrawerTab(null)}
                    onJumpToMessage={(msgId) => {
                      setInfoDrawerTab(null);
                      scrollToMessage(msgId);
                    }}
                    onToggleStar={(msgId, nextStar) => {
                      void handleMessageAction(msgId, {
                        action: nextStar ? "star" : "unstar",
                      });
                    }}
                  />

                  {/* Pinned Message Banner (WhatsApp-style) */}
                  {currentPinnedMsg && (
                    <div className="flex items-center justify-between gap-2 border-b bg-pitch-50 px-4 py-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          scrollToMessage(currentPinnedMsg.id);
                          if (pinnedMessages.length > 1) {
                            setPinnedBannerIndex((i) => (i + 1) % pinnedMessages.length);
                          }
                        }}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left"
                      >
                        <Pin className="h-3.5 w-3.5 shrink-0 text-pitch-800" />
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-pitch-900">
                            Pinned{" "}
                            {pinnedMessages.length > 1
                              ? `(${pinnedBannerIndex + 1}/${pinnedMessages.length})`
                              : "Message"}
                            :
                          </span>{" "}
                          <span className="truncate text-muted-foreground">
                            {currentPinnedMsg.body || "Photo attachment"}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label="Unpin message"
                        onClick={() =>
                          void handleMessageAction(currentPinnedMsg.id, {
                            action: "unpin",
                          })
                        }
                        className="shrink-0 rounded p-1 text-muted-foreground hover:bg-pitch-100 hover:text-pitch-900"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Messages Feed */}
                  <div
                    ref={messagesScrollRef}
                    onScroll={() => {
                      const el = messagesScrollRef.current;
                      if (!el) return;
                      const distFromBottom =
                        el.scrollHeight - el.scrollTop - el.clientHeight;
                      setShowScrollBottom(distFromBottom > 180);
                    }}
                    className="flex-1 min-h-0 space-y-3 overflow-y-auto px-3 py-3 sm:p-4"
                  >
                    {hasMoreOlder && !threadSearchQuery && (
                      <div className="flex justify-center">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loadingOlder}
                          onClick={() => void handleLoadOlder()}
                          className="h-7 text-[11px]"
                        >
                          {loadingOlder ? "Loading older..." : "Load earlier messages"}
                        </Button>
                      </div>
                    )}

                    {loadingThread ? (
                      <p className="py-8 text-center text-xs text-muted-foreground">
                        Loading messages...
                      </p>
                    ) : visibleMessages.length === 0 ? (
                      <p className="py-10 text-center text-xs text-muted-foreground">
                        {threadSearchOpen && threadSearchQuery
                          ? "No messages matching your search."
                          : `No messages yet. Say hello to ${activeFriend.displayName}!`}
                      </p>
                    ) : (
                      visibleMessages.map((msg, idx) => {
                        const prev = idx > 0 ? visibleMessages[idx - 1] : null;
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
                              id={`dm-msg-${msg.id}`}
                              className={cn(
                                "group relative flex flex-col gap-1 transition-colors rounded-lg",
                                msg.isMine ? "items-end" : "items-start",
                                highlightedMsgId === msg.id && "bg-volt/20 p-1"
                              )}
                            >
                              <div
                                data-dm-popover
                                onClick={() => {
                                  if (isTemp || editingId === msg.id) return;
                                  setActiveMenuMsgId((cur) =>
                                    cur === msg.id ? null : msg.id
                                  );
                                }}
                                title={
                                  !isTemp && editingId !== msg.id
                                    ? "Click for message options"
                                    : undefined
                                }
                                className={cn(
                                  "relative max-w-[85%] sm:max-w-[75%] rounded-xl px-3.5 py-2.5 text-sm shadow-sm space-y-1.5 transition-shadow",
                                  !isTemp && editingId !== msg.id && "cursor-pointer",
                                  activeMenuMsgId === msg.id && "ring-2 ring-pitch-700/40",
                                  msg.deleted
                                    ? "border bg-white/70 italic text-muted-foreground"
                                    : msg.isMine
                                      ? "bg-pitch-900 text-chalk"
                                      : "border bg-white text-foreground"
                                )}
                              >
                                {!isTemp && editingId !== msg.id && (
                                  <button
                                    type="button"
                                    aria-label="Message options"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveMenuMsgId((cur) =>
                                        cur === msg.id ? null : msg.id
                                      );
                                    }}
                                    className={cn(
                                      "absolute right-1.5 top-1.5 rounded p-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100",
                                      activeMenuMsgId === msg.id && "opacity-100",
                                      msg.isMine && !msg.deleted
                                        ? "bg-pitch-800/80 text-chalk/80 hover:text-chalk"
                                        : "bg-white/90 text-muted-foreground hover:text-pitch-900"
                                    )}
                                  >
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  </button>
                                )}

                                {msg.forwarded && !msg.deleted && (
                                  <div
                                    className={cn(
                                      "flex items-center gap-1 text-[10px] italic",
                                      msg.isMine ? "text-chalk/70" : "text-muted-foreground"
                                    )}
                                  >
                                    <Forward className="h-3 w-3" />
                                    <span>Forwarded</span>
                                  </div>
                                )}

                                {msg.replyTo && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      scrollToMessage(msg.replyTo!.id);
                                    }}
                                    className={cn(
                                      "block w-full text-left rounded border-l-2 px-2 py-1 text-[11px]",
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
                                  </button>
                                )}

                                {editingId === msg.id ? (
                                  <div
                                    className="space-y-2"
                                    onClick={(e) => e.stopPropagation()}
                                  >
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
                                      <div onClick={(e) => e.stopPropagation()}>
                                        <ZoomableImage
                                          src={msg.imageUrl}
                                          alt="Message attachment"
                                          className="block h-auto w-auto max-h-72 max-w-full rounded-md border"
                                        />
                                      </div>
                                    )}
                                    {msg.body && (
                                      <p className="whitespace-pre-line leading-relaxed pr-4">
                                        {renderMessageTextWithSafeLinks(msg.body, msg.isMine)}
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
                                  {copiedMsgId === msg.id && <span>Copied</span>}
                                  {msg.pinnedAt && !msg.deleted && (
                                    <Pin className="h-2.5 w-2.5" aria-label="Pinned message" />
                                  )}
                                  {msg.starred && !msg.deleted && (
                                    <Star
                                      className="h-2.5 w-2.5 fill-amber-400 text-amber-400"
                                      aria-label="Starred message"
                                    />
                                  )}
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

                              {/* Reactions Pill Bar */}
                              {msg.reactions.length > 0 && !msg.deleted && (
                                <div className="flex flex-wrap items-center gap-1 px-1">
                                  {msg.reactions.map((rx) => (
                                    <button
                                      key={rx.emoji}
                                      type="button"
                                      onClick={() =>
                                        void handleMessageAction(msg.id, {
                                          action: "react",
                                          emoji: rx.emoji as (typeof ALLOWED_DM_REACTION_EMOJIS)[number],
                                        })
                                      }
                                      className={cn(
                                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] shadow-xs transition-colors",
                                        rx.reactedByMe
                                          ? "border-pitch-800 bg-pitch-100 text-pitch-900 font-semibold"
                                          : "border-pitch-900/15 bg-white text-foreground hover:bg-pitch-50"
                                      )}
                                    >
                                      <span>{rx.emoji}</span>
                                      <span>{rx.count}</span>
                                    </button>
                                  ))}
                                </div>
                              )}

                              {/* Click-to-reveal WhatsApp Message Popover */}
                              {activeMenuMsgId === msg.id && !isTemp && editingId !== msg.id && (
                                <div
                                  data-dm-popover
                                  className={cn(
                                    "z-30 mt-1 w-56 max-w-[calc(100vw-2rem)] rounded-xl border bg-white p-1.5 shadow-xl text-xs space-y-1",
                                    msg.isMine ? "self-end" : "self-start"
                                  )}
                                >
                                  {!msg.deleted && (
                                    <div className="flex items-center justify-between gap-0.5 border-b pb-1.5 px-1">
                                      {ALLOWED_DM_REACTION_EMOJIS.map((emoji) => {
                                        const reacted = msg.reactions.some(
                                          (r) => r.emoji === emoji && r.reactedByMe
                                        );
                                        return (
                                          <button
                                            key={emoji}
                                            type="button"
                                            onClick={() =>
                                              void handleMessageAction(msg.id, {
                                                action: "react",
                                                emoji,
                                              })
                                            }
                                            className={cn(
                                              "rounded-full p-1 text-sm transition-transform hover:scale-110 hover:bg-pitch-50",
                                              reacted && "bg-pitch-100 ring-1 ring-pitch-700"
                                            )}
                                          >
                                            {emoji}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}

                                  <div className="space-y-0.5">
                                    {!msg.deleted && (
                                      <>
                                        {canSend && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setReplyTo(msg);
                                              setActiveMenuMsgId(null);
                                            }}
                                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-pitch-50"
                                          >
                                            <Reply className="h-3.5 w-3.5 text-pitch-800" />
                                            Reply
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleMessageAction(msg.id, {
                                              action: msg.starred ? "unstar" : "star",
                                            })
                                          }
                                          className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-pitch-50"
                                        >
                                          <Star
                                            className={cn(
                                              "h-3.5 w-3.5",
                                              msg.starred
                                                ? "fill-amber-400 text-amber-500"
                                                : "text-pitch-800"
                                            )}
                                          />
                                          {msg.starred ? "Unstar message" : "Star message"}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleMessageAction(msg.id, {
                                              action: msg.pinnedAt ? "unpin" : "pin",
                                            })
                                          }
                                          className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-pitch-50"
                                        >
                                          <Pin className="h-3.5 w-3.5 text-pitch-800" />
                                          {msg.pinnedAt ? "Unpin message" : "Pin in chat"}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setForwardTargetMsg(msg);
                                            setActiveMenuMsgId(null);
                                          }}
                                          className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-pitch-50"
                                        >
                                          <Forward className="h-3.5 w-3.5 text-pitch-800" />
                                          Forward
                                        </button>
                                        {msg.body && (
                                          <button
                                            type="button"
                                            onClick={() => void handleCopyMessage(msg)}
                                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-pitch-50"
                                          >
                                            <Copy className="h-3.5 w-3.5 text-pitch-800" />
                                            Copy text
                                          </button>
                                        )}
                                        {msg.isMine && msg.body && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingId(msg.id);
                                              setEditDraft(msg.body);
                                              setActiveMenuMsgId(null);
                                            }}
                                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-pitch-50"
                                          >
                                            <Pencil className="h-3.5 w-3.5 text-pitch-800" />
                                            Edit
                                          </button>
                                        )}
                                      </>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleMessageAction(msg.id, {
                                          action: "delete_for_me",
                                        })
                                      }
                                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-destructive hover:bg-red-50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      Delete for me
                                    </button>

                                    {msg.isMine && !msg.deleted && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setActiveMenuMsgId(null);
                                          void handleDeleteMessageForEveryone(msg.id);
                                        }}
                                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-destructive hover:bg-red-50"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        Delete for everyone
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </React.Fragment>
                        );
                      })
                    )}
                    <div ref={bottomRef} />
                  </div>

                  {showScrollBottom && (
                    <button
                      type="button"
                      aria-label="Scroll to bottom"
                      onClick={() => {
                        shouldAutoScrollRef.current = true;
                        const container = messagesScrollRef.current;
                        if (container) {
                          container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
                        }
                      }}
                      className="absolute bottom-16 right-4 sm:bottom-20 sm:right-5 z-20 flex h-9 w-9 items-center justify-center rounded-full border bg-white text-pitch-900 shadow-md hover:bg-pitch-50"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  )}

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
                    <form onSubmit={handleSendMessage} className="border-t bg-white p-2.5 sm:p-3 space-y-2">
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
