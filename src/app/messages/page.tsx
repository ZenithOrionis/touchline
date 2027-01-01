import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canAccessDirectMessages } from "@/lib/permissions";
import {
  getDmDirectoryForUser,
  loadInitialMessagesByConversationId,
  loadThreadWithPeerFast,
  type DirectMessageDTO,
} from "@/lib/direct-messages";
import { MessagesClient } from "@/components/messages/MessagesClient";

export const dynamic = "force-dynamic";

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ friend?: string }>;
}) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) redirect("/login");

  const perm = canAccessDirectMessages(user);
  if (!perm.allowed) {
    redirect("/login");
  }

  const requestedFriendId = params.friend;
  const directory = await getDmDirectoryForUser(user);

  let selectedFriendId: string | null = null;
  let initialMessages: DirectMessageDTO[] = [];
  let initialCanSend = false;
  let clearedInitialUnread = 0;

  const candidateId =
    requestedFriendId && requestedFriendId !== user.id
      ? requestedFriendId
      : directory.friends[0]?.friendUserId ?? null;

  if (candidateId) {
    const friendInDirectory = directory.friends.find(
      (f) => f.friendUserId === candidateId
    );

    if (friendInDirectory) {
      selectedFriendId = friendInDirectory.friendUserId;
      initialCanSend = friendInDirectory.isMutualFriend;

      if (friendInDirectory.conversationId) {
        clearedInitialUnread = friendInDirectory.unreadCount;
        initialMessages = await loadInitialMessagesByConversationId(
          user.id,
          friendInDirectory.conversationId,
          friendInDirectory.unreadCount,
          selectedFriendId
        );
        directory.friends = directory.friends.map((f) =>
          f.friendUserId === selectedFriendId ? { ...f, unreadCount: 0 } : f
        );
      }
    } else if (requestedFriendId) {
      // Mutual friend who hasn't had a Conversation row created yet
      const loaded = await loadThreadWithPeerFast(user, requestedFriendId);
      if (loaded.status === 200) {
        selectedFriendId = loaded.friend.userId;
        initialCanSend = loaded.canSend;
        initialMessages = loaded.messages;
        directory.friends = [
          {
            friendUserId: loaded.friend.userId,
            displayName: loaded.friend.displayName,
            badge: loaded.friend.badge,
            region: loaded.friend.region,
            href: loaded.friend.href,
            avatarUrl: loaded.friend.avatarUrl,
            isMutualFriend: loaded.friend.isMutualFriend,
            conversationId: loaded.conversationId,
            lastMessagePreview: null,
            lastMessageAt: null,
            unreadCount: 0,
          },
          ...directory.friends,
        ];
      }
    }
  }

  return (
    <MessagesClient
      viewerId={user.id}
      initialFriends={directory.friends}
      initialFollowBackCandidates={directory.followBackCandidates}
      initialSelectedFriendId={selectedFriendId}
      initialMessages={initialMessages}
      initialCanSend={initialCanSend}
      initialClearedUnread={clearedInitialUnread}
    />
  );
}
