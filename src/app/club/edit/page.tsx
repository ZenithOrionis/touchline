import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ClubEditClient } from "@/components/club/ClubEditClient";

export const dynamic = "force-dynamic";

export default async function ClubEditPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "CLUB_ADMIN" || user.clubs.length === 0) {
    redirect("/");
  }

  const club = await prisma.club.findUnique({
    where: { id: user.clubs[0]!.clubId },
    include: { squads: { orderBy: { name: "asc" } } },
  });
  if (!club) redirect("/");

  return <ClubEditClient club={club} />;
}
