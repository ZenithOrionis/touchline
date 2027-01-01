import { getCurrentUser } from "@/lib/auth";
import { isMinor } from "@/lib/age";
import { prisma } from "@/lib/db";
import { NavbarClient } from "./NavbarClient";

export async function Navbar() {
  const user = await getCurrentUser();
  let unreadNotifications = 0;
  let unreadMessages = 0;
  const canUseMessages = Boolean(user && !isMinor(user.dateOfBirth));

  if (user) {
    const [notifCount, dmCount] = await Promise.all([
      prisma.notification.count({
        where: { userId: user.id, read: false },
      }),
      canUseMessages
        ? prisma.directMessage.count({
            where: { recipientId: user.id, readAt: null, deletedAt: null },
          })
        : Promise.resolve(0),
    ]);
    unreadNotifications = notifCount;
    unreadMessages = dmCount;
  }

  return (
    <NavbarClient
      user={
        user
          ? {
              id: user.id,
              email: user.email,
              role: user.role,
              playerProfileId: user.playerProfileId,
              consentStatus: user.consentStatus,
              clubSlug: user.clubs[0]?.clubSlug ?? null,
              clubName: user.clubs[0]?.clubName ?? null,
              clubVerified: user.clubs[0]?.verificationStatus === "VERIFIED",
              canUseMessages,
            }
          : null
      }
      unreadNotifications={unreadNotifications}
      unreadMessages={unreadMessages}
    />
  );
}
