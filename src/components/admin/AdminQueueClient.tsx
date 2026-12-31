"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Flag, ShieldAlert, UserX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateShort } from "@/lib/utils";

interface AdminClub {
  id: string;
  slug: string;
  name: string;
  region: string;
  league: string;
  verificationStatus: string;
}

interface AdminReport {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  details: string | null;
  status: string;
  reporterEmail: string;
  createdAt: string;
}

interface AdminUser {
  id: string;
  email: string;
  role: string;
  displayName: string;
  suspended: boolean;
  suspendedReason: string | null;
}

export function AdminQueueClient({
  clubs,
  reports,
  users,
}: {
  clubs: AdminClub[];
  reports: AdminReport[];
  users: AdminUser[];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function verifyClub(id: string, verificationStatus: "VERIFIED" | "PENDING" | "UNVERIFIED") {
    setBusy(`club-${id}`);
    setError(null);
    try {
      const res = await fetch(`/api/admin/clubs/${id}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verificationStatus }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Failed to update club");
      else router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function resolveReport(id: string, status: "ACTIONED" | "DISMISSED") {
    setBusy(`report-${id}`);
    setError(null);
    try {
      const res = await fetch(`/api/admin/reports/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          resolutionNote: status === "ACTIONED" ? "Reviewed and actioned by admin" : "Dismissed after review",
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Failed to update report");
      else router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function toggleSuspend(u: AdminUser) {
    setBusy(`user-${u.id}`);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${u.id}/suspend`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          suspended: !u.suspended,
          suspendedReason: !u.suspended ? "Suspended during moderation review" : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Failed to update suspension");
      else router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
      <div>
        <Badge variant="accent">Platform Governance</Badge>
        <h1 className="mt-1.5 font-display text-3xl font-bold uppercase text-pitch-900">
          Platform Admin Queue
        </h1>
        <p className="text-sm text-muted-foreground">
          Verify clubs, review safeguarding & content reports, and suspend or restore accounts.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-900">
          {error}
        </div>
      )}

      {/* Club Verification */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-pitch-700" />
            Club Verification Queue ({clubs.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {clubs.map((club) => (
            <div
              key={club.id}
              className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  <Link href={`/clubs/${club.slug}`} className="font-semibold text-pitch-900 hover:underline">
                    {club.name}
                  </Link>
                  <Badge
                    variant={
                      club.verificationStatus === "VERIFIED"
                        ? "success"
                        : club.verificationStatus === "PENDING"
                          ? "warning"
                          : "destructive"
                    }
                  >
                    {club.verificationStatus}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {club.league} · {club.region}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {club.verificationStatus !== "VERIFIED" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="accent"
                    disabled={busy === `club-${club.id}`}
                    onClick={() => verifyClub(club.id, "VERIFIED")}
                  >
                    Verify Club
                  </Button>
                )}
                {club.verificationStatus !== "UNVERIFIED" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy === `club-${club.id}`}
                    onClick={() => verifyClub(club.id, "UNVERIFIED")}
                  >
                    Set Unverified
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Reports Queue */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Flag className="h-5 w-5 text-pitch-700" />
            Moderation Reports ({reports.filter((r) => r.status === "OPEN").length} open)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {reports.length === 0 ? (
            <p className="text-sm text-muted-foreground">No reports filed.</p>
          ) : (
            reports.map((r) => (
              <div
                key={r.id}
                className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={r.status === "OPEN" ? "destructive" : "secondary"}>
                      {r.status}
                    </Badge>
                    <Badge variant="outline">{r.targetType}</Badge>
                    <span className="font-semibold text-sm text-pitch-900">{r.reason}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateShort(r.createdAt)}
                    </span>
                  </div>
                  {r.details && <p className="text-xs text-foreground">{r.details}</p>}
                  <p className="text-xs text-muted-foreground">
                    Target ID: <code className="font-mono">{r.targetId}</code> · Reported by {r.reporterEmail}
                  </p>
                </div>

                {r.status === "OPEN" && (
                  <div className="flex gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="default"
                      disabled={busy === `report-${r.id}`}
                      onClick={() => resolveReport(r.id, "ACTIONED")}
                    >
                      Mark Actioned
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy === `report-${r.id}`}
                      onClick={() => resolveReport(r.id, "DISMISSED")}
                    >
                      Dismiss
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Account Suspension */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserX className="h-5 w-5 text-pitch-700" />
            Accounts ({users.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="py-2 pr-4">Account</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b last:border-b-0">
                    <td className="py-2.5 pr-4">
                      <div className="font-semibold text-pitch-900">{u.displayName}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </td>
                    <td className="py-2.5 pr-4 text-xs">{u.role}</td>
                    <td className="py-2.5 pr-4">
                      {u.suspended ? (
                        <Badge variant="destructive">
                          <ShieldAlert className="h-3 w-3" />
                          Suspended
                        </Badge>
                      ) : (
                        <Badge variant="success">Active</Badge>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      {u.role !== "PLATFORM_ADMIN" && (
                        <Button
                          type="button"
                          size="sm"
                          variant={u.suspended ? "outline" : "destructive"}
                          disabled={busy === `user-${u.id}`}
                          onClick={() => toggleSuspend(u)}
                        >
                          {u.suspended ? "Restore" : "Suspend"}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
