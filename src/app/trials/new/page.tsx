import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { TrialFormClient } from "@/components/trials/TrialFormClient";

export const dynamic = "force-dynamic";

export default async function NewTrialPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "CLUB_ADMIN" || user.clubs.length === 0) {
    redirect("/trials");
  }

  const clubMembership = user.clubs[0]!;
  const squads = await prisma.squad.findMany({
    where: { clubId: clubMembership.clubId },
    orderBy: { name: "asc" },
  });

  return (
    <TrialFormClient
      mode="create"
      clubVerified={clubMembership.verificationStatus === "VERIFIED"}
      squads={squads.map((s) => ({ id: s.id, name: s.name }))}
    />
  );
}
