export const ALLOWED_DM_REACTION_EMOJIS = [
  "👍",
  "❤️",
  "😂",
  "😮",
  "😢",
  "🙏",
  "⚽",
  "🔥",
] as const;

export interface FriendConversationSummary {
  friendUserId: string;
  displayName: string;
  badge: string;
  region: string | null;
  href: string | null;
  avatarUrl: string | null;
  isMutualFriend: boolean;
  conversationId: string | null;
  lastMessagePreview: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  pinnedAt: string | null;
  archivedAt: string | null;
  muted: boolean;
  markedUnread: boolean;
  clearedAt: string | null;
}

export interface FollowBackCandidate {
  userId: string;
  displayName: string;
  badge: string;
  region: string | null;
  avatarUrl: string | null;
  followEndpoint: string;
}

export interface DirectMessageReactionSummary {
  emoji: string;
  count: number;
  reactedByMe: boolean;
}

export interface DirectMessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  isMine: boolean;
  body: string;
  imageUrl: string | null;
  deleted: boolean;
  forwarded: boolean;
  pinnedAt: string | null;
  pinnedByUserId: string | null;
  starred: boolean;
  reactions: DirectMessageReactionSummary[];
  editedAt: string | null;
  readAt: string | null;
  createdAt: string;
  replyTo: {
    id: string;
    senderId: string;
    body: string;
    deleted: boolean;
  } | null;
}

export interface StarredMessageItem {
  id: string;
  conversationId: string;
  peerUserId: string;
  peerDisplayName: string;
  peerBadge: string;
  peerAvatarUrl: string | null;
  isMine: boolean;
  body: string;
  imageUrl: string | null;
  starredAt: string;
  createdAt: string;
}

/** Group raw per-user reaction rows into compact sorted emoji counts. */
export function aggregateDmReactions(
  rows: Array<{ userId: string; emoji: string }>,
  viewerId: string
): DirectMessageReactionSummary[] {
  if (!rows || rows.length === 0) return [];
  const map = new Map<string, { emoji: string; count: number; reactedByMe: boolean }>();
  for (const row of rows) {
    if (!row.emoji) continue;
    const existing = map.get(row.emoji);
    if (existing) {
      existing.count += 1;
      if (row.userId === viewerId) existing.reactedByMe = true;
    } else {
      map.set(row.emoji, {
        emoji: row.emoji,
        count: 1,
        reactedByMe: row.userId === viewerId,
      });
    }
  }
  return Array.from(map.values());
}

/** Extract unique safe https:// URLs from message text for link previews & shared links drawer. */
export function extractSafeUrlsFromText(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https:\/\/[^\s<>"{}|\\^`[\]]+/gi) ?? [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of matches) {
    const trimmed = raw.replace(/[.,!?;:)\]]+$/, "");
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" && !seen.has(parsed.href)) {
        seen.add(parsed.href);
        clean.push(trimmed);
      }
    } catch {
      // Ignore malformed URLs
    }
  }
  return clean;
}

/** Sort directory entries: unarchived pinned chats first (pinnedAt desc), then unarchived recent chats, then archived chats. */
export function sortDmConversationsForDirectory(
  items: FriendConversationSummary[]
): FriendConversationSummary[] {
  return [...items].sort((a, b) => {
    const aPinned = Boolean(a.pinnedAt) && !a.archivedAt;
    const bPinned = Boolean(b.pinnedAt) && !b.archivedAt;
    if (aPinned !== bPinned) return aPinned ? -1 : 1;
    if (aPinned && bPinned && a.pinnedAt && b.pinnedAt) {
      const cmp = b.pinnedAt.localeCompare(a.pinnedAt);
      if (cmp !== 0) return cmp;
    }
    if (a.lastMessageAt && b.lastMessageAt) {
      const cmp = b.lastMessageAt.localeCompare(a.lastMessageAt);
      if (cmp !== 0) return cmp;
    }
    if (a.lastMessageAt) return -1;
    if (b.lastMessageAt) return 1;
    return a.displayName.localeCompare(b.displayName);
  });
}

/** Starred and pinned non-deleted messages survive clearing a chat. */
export function shouldIncludeMessageAfterClear(input: {
  createdAt: Date;
  clearedAt: Date | null;
  starredAt: Date | null;
  pinnedAt: Date | null;
  deletedAt: Date | null;
}): boolean {
  if (!input.clearedAt) return true;
  if (input.createdAt.getTime() > input.clearedAt.getTime()) return true;
  if (input.starredAt !== null) return true;
  if (input.pinnedAt !== null && input.deletedAt === null) return true;
  return false;
}

/** Resolve directory preview text cleanly without showing a "Chat cleared" placeholder. */
export function resolvePostClearMessagePreview(input: {
  hasLatest: boolean;
  latestBody: string | null;
  latestImageUrl: string | null;
  latestDeletedAt: Date | string | null;
}): string | null {
  if (!input.hasLatest) return null;
  if (input.latestDeletedAt) return "Message deleted";
  return input.latestBody || (input.latestImageUrl ? "Sent a photo" : null);
}
