"use client";

import * as React from "react";
import Link from "next/link";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ReportTargetType } from "@/lib/constants";

export function ReportDialog({
  targetType,
  targetId,
  targetLabel,
  isAuthenticated,
  compact = false,
}: {
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  isAuthenticated: boolean;
  compact?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [details, setDetails] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType, targetId, reason, details }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to submit report");
        return;
      }
      setSubmitted(true);
      setReason("");
      setDetails("");
    } catch {
      setError("Network error submitting report");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setSubmitted(false);
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-muted-foreground hover:text-destructive"
        >
          <Flag className="h-3.5 w-3.5" />
          {!compact && <span>Report</span>}
          {compact && <span className="sr-only">Report {targetLabel}</span>}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report {targetLabel}</DialogTitle>
        </DialogHeader>

        {!isAuthenticated ? (
          <div className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Please sign in to submit a safeguarding or moderation report to the platform admin queue.
            </p>
            <Button asChild>
              <Link href="/login">Sign in to Report</Link>
            </Button>
          </div>
        ) : submitted ? (
          <div className="space-y-3 text-sm">
            <p className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
              Report submitted to the Touchline moderation queue. Thank you for helping keep football safe.
            </p>
            <Button type="button" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                {error}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor={`report-reason-${targetId}`}>Reason</Label>
              <Input
                id={`report-reason-${targetId}`}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Fee requested, safeguarding concern, false claim"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`report-details-${targetId}`}>Details (optional)</Label>
              <Textarea
                id={`report-details-${targetId}`}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Provide context for the platform admin..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={submitting}>
                {submitting ? "Submitting..." : "Submit Report"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
