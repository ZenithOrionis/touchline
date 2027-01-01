import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canAccessDirectMessages, canMessageFriend } from "@/lib/permissions";
import {
  areUsersMutualFriends,
  DM_MESSAGE_INCLUDE,
  getDmDirectoryForUser,
  orderUserPair,
  serializeDirectMessage,
  type DirectMessageDTO,
} from "@/lib/direct-messages";
import { Button } from "@/components/ui/button";
import { MessagesClient } from "@/components/messages/MessagesClient";

export const dynamic = "force-dynamic";

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ friend?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const perm = canAccessDirectMessages(user);
  if (!perm.allowed) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" />
            <div>
              <h1 className="font-display text-2xl font-bold uppercase">
                Youth Safeguarding: Direct Messages Disabled
              </h1>
              <p className="mt-1.5 text-sm">
                Private direct messaging is strictly disabled for under-18 accounts on Touchline. Club messages about your trial applications are routed safely through your guardian on your Applications timeline.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild size="sm">
                  <Link href="/applications">View Applications</Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href="/feed">Back to Feed</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { friend: requestedFriendId } = await searchParams;
  const directory = await getDmDirectoryForUser(user);

  let selectedFriendId: string | null = null;
  let initialMessages: DirectMessageDTO[] = [];
  let initialCanSend = false;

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
    } else if (requestedFriendId) {
      const peer = await prisma.user.findUnique({
        where: { id: requestedFriendId },
        select: { id: true, suspended: true, dateOfBirth: true },
      });
      if (peer && !peer.suspended) {
        const mutual = await areUsersMutualFriends(user.id, peer.id);
        const check = canMessageFriend(user, peer, mutual);
        if (check.allowed) {
          selectedFriendId = peer.id;
          initialCanSend = true;
        }
      }
    }

    if (selectedFriendId) {
      const [userOneId, userTwoId] = orderUserPair(user.id, selectedFriendId);
      const conv = await prisma.conversation.findUnique({
        where: { userOneId_userTwoId: { userOneId, userTwoId } },
        select: { id: true },
      });

      if (conv) {
        await prisma.directMessage.updateMany({
          where: {
            conversationId: conv.id,
            recipientId: user.id,
            readAt: null,
            deletedAt: null,
          },
          data: { readAt: new Date() },
        });

        const rows = await prisma.directMessage.findMany({
          where: { conversationId: conv.id },
          include: DM_MESSAGE_INCLUDE,
          orderBy: { createdAt: "asc" },
          take: 100,
        });
        initialMessages = rows.map((m) => serializeDirectMessage(m, user.id));

        // Reset unread count on initially opened conversation
        directory.friends = directory.friends.map((f) =>
          f.friendUserId === selectedFriendId ? { ...f, unreadCount: 0 } : f
        );
      }
    }
  }

  return (
    <MessagesClient
      viewerId={user.id}
      initialFriends={directory.friends}
      initialSelectedFriendId={selectedFriendId}
      initialMessages={initialMessages}
      initialCanSend={initialCanSend}
    />
  );
}
