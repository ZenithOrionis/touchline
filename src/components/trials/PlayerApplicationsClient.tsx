"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, Clock, Mail } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from "@/lib/constants";
import { formatDateShort } from "@/lib/utils";

interface PlayerAppItem {
  id: string;
  trialId: string;
  trialTitle: string;
  trialDate: string;
  clubName: string;
  clubSlug: string;
  status: string;
  note: string | null;
  createdAt: string;
  events: Array<{
    id: string;
    eventType: string;
    fromStatus: string | null;
    toStatus: string | null;
    message: string | null;
    sentToGuardian: boolean;
    createdAt: string;
  }>;
}

export function PlayerApplicationsClient({
  applications,
  isMinor,
}: {
  applications: PlayerAppItem[];
  isMinor: boolean;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function updateStatus(appId: string, status: ApplicationStatus) {
    setBusyId(appId);
    setError(null);
    try {
      const res = await fetch(`/api/applications/${appId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update application");
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-3.5 py-5 sm:px-6 sm:py-8 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase text-pitch-900">
            My Trial Applications
          </h1>
          <p className="text-sm text-muted-foreground">
            Track status changes and club messages across every trial you have applied to.
          </p>
        </div>
        <Button asChild variant="accent" size="sm">
          <Link href="/trials">Find Trials</Link>
        </Button>
      </div>

      {isMinor && (
        <div className="rounded-lg border border-pitch-900/15 bg-pitch-50 px-4 py-3 text-xs text-pitch-900">
          <strong>Under-18 Safeguarding:</strong> Club messages about your applications are sent to your linked guardian. You can read them below in your timeline.
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-900">
          {error}
        </div>
      )}

      {applications.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              You have not applied to any trials yet.
            </p>
            <Button asChild>
              <Link href="/trials">Browse Open Trials</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {applications.map((app) => {
            const canWithdraw = ["SUBMITTED", "SHORTLISTED", "INVITED"].includes(app.status);
            const isInvited = app.status === "INVITED";
            const badgeVariant =
              app.status === "ACCEPTED" || app.status === "INVITED"
                ? "success"
                : app.status === "SHORTLISTED"
                  ? "accent"
                  : app.status === "REJECTED" || app.status === "DECLINED"
                    ? "destructive"
                    : "secondary";

            return (
              <Card key={app.id}>
                <CardHeader className="border-b pb-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <Link
                        href={`/clubs/${app.clubSlug}`}
                        className="text-xs font-bold uppercase tracking-wider text-pitch-700 hover:underline"
                      >
                        {app.clubName}
                      </Link>
                      <CardTitle className="mt-0.5 text-xl">
                        <Link href={`/trials/${app.trialId}`} className="hover:underline">
                          {app.trialTitle}
                        </Link>
                      </CardTitle>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Calendar className="h-3.5 w-3.5" />
                        Trial Date: {formatDateShort(app.trialDate)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={badgeVariant}>
                        {APPLICATION_STATUS_LABELS[app.status as ApplicationStatus] ?? app.status}
                      </Badge>
                      {isInvited && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="accent"
                            disabled={busyId === app.id}
                            onClick={() => updateStatus(app.id, "ACCEPTED")}
                          >
                            Accept Invite
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === app.id}
                            onClick={() => updateStatus(app.id, "DECLINED")}
                          >
                            Decline
                          </Button>
                        </>
                      )}
                      {canWithdraw && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busyId === app.id}
                          onClick={() => updateStatus(app.id, "WITHDRAWN")}
                        >
                          Withdraw
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-3">
                  {app.note && (
                    <p className="rounded bg-pitch-50/70 px-3 py-2 text-xs text-pitch-900">
                      <strong>Your note:</strong> {app.note}
                    </p>
                  )}

                  <div>
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Status Timeline
                    </p>
                    <ol className="space-y-2 border-l-2 border-pitch-200 pl-4">
                      {app.events.map((ev) => (
                        <li key={ev.id} className="relative text-xs">
                          <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-pitch-700" />
                          <div className="flex flex-wrap items-center gap-2 font-semibold text-pitch-900">
                            {ev.eventType === "CLUB_MESSAGE" ? (
                              <span className="inline-flex items-center gap-1 text-pitch-800">
                                <Mail className="h-3.5 w-3.5" />
                                Club Message {ev.sentToGuardian ? "(Sent to Guardian)" : ""}
                              </span>
                            ) : (
                              <span>
                                {ev.toStatus
                                  ? APPLICATION_STATUS_LABELS[ev.toStatus as ApplicationStatus] ??
                                    ev.toStatus
                                  : "Update"}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 font-normal text-muted-foreground">
                              <Clock className="h-3 w-3" />
                              {formatDateShort(ev.createdAt)}
                            </span>
                          </div>
                          {ev.message && (
                            <p className="mt-0.5 text-muted-foreground">{ev.message}</p>
                          )}
                        </li>
                      ))}
                    </ol>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
