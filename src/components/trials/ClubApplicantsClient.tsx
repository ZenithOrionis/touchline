"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail, ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AGE_GROUP_FILTERS,
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABELS,
  POSITIONS,
  type ApplicationStatus,
} from "@/lib/constants";
import { formatDateShort } from "@/lib/utils";

export interface ClubApplicantRow {
  applicationId: string;
  trialId: string;
  trialTitle: string;
  playerProfileId: string;
  displayName: string;
  primaryPosition: string;
  secondaryPosition: string | null;
  ageGroup: string;
  isMinor: boolean;
  region: string;
  status: string;
  note: string | null;
  appliedAt: string;
}

export function ClubApplicantsClient({
  clubName,
  clubVerified,
  trials,
  applicants,
  initialTrialId,
}: {
  clubName: string;
  clubVerified: boolean;
  trials: Array<{ id: string; title: string; status: string; trialDate: string }>;
  applicants: ClubApplicantRow[];
  initialTrialId?: string;
}) {
  const router = useRouter();
  const [trialFilter, setTrialFilter] = React.useState(initialTrialId ?? "ALL");
  const [posFilter, setPosFilter] = React.useState("ALL");
  const [ageFilter, setAgeFilter] = React.useState("ALL");
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const [msgTarget, setMsgTarget] = React.useState<ClubApplicantRow | null>(null);
  const [msgBody, setMsgBody] = React.useState("");
  const [sendingMsg, setSendingMsg] = React.useState(false);

  const filtered = applicants.filter((a) => {
    if (trialFilter !== "ALL" && a.trialId !== trialFilter) return false;
    if (
      posFilter !== "ALL" &&
      a.primaryPosition !== posFilter &&
      a.secondaryPosition !== posFilter
    ) {
      return false;
    }
    if (ageFilter !== "ALL" && a.ageGroup !== ageFilter) return false;
    if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
    return true;
  });

  async function updateStatus(appId: string, nextStatus: ApplicationStatus) {
    setBusyId(appId);
    setError(null);
    try {
      const res = await fetch(`/api/applications/${appId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Status update failed");
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!msgTarget) return;
    setSendingMsg(true);
    setError(null);
    try {
      const res = await fetch(`/api/applications/${msgTarget.applicationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msgBody }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to send message");
        return;
      }
      setMsgBody("");
      setMsgTarget(null);
      router.refresh();
    } finally {
      setSendingMsg(false);
    }
  }

  if (!clubVerified) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-4">
        <h1 className="font-display text-3xl font-bold uppercase text-pitch-900">
          {clubName} — Applicant Management
        </h1>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" />
            <div>
              <h2 className="font-display text-xl font-bold uppercase">
                Verification Required
              </h2>
              <p className="mt-1 text-sm">
                Only verified clubs can publish trials, search players, or view applicant details.
                Once a platform administrator verifies {clubName}, applicant management will unlock.
              </p>
              <div className="mt-4 flex gap-2">
                <Button asChild size="sm">
                  <Link href="/trials/new">Create Draft Trial</Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href="/club/edit">Edit Club Page</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-pitch-700">
            Club Recruitment
          </p>
          <h1 className="font-display text-3xl font-bold uppercase text-pitch-900">
            {clubName} — Applicants ({filtered.length})
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/players/search">Scout Players</Link>
          </Button>
          <Button asChild variant="accent" size="sm">
            <Link href="/trials/new">Post New Trial</Link>
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-900">
          {error}
        </div>
      )}

      {/* Your Trials Summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {trials.map((t) => (
          <div key={t.id} className="flex items-center justify-between rounded-lg border bg-white p-3 text-sm">
            <div className="min-w-0">
              <Link href={`/trials/${t.id}`} className="truncate font-semibold text-pitch-900 hover:underline block">
                {t.title}
              </Link>
              <p className="text-xs text-muted-foreground">
                {t.status} · {formatDateShort(t.trialDate)}
              </p>
            </div>
            <Button asChild size="sm" variant="ghost">
              <Link href={`/trials/${t.id}/edit`}>Edit</Link>
            </Button>
          </div>
        ))}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="filter-trial">Trial</Label>
              <Select id="filter-trial" value={trialFilter} onChange={(e) => setTrialFilter(e.target.value)}>
                <option value="ALL">All Club Trials</option>
                {trials.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="filter-pos">Position</Label>
              <Select id="filter-pos" value={posFilter} onChange={(e) => setPosFilter(e.target.value)}>
                <option value="ALL">All Positions</option>
                {POSITIONS.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} — {p.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="filter-age">Age Group</Label>
              <Select id="filter-age" value={ageFilter} onChange={(e) => setAgeFilter(e.target.value)}>
                <option value="ALL">All Age Groups</option>
                {AGE_GROUP_FILTERS.map((ag) => (
                  <option key={ag} value={ag}>
                    {ag}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="filter-status">Status</Label>
              <Select id="filter-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="ALL">All Statuses</option>
                {APPLICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {APPLICATION_STATUS_LABELS[st]}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Applicants Table */}
      <Card>
        <CardHeader>
          <CardTitle>Applicant Review Table</CardTitle>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No applicants match these filters.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase tracking-wider text-muted-foreground">
                    <th className="py-2.5 pr-4">Player</th>
                    <th className="py-2.5 pr-4">Trial</th>
                    <th className="py-2.5 pr-4">Pos</th>
                    <th className="py-2.5 pr-4">Age / Region</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.applicationId} className="border-b last:border-b-0 align-top">
                      <td className="py-3 pr-4">
                        <Link
                          href={`/players/${row.playerProfileId}`}
                          className="font-semibold text-pitch-900 hover:underline"
                        >
                          {row.displayName}
                        </Link>
                        {row.isMinor && (
                          <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-pitch-700 ml-2">
                            <ShieldCheck className="h-3 w-3" />
                            U18 (Guardian)
                          </div>
                        )}
                        {row.note && (
                          <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                            &ldquo;{row.note}&rdquo;
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs">{row.trialTitle}</td>
                      <td className="py-3 pr-4">
                        <Badge variant="outline">
                          {row.primaryPosition}
                          {row.secondaryPosition ? `/${row.secondaryPosition}` : ""}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <div className="font-medium">{row.ageGroup}</div>
                        <div className="text-muted-foreground">{row.region}</div>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={row.status === "SHORTLISTED" ? "accent" : "secondary"}>
                          {APPLICATION_STATUS_LABELS[row.status as ApplicationStatus] ?? row.status}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {row.status === "SUBMITTED" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="accent"
                              disabled={busyId === row.applicationId}
                              onClick={() => updateStatus(row.applicationId, "SHORTLISTED")}
                            >
                              Shortlist
                            </Button>
                          )}
                          {(row.status === "SUBMITTED" || row.status === "SHORTLISTED") && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={busyId === row.applicationId}
                              onClick={() => updateStatus(row.applicationId, "INVITED")}
                            >
                              Invite
                            </Button>
                          )}
                          {(row.status === "SUBMITTED" ||
                            row.status === "SHORTLISTED" ||
                            row.status === "INVITED") && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === row.applicationId}
                              onClick={() => updateStatus(row.applicationId, "REJECTED")}
                            >
                              Reject
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setMsgTarget(row)}
                          >
                            <Mail className="h-3.5 w-3.5" />
                            Message
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Club Message Dialog */}
      <Dialog open={Boolean(msgTarget)} onOpenChange={(o) => !o && setMsgTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Send Update for {msgTarget?.displayName}
            </DialogTitle>
          </DialogHeader>
          {msgTarget?.isMinor && (
            <div className="rounded border border-pitch-900/15 bg-pitch-50 p-3 text-xs text-pitch-900">
              <strong>Safeguarding Routing:</strong> {msgTarget.displayName} is under 18. This
              message will be delivered to their linked <strong>Guardian</strong> (and visible
              read-only on the application timeline).
            </div>
          )}
          <form onSubmit={handleSendMessage} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="club-msg-body">Message</Label>
              <Textarea
                id="club-msg-body"
                required
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Session logistics, arrival instructions, or feedback..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setMsgTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={sendingMsg}>
                {sendingMsg ? "Sending..." : "Send Message"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
