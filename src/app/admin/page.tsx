import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canAccessAdminQueue } from "@/lib/permissions";
import { AdminQueueClient } from "@/components/admin/AdminQueueClient";

export const dynamic = "force-dynamic";

export default async function AdminQueuePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const perm = canAccessAdminQueue(user);
  if (!perm.allowed) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-red-900">
          <h1 className="font-display text-2xl font-bold uppercase">
            Platform Admin Required
          </h1>
          <p className="mt-1 text-sm">{perm.reason}</p>
        </div>
      </div>
    );
  }

  const [clubs, reports, users] = await Promise.all([
    prisma.club.findMany({
      orderBy: [{ verificationStatus: "asc" }, { name: "asc" }],
      take: 100,
    }),
    prisma.report.findMany({
      include: { reporter: { select: { email: true } } },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 100,
    }),
    prisma.user.findMany({
      include: {
        playerProfile: { select: { displayName: true } },
        clubMemberships: { include: { club: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  return (
    <AdminQueueClient
      clubs={clubs.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        region: c.region,
        league: c.league,
        verificationStatus: c.verificationStatus,
      }))}
      reports={reports.map((r) => ({
        id: r.id,
        targetType: r.targetType,
        targetId: r.targetId,
        reason: r.reason,
        details: r.details,
        status: r.status,
        reporterEmail: r.reporter.email,
        createdAt: r.createdAt.toISOString(),
      }))}
      users={users.map((u) => ({
        id: u.id,
        email: u.email,
        role: u.role,
        displayName:
          u.playerProfile?.displayName ??
          u.clubMemberships[0]?.club.name ??
          u.email.split("@")[0] ??
          "User",
        suspended: u.suspended,
        suspendedReason: u.suspendedReason,
      }))}
    />
  );
}
