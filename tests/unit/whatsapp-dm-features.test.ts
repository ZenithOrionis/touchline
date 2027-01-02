import { describe, expect, it } from "vitest";
import {
  conversationPreferenceSchema,
  forwardMessageSchema,
  messageActionSchema,
} from "@/lib/validation";
import { canInteractWithDmMessage } from "@/lib/permissions";
import {
  aggregateDmReactions,
  extractSafeUrlsFromText,
  resolvePostClearMessagePreview,
  shouldIncludeMessageAfterClear,
  sortDmConversationsForDirectory,
  type FriendConversationSummary,
} from "@/lib/direct-messages";
import type { SessionUser } from "@/lib/auth";

function makeUser(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "user-a",
    email: "a@example.com",
    role: "PLAYER",
    dateOfBirth: new Date("2001-01-01T00:00:00Z"),
    suspended: false,
    playerProfileId: "prof-a",
    consentStatus: "NOT_REQUIRED",
    clubs: [],
    linkedMinorUserIds: [],
    ...overrides,
  };
}

describe("WhatsApp DM validation & permissions", () => {
  it("validates conversation preference actions and message actions with emoji allowlist", () => {
    expect(conversationPreferenceSchema.safeParse({ action: "pin" }).success).toBe(true);
    expect(conversationPreferenceSchema.safeParse({ action: "clear" }).success).toBe(true);
    expect(conversationPreferenceSchema.safeParse({ action: "unknown" }).success).toBe(false);

    expect(messageActionSchema.safeParse({ action: "star" }).success).toBe(true);
    expect(messageActionSchema.safeParse({ action: "delete_for_me" }).success).toBe(true);
    expect(messageActionSchema.safeParse({ action: "react", emoji: "⚽" }).success).toBe(true);
    // Requires emoji when action is react
    expect(messageActionSchema.safeParse({ action: "react" }).success).toBe(false);
    // Rejects arbitrary HTML/text strings as emoji
    expect(
      messageActionSchema.safeParse({ action: "react", emoji: "<script>" }).success
    ).toBe(false);

    expect(
      forwardMessageSchema.safeParse({ targetUserIds: ["u1", "u2"] }).success
    ).toBe(true);
    expect(forwardMessageSchema.safeParse({ targetUserIds: [] }).success).toBe(false);
  });

  it("enforces participant checks and blocks reactions/starring on deleted messages or withdrawn minors", () => {
    const sender = makeUser({ id: "user-a" });
    const recipient = makeUser({ id: "user-b" });
    const stranger = makeUser({ id: "user-c" });
    const withdrawnMinor = makeUser({
      id: "user-a",
      dateOfBirth: new Date("2011-05-01T00:00:00Z"),
      consentStatus: "WITHDRAWN",
    });

    const activeMsg = { senderId: "user-a", recipientId: "user-b", deletedAt: null };
    const deletedMsg = {
      senderId: "user-a",
      recipientId: "user-b",
      deletedAt: new Date("2027-01-01T10:00:00Z"),
    };

    expect(canInteractWithDmMessage(sender, activeMsg, "star").allowed).toBe(true);
    expect(canInteractWithDmMessage(recipient, activeMsg, "pin").allowed).toBe(true);
    expect(canInteractWithDmMessage(stranger, activeMsg, "star").allowed).toBe(false);
    expect(canInteractWithDmMessage(sender, deletedMsg, "star").allowed).toBe(false);
    expect(canInteractWithDmMessage(sender, deletedMsg, "react").allowed).toBe(false);
    // delete_for_me is allowed even after sender deleted for everyone so recipient can clear the placeholder
    expect(canInteractWithDmMessage(recipient, deletedMsg, "delete_for_me").allowed).toBe(true);
    expect(canInteractWithDmMessage(withdrawnMinor, activeMsg, "star").allowed).toBe(false);
  });
});

describe("WhatsApp DM reactions, links, and directory sorting", () => {
  it("groups emoji reactions cleanly and flags viewer participation", () => {
    const grouped = aggregateDmReactions(
      [
        { userId: "user-b", emoji: "👍" },
        { userId: "user-a", emoji: "⚽" },
        { userId: "user-c", emoji: "👍" },
      ],
      "user-a"
    );

    expect(grouped).toEqual([
      { emoji: "👍", count: 2, reactedByMe: false },
      { emoji: "⚽", count: 1, reactedByMe: true },
    ]);
  });

  it("extracts only safe https links from message text", () => {
    const links = extractSafeUrlsFromText(
      "Check trial details https://touchline-wine.vercel.app/trials/123 and javascript:alert(1) or https://youtu.be/abc."
    );
    expect(links).toEqual([
      "https://touchline-wine.vercel.app/trials/123",
      "https://youtu.be/abc",
    ]);
  });

  it("sorts pinned conversations first by pinnedAt desc, then by lastMessageAt desc", () => {
    const base: Omit<FriendConversationSummary, "friendUserId" | "displayName" | "pinnedAt" | "lastMessageAt"> = {
      badge: "CM",
      region: null,
      href: null,
      avatarUrl: null,
      isMutualFriend: true,
      conversationId: "c",
      lastMessagePreview: "hi",
      unreadCount: 0,
      archivedAt: null,
      muted: false,
      markedUnread: false,
      clearedAt: null,
    };

    const sorted = sortDmConversationsForDirectory([
      { ...base, friendUserId: "u1", displayName: "Older", pinnedAt: null, lastMessageAt: "2027-01-01T08:00:00Z" },
      { ...base, friendUserId: "u2", displayName: "Pinned Older", pinnedAt: "2027-01-01T09:00:00Z", lastMessageAt: "2027-01-01T07:00:00Z" },
      { ...base, friendUserId: "u3", displayName: "Newer", pinnedAt: null, lastMessageAt: "2027-01-01T12:00:00Z" },
      { ...base, friendUserId: "u4", displayName: "Pinned Newer", pinnedAt: "2027-01-01T11:00:00Z", lastMessageAt: "2027-01-01T06:00:00Z" },
    ]);

    expect(sorted.map((s) => s.friendUserId)).toEqual(["u4", "u2", "u3", "u1"]);
  });

  it("keeps starred and pinned messages after chat clear and returns null preview when no newer messages exist", () => {
    const clearedAt = new Date("2027-01-01T10:00:00Z");

    // Plain message before clear -> hidden
    expect(
      shouldIncludeMessageAfterClear({
        createdAt: new Date("2027-01-01T09:00:00Z"),
        clearedAt,
        starredAt: null,
        pinnedAt: null,
        deletedAt: null,
      })
    ).toBe(false);

    // Starred message before clear -> preserved
    expect(
      shouldIncludeMessageAfterClear({
        createdAt: new Date("2027-01-01T09:00:00Z"),
        clearedAt,
        starredAt: new Date("2027-01-01T09:30:00Z"),
        pinnedAt: null,
        deletedAt: null,
      })
    ).toBe(true);

    // Pinned non-deleted message before clear -> preserved
    expect(
      shouldIncludeMessageAfterClear({
        createdAt: new Date("2027-01-01T09:00:00Z"),
        clearedAt,
        starredAt: null,
        pinnedAt: new Date("2027-01-01T09:45:00Z"),
        deletedAt: null,
      })
    ).toBe(true);

    // Cleared chat without newer messages never prints "Chat cleared"
    expect(
      resolvePostClearMessagePreview({
        hasLatest: false,
        latestBody: null,
        latestImageUrl: null,
        latestDeletedAt: null,
      })
    ).toBeNull();
  });
});
