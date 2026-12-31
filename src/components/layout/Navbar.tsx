import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { NavbarClient } from "./NavbarClient";

export async function Navbar() {
  const user = await getCurrentUser();
  let unreadNotifications = 0;

  if (user) {
    unreadNotifications = await prisma.notification.count({
      where: { userId: user.id, read: false },
    });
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
            }
          : null
      }
      unreadNotifications={unreadNotifications}
    />
  );
}
