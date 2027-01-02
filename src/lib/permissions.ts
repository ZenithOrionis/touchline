import type { SessionUser } from "./auth";
import { isMinor } from "./age";

export interface PermissionResult {
  allowed: boolean;
  status: 200 | 400 | 401 | 403;
  reason?: string;
}

export function requireAuthenticated(user: SessionUser | null): PermissionResult {
  if (!user) {
    return { allowed: false, status: 401, reason: "Authentication required" };
  }
  if (user.suspended) {
    return { allowed: false, status: 403, reason: "Account is suspended" };
  }
  return { allowed: true, status: 200 };
}

export function canCreateOrEditTrial(
  user: SessionUser | null,
  clubId: string,
  targetStatus: string
): PermissionResult {
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) return auth;

  if (user.role !== "CLUB_ADMIN") {
    return { allowed: false, status: 403, reason: "Club admin role required" };
  }

  const membership = user.clubs.find((c) => c.clubId === clubId);
  if (!membership) {
    return { allowed: false, status: 403, reason: "You do not manage this club" };
  }

  if (targetStatus === "OPEN" && membership.verificationStatus !== "VERIFIED") {
    return {
      allowed: false,
      status: 403,
      reason: "Only verified clubs can publish open trials",
    };
  }

  return { allowed: true, status: 200 };
}

export function canSearchPlayers(user: SessionUser | null): PermissionResult {
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) return auth;

  if (user.role !== "CLUB_ADMIN") {
    return { allowed: false, status: 403, reason: "Only verified clubs can search players" };
  }

  const hasVerified = user.clubs.some((c) => c.verificationStatus === "VERIFIED");
  if (!hasVerified) {
    return {
      allowed: false,
      status: 403,
      reason: "Your club must be verified to search players",
    };
  }

  return { allowed: true, status: 200 };
}

export function canManageClubApplicants(
  user: SessionUser | null,
  trialClubId: string
): PermissionResult {
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) return auth;

  if (user.role !== "CLUB_ADMIN") {
    return { allowed: false, status: 403, reason: "Club admin role required" };
  }

  const membership = user.clubs.find((c) => c.clubId === trialClubId);
  if (!membership) {
    return {
      allowed: false,
      status: 403,
      reason: "Cannot access another club's applicants",
    };
  }

  if (membership.verificationStatus !== "VERIFIED") {
    return {
      allowed: false,
      status: 403,
      reason: "Only verified clubs can view applicant details",
    };
  }

  return { allowed: true, status: 200 };
}

export function canPublishFeedPost(user: SessionUser | null): PermissionResult {
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) return auth;

  if (user.role === "CLUB_ADMIN" && user.clubs.length > 0) {
    return { allowed: true, status: 200 };
  }

  if (user.role === "PLAYER") {
    if (isMinor(user.dateOfBirth)) {
      return {
        allowed: false,
        status: 403,
        reason: "Under-18 players cannot publish public feed posts",
      };
    }
    return { allowed: true, status: 200 };
  }

  return { allowed: false, status: 403, reason: "Only clubs and adult players can post" };
}

/** Only adult non-suspended accounts may leave public comments on feed posts. */
export function canCommentOnFeedPost(user: SessionUser | null): PermissionResult {
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) return auth;

  if (isMinor(user.dateOfBirth)) {
    return {
      allowed: false,
      status: 403,
      reason: "Under-18 players cannot post public comments on the feed",
    };
  }

  return { allowed: true, status: 200 };
}

/** Non-suspended authenticated users may follow eligible player profiles, except themselves. */
export function canFollowPlayer(
  user: SessionUser | null,
  target: {
    userId: string;
    suspended: boolean;
    dateOfBirth: Date;
    consentStatus?: string;
    followsViewer?: boolean;
  }
): PermissionResult {
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) return auth;

  if (target.suspended) {
    return { allowed: false, status: 403, reason: "Account is suspended" };
  }

  if (target.userId === user.id) {
    return { allowed: false, status: 403, reason: "You cannot follow yourself" };
  }

  if (isMinor(target.dateOfBirth)) {
    if (target.consentStatus === "WITHDRAWN") {
      return {
        allowed: false,
        status: 403,
        reason: "Player profile is hidden because guardian consent was withdrawn",
      };
    }
    if (
      target.consentStatus &&
      target.consentStatus !== "APPROVED" &&
      !target.followsViewer
    ) {
      return {
        allowed: false,
        status: 403,
        reason: "Player profile is not available to follow yet",
      };
    }
  }

  return { allowed: true, status: 200 };
}

/** Post author, club admin of a club post, or platform admin may delete a post. */
export function canDeleteFeedPost(
  user: SessionUser | null,
  post: { authorUserId: string; clubId: string | null }
): PermissionResult {
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) return auth;

  if (user.role === "PLATFORM_ADMIN") {
    return { allowed: true, status: 200 };
  }

  if (post.authorUserId === user.id) {
    return { allowed: true, status: 200 };
  }

  if (
    post.clubId &&
    user.role === "CLUB_ADMIN" &&
    user.clubs.some((c) => c.clubId === post.clubId)
  ) {
    return { allowed: true, status: 200 };
  }

  return {
    allowed: false,
    status: 403,
    reason: "You do not have permission to delete this post",
  };
}

/** Post author (18+ for players) or owning club admin may edit a post. */
export function canEditFeedPost(
  user: SessionUser | null,
  post: { authorUserId: string; clubId: string | null }
): PermissionResult {
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) return auth;

  if (post.authorUserId === user.id) {
    if (user.role === "PLAYER" && isMinor(user.dateOfBirth)) {
      return {
        allowed: false,
        status: 403,
        reason: "Under-18 players cannot edit public feed posts",
      };
    }
    return { allowed: true, status: 200 };
  }

  if (
    post.clubId &&
    user.role === "CLUB_ADMIN" &&
    user.clubs.some((c) => c.clubId === post.clubId)
  ) {
    return { allowed: true, status: 200 };
  }

  return {
    allowed: false,
    status: 403,
    reason: "You do not have permission to edit this post",
  };
}

/** Direct messaging is available to all authenticated non-suspended accounts. */
export function canAccessDirectMessages(user: SessionUser | null): PermissionResult {
  return requireAuthenticated(user);
}

/** Mutual friends (both follow each other) may message each other, unless minor consent is WITHDRAWN. */
export function canMessageFriend(
  sender: SessionUser | null,
  recipient: {
    id: string;
    suspended: boolean;
    dateOfBirth?: Date;
    consentStatus?: string | null;
  },
  areMutualFriends: boolean
): PermissionResult {
  const senderPerm = canAccessDirectMessages(sender);
  if (!senderPerm.allowed || !sender) return senderPerm;

  if (isMinor(sender.dateOfBirth) && sender.consentStatus === "WITHDRAWN") {
    return {
      allowed: false,
      status: 403,
      reason: "Direct messaging is disabled while guardian consent is withdrawn",
    };
  }

  if (recipient.suspended) {
    return { allowed: false, status: 403, reason: "Recipient account is suspended" };
  }

  if (
    recipient.dateOfBirth &&
    isMinor(recipient.dateOfBirth) &&
    recipient.consentStatus === "WITHDRAWN"
  ) {
    return {
      allowed: false,
      status: 403,
      reason: "Recipient direct messaging is unavailable",
    };
  }

  if (sender.id === recipient.id) {
    return { allowed: false, status: 403, reason: "You cannot send a direct message to yourself" };
  }

  if (!areMutualFriends) {
    return {
      allowed: false,
      status: 403,
      reason: "Direct messages are only available between friends who follow each other.",
    };
  }

  return { allowed: true, status: 200 };
}

export type DmMessageInteractionAction =
  | "star"
  | "unstar"
  | "pin"
  | "unpin"
  | "react"
  | "delete_for_me"
  | "forward";

/** Verifies a user may star, pin, react to, forward, or delete-for-me a DM message. */
export function canInteractWithDmMessage(
  user: SessionUser | null,
  message: { senderId: string; recipientId: string; deletedAt: Date | null },
  action: DmMessageInteractionAction
): PermissionResult {
  const auth = canAccessDirectMessages(user);
  if (!auth.allowed || !user) return auth;

  if (isMinor(user.dateOfBirth) && user.consentStatus === "WITHDRAWN") {
    return {
      allowed: false,
      status: 403,
      reason: "Direct messaging is disabled while guardian consent is withdrawn",
    };
  }

  if (message.senderId !== user.id && message.recipientId !== user.id) {
    return {
      allowed: false,
      status: 403,
      reason: "You do not have access to this message",
    };
  }

  if (message.deletedAt && action !== "delete_for_me") {
    return {
      allowed: false,
      status: 400,
      reason: "Cannot perform that action on a deleted message",
    };
  }

  return { allowed: true, status: 200 };
}

export function canAccessAdminQueue(user: SessionUser | null): PermissionResult {
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) return auth;
  if (user.role !== "PLATFORM_ADMIN") {
    return { allowed: false, status: 403, reason: "Platform admin access required" };
  }
  return { allowed: true, status: 200 };
}
