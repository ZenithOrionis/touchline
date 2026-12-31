"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Mail, ShieldAlert, ShieldCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from "@/lib/constants";
import { formatDateShort } from "@/lib/utils";

interface GuardianLinkItem {
  linkId: string;
  playerUserId: string;
  playerProfileId: string;
  displayName: string;
  ageGroup: string;
  region: string;
  primaryPosition: string;
  consentStatus: string;
  applications: Array<{
    id: string;
    trialId: string;
    trialTitle: string;
    clubName: string;
    clubSlug: string;
    trialDate: string;
    status: string;
    clubMessages: Array<{
      id: string;
      eventType: string;
      message: string;
      sentToGuardian: boolean;
      createdAt: string;
    }>;
  }>;
}

export function GuardianDashboardClient({ links }: { links: GuardianLinkItem[] }) {
  const router = useRouter();
  const [inviteCode, setInviteCode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  async function handleLinkPlayer(e: React.FormEvent) {
    e.preventDefault();
    setBusy("link");
    setError(null);
    try {
      const res = await fetch("/api/guardian/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to link player");
        return;
      }
      setInviteCode("");
      router.refresh();
    } catch {
      setError("Network error linking player");
    } finally {
      setBusy(null);
    }
  }

  async function handleConsent(playerUserId: string, action: "APPROVE" | "WITHDRAW") {
    setBusy(playerUserId);
    setError(null);
    try {
      const res = await fetch("/api/guardian/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerUserId, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update consent");
        return;
      }
      router.refresh();
    } catch {
      setError("Network error updating consent");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge variant="secondary">Youth Safeguarding</Badge>
          <h1 className="mt-1.5 font-display text-3xl font-bold uppercase text-pitch-900">
            Guardian Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage consent for linked under-18 players, monitor trial applications, and read all club messages.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          {error}
        </div>
      )}

      {/* Link a minor player */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <UserPlus className="h-5 w-5 text-pitch-700" />
            Link Under-18 Player Account
          </CardTitle>
          <CardDescription>
            Enter the 8-character invite code shown on your child&apos;s Touchline account (e.g. RUBY2027).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLinkPlayer} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="guardian-invite-code">Player Invite Code</Label>
              <Input
                id="guardian-invite-code"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="e.g. RUBY2027"
                required
              />
            </div>
            <Button type="submit" disabled={busy === "link"}>
              {busy === "link" ? "Linking..." : "Link Player"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Linked Players */}
      {links.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No under-18 players linked yet. Ask your player for their invite code above.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {links.map((item) => {
            const approved = item.consentStatus === "APPROVED";
            return (
              <Card key={item.linkId} className="overflow-hidden">
                <CardHeader className="border-b bg-pitch-50/50">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-2xl">{item.displayName}</CardTitle>
                        <Badge variant="outline">{item.ageGroup}</Badge>
                        <Badge variant="outline">{item.primaryPosition}</Badge>
                        <Badge variant={approved ? "success" : "warning"}>
                          {approved ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Consent Approved
                            </>
                          ) : (
                            <>
                              <ShieldAlert className="h-3.5 w-3.5" />
                              {item.consentStatus === "WITHDRAWN"
                                ? "Consent Withdrawn"
                                : "Consent Pending"}
                            </>
                          )}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Region: {item.region} ·{" "}
                        {approved
                          ? "Visible to verified clubs only (DOB & contact hidden)."
                          : "Profile completely hidden; cannot apply to trials."}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/players/${item.playerProfileId}`}>View Card</Link>
                      </Button>
                      {approved ? (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={busy === item.playerUserId}
                          onClick={() => handleConsent(item.playerUserId, "WITHDRAW")}
                        >
                          Withdraw Consent
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="accent"
                          size="sm"
                          disabled={busy === item.playerUserId}
                          onClick={() => handleConsent(item.playerUserId, "APPROVE")}
                        >
                          <ShieldCheck className="h-4 w-4" />
                          Approve Consent
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-5 space-y-4">
                  <h3 className="font-display text-lg font-bold uppercase text-pitch-900">
                    Trial Applications & Club Messages ({item.applications.length})
                  </h3>

                  {item.applications.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No trial applications yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {item.applications.map((app) => (
                        <div key={app.id} className="rounded-md border p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <Link
                                href={`/trials/${app.trialId}`}
                                className="font-semibold text-pitch-900 hover:underline"
                              >
                                {app.trialTitle}
                              </Link>
                              <p className="text-xs text-muted-foreground">
                                {app.clubName} · Trial date {formatDateShort(app.trialDate)}
                              </p>
                            </div>
                            <Badge variant="secondary">
                              {APPLICATION_STATUS_LABELS[app.status as ApplicationStatus] ?? app.status}
                            </Badge>
                          </div>

                          {app.clubMessages.length > 0 && (
                            <div className="mt-3 space-y-2 border-t pt-3">
                              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-pitch-700">
                                <Mail className="h-3.5 w-3.5" />
                                Application Updates & Club Messages (Routed to Guardian)
                              </p>
                              {app.clubMessages.map((msg) => (
                                <div
                                  key={msg.id}
                                  className="rounded bg-pitch-50 px-3 py-2 text-xs text-pitch-950"
                                >
                                  <p>{msg.message}</p>
                                  <p className="mt-1 text-[11px] text-muted-foreground">
                                    {formatDateShort(msg.createdAt)}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
