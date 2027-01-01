import { describe, expect, it } from "vitest";
import {
  canAccessAdminQueue,
  canAccessDirectMessages,
  canCommentOnFeedPost,
  canCreateOrEditTrial,
  canDeleteFeedPost,
  canEditFeedPost,
  canFollowPlayer,
  canManageClubApplicants,
  canMessageFriend,
  canPublishFeedPost,
  canSearchPlayers,
} from "@/lib/permissions";
import type { SessionUser } from "@/lib/auth";

function makeClubAdmin(verificationStatus: string, clubId = "club-a"): SessionUser {
  return {
    id: "admin-1",
    email: "club@touchline.demo",
    role: "CLUB_ADMIN",
    dateOfBirth: new Date("1990-01-01T00:00:00Z"),
    suspended: false,
    playerProfileId: null,
    consentStatus: null,
    clubs: [
      {
        clubId,
        clubSlug: "club-slug",
        clubName: "Club Name",
        verificationStatus,
        membershipRole: "OWNER",
      },
    ],
    linkedMinorUserIds: [],
  };
}

describe("Server permission enforcement", () => {
  it("prevents unverified clubs from publishing OPEN trials, allowing only DRAFT", () => {
    const pendingClub = makeClubAdmin("PENDING");
    expect(canCreateOrEditTrial(pendingClub, "club-a", "DRAFT").allowed).toBe(true);
    expect(canCreateOrEditTrial(pendingClub, "club-a", "OPEN").allowed).toBe(false);

    const verifiedClub = makeClubAdmin("VERIFIED");
    expect(canCreateOrEditTrial(verifiedClub, "club-a", "OPEN").allowed).toBe(true);
  });

  it("blocks clubs from modifying another club's trials or viewing their applicants", () => {
    const clubA = makeClubAdmin("VERIFIED", "club-a");
    expect(canCreateOrEditTrial(clubA, "club-b", "OPEN").allowed).toBe(false);
    expect(canManageClubApplicants(clubA, "club-b").allowed).toBe(false);
    expect(canManageClubApplicants(clubA, "club-a").allowed).toBe(true);
  });

  it("blocks unverified clubs and non-club roles from searching players", () => {
    expect(canSearchPlayers(null).allowed).toBe(false);
    expect(canSearchPlayers(makeClubAdmin("PENDING")).allowed).toBe(false);
    expect(canSearchPlayers(makeClubAdmin("VERIFIED")).allowed).toBe(true);
  });

  it("blocks suspended accounts across all actions", () => {
    const suspended = makeClubAdmin("VERIFIED");
    suspended.suspended = true;
    expect(canSearchPlayers(suspended).allowed).toBe(false);
    expect(canManageClubApplicants(suspended, "club-a").allowed).toBe(false);
  });

  it("allows adult players to post to feed, blocks minors", () => {
    const adultPlayer: SessionUser = {
      id: "p1",
      email: "adult@touchline.demo",
      role: "PLAYER",
      dateOfBirth: new Date("2002-01-01T00:00:00Z"),
      suspended: false,
      playerProfileId: "prof-1",
      consentStatus: "NOT_REQUIRED",
      clubs: [],
      linkedMinorUserIds: [],
    };
    const minorPlayer: SessionUser = {
      ...adultPlayer,
      id: "p2",
      dateOfBirth: new Date("2011-05-01T00:00:00Z"),
      consentStatus: "APPROVED",
    };

    expect(canPublishFeedPost(adultPlayer).allowed).toBe(true);
    expect(canPublishFeedPost(minorPlayer).allowed).toBe(false);
  });

  it("allows adults, guardians, and club admins to comment, blocks minors and suspended users", () => {
    const adultPlayer: SessionUser = {
      id: "p1",
      email: "adult@touchline.demo",
      role: "PLAYER",
      dateOfBirth: new Date("2002-01-01T00:00:00Z"),
      suspended: false,
      playerProfileId: "prof-1",
      consentStatus: "NOT_REQUIRED",
      clubs: [],
      linkedMinorUserIds: [],
    };
    const minorPlayer: SessionUser = {
      ...adultPlayer,
      id: "p2",
      dateOfBirth: new Date("2011-05-01T00:00:00Z"),
      consentStatus: "APPROVED",
    };

    expect(canCommentOnFeedPost(null).allowed).toBe(false);
    expect(canCommentOnFeedPost(minorPlayer).allowed).toBe(false);
    expect(canCommentOnFeedPost(adultPlayer).allowed).toBe(true);
    expect(canCommentOnFeedPost(makeClubAdmin("PENDING")).allowed).toBe(true);
  });

  it("allows following eligible players and blocks following pending minors or self", () => {
    const viewer = makeClubAdmin("VERIFIED");
    expect(
      canFollowPlayer(viewer, {
        userId: "adult-user",
        suspended: false,
        dateOfBirth: new Date("2001-01-01T00:00:00Z"),
        consentStatus: "NOT_REQUIRED",
      }).allowed
    ).toBe(true);
    expect(
      canFollowPlayer(viewer, {
        userId: "minor-approved",
        suspended: false,
        dateOfBirth: new Date("2011-05-01T00:00:00Z"),
        consentStatus: "APPROVED",
      }).allowed
    ).toBe(true);
    expect(
      canFollowPlayer(viewer, {
        userId: "minor-pending",
        suspended: false,
        dateOfBirth: new Date("2011-05-01T00:00:00Z"),
        consentStatus: "PENDING",
      }).allowed
    ).toBe(false);
    expect(
      canFollowPlayer(viewer, {
        userId: "minor-pending-follower",
        suspended: false,
        dateOfBirth: new Date("2011-05-01T00:00:00Z"),
        consentStatus: "PENDING",
        followsViewer: true,
      }).allowed
    ).toBe(true);
    expect(
      canFollowPlayer(viewer, {
        userId: viewer.id,
        suspended: false,
        dateOfBirth: new Date("1990-01-01T00:00:00Z"),
      }).allowed
    ).toBe(false);
  });

  it("allows author, owning club admin, or platform admin to delete posts, blocks others", () => {
    const owner = makeClubAdmin("VERIFIED", "club-a");
    const otherUser: SessionUser = {
      id: "other-user",
      email: "other@touchline.demo",
      role: "PLAYER",
      dateOfBirth: new Date("2000-01-01T00:00:00Z"),
      suspended: false,
      playerProfileId: "prof-other",
      consentStatus: "NOT_REQUIRED",
      clubs: [],
      linkedMinorUserIds: [],
    };
    const post = { authorUserId: "author-1", clubId: "club-a" };

    expect(canDeleteFeedPost(null, post).allowed).toBe(false);
    expect(canDeleteFeedPost(otherUser, post).allowed).toBe(false);
    expect(canDeleteFeedPost({ ...otherUser, id: "author-1" }, post).allowed).toBe(true);
    expect(canDeleteFeedPost(owner, post).allowed).toBe(true);
    expect(
      canDeleteFeedPost({ ...otherUser, role: "PLATFORM_ADMIN" }, post).allowed
    ).toBe(true);
  });

  it("allows only author or owning club admin to edit posts, blocks others and platform admins", () => {
    const owner = makeClubAdmin("VERIFIED", "club-a");
    const otherUser: SessionUser = {
      id: "other-user",
      email: "other@touchline.demo",
      role: "PLAYER",
      dateOfBirth: new Date("2000-01-01T00:00:00Z"),
      suspended: false,
      playerProfileId: "prof-other",
      consentStatus: "NOT_REQUIRED",
      clubs: [],
      linkedMinorUserIds: [],
    };
    const post = { authorUserId: "author-1", clubId: "club-a" };

    expect(canEditFeedPost(null, post).allowed).toBe(false);
    expect(canEditFeedPost(otherUser, post).allowed).toBe(false);
    expect(
      canEditFeedPost({ ...otherUser, role: "PLATFORM_ADMIN" }, post).allowed
    ).toBe(false);
    expect(canEditFeedPost({ ...otherUser, id: "author-1" }, post).allowed).toBe(true);
    expect(canEditFeedPost(owner, post).allowed).toBe(true);
  });

  it("allows adults and minors to access direct messages when mutual friends, blocking non-mutual, self, and unauthenticated", () => {
    const adultA = makeClubAdmin("VERIFIED");
    const adultB = {
      id: "adult-b",
      suspended: false,
      dateOfBirth: new Date("1999-04-01T00:00:00Z"),
    };
    const minorUser = {
      id: "minor-b",
      suspended: false,
      dateOfBirth: new Date("2011-05-01T00:00:00Z"),
    };
    const minorSession: SessionUser = {
      ...adultA,
      id: "minor-sender",
      role: "PLAYER",
      dateOfBirth: new Date("2011-05-01T00:00:00Z"),
    };

    expect(canAccessDirectMessages(null).allowed).toBe(false);
    expect(canAccessDirectMessages(minorSession).allowed).toBe(true);
    expect(canAccessDirectMessages(adultA).allowed).toBe(true);

    // Minors and adults can message mutual friends; non-mutual, suspended, and self-DM are blocked
    expect(canMessageFriend(minorSession, adultB, true).allowed).toBe(true);
    expect(canMessageFriend(adultA, minorUser, true).allowed).toBe(true);
    expect(canMessageFriend(minorSession, minorUser, true).allowed).toBe(true);
    expect(canMessageFriend(adultA, adultB, false).allowed).toBe(false);
    expect(canMessageFriend(minorSession, adultB, false).allowed).toBe(false);
    expect(canMessageFriend(adultA, { ...adultB, id: adultA.id }, true).allowed).toBe(false);
    expect(canMessageFriend(adultA, { ...adultB, suspended: true }, true).allowed).toBe(false);
    expect(canMessageFriend(adultA, adultB, true).allowed).toBe(true);
  });

  it("restricts admin queue to PLATFORM_ADMIN", () => {
    expect(canAccessAdminQueue(makeClubAdmin("VERIFIED")).allowed).toBe(false);
    expect(
      canAccessAdminQueue({
        ...makeClubAdmin("VERIFIED"),
        role: "PLATFORM_ADMIN",
      }).allowed
    ).toBe(true);
  });
});
