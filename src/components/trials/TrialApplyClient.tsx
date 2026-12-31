"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function TrialApplyClient({
  trialId,
  viewerRole,
  alreadyApplied,
  existingApplicationStatus,
  eligibility,
}: {
  trialId: string;
  viewerRole: string | null;
  alreadyApplied: boolean;
  existingApplicationStatus: string | null;
  eligibility: {
    eligible: boolean;
    reasons: string[];
    ageOnTrialDate: number;
  } | null;
}) {
  const router = useRouter();
  const [note, setNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (!viewerRole) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Apply to This Trial</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            Sign in with a Player account to check your eligibility and submit an application.
          </p>
          <Button asChild variant="accent">
            <Link href="/login">Sign in to Apply</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (viewerRole !== "PLAYER") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Player Applications</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Only Player accounts can apply to trials.
        </CardContent>
      </Card>
    );
  }

  if (alreadyApplied) {
    return (
      <Card className="border-emerald-200 bg-emerald-50/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-emerald-950">
            <CheckCircle2 className="h-5 w-5 text-emerald-700" />
            Application Submitted ({existingApplicationStatus})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="text-emerald-900">
            You have already applied to this trial. Track status updates and club messages in My Applications.
          </p>
          <Button asChild size="sm">
            <Link href="/applications">View My Applications</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  async function handleApply(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/trials/${trialId}/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: note || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Application rejected");
        return;
      }
      router.push("/applications");
      router.refresh();
    } catch {
      setError("Network error submitting application");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Eligibility Check & Application</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {eligibility && (
          <div
            className={
              eligibility.eligible
                ? "rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950"
                : "rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-950"
            }
          >
            <div className="flex items-start gap-2.5">
              {eligibility.eligible ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
              )}
              <div>
                <p className="font-semibold">
                  {eligibility.eligible
                    ? `Eligible to apply (age on trial date: ${eligibility.ageOnTrialDate})`
                    : "You do not currently qualify for this trial"}
                </p>
                {!eligibility.eligible && (
                  <ul className="mt-1.5 list-disc pl-4 text-xs space-y-1">
                    {eligibility.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
            {error}
          </div>
        )}

        {eligibility?.eligible && (
          <form onSubmit={handleApply} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="apply-note">Optional Note to Coaches</Label>
              <Textarea
                id="apply-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={400}
                placeholder="Recent form, preferred role, availability..."
              />
            </div>
            <Button type="submit" variant="accent" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit Application"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
