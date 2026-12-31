"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NonPaymentNotice } from "@/components/trials/NonPaymentNotice";
import {
  COMPETITION_LEVELS,
  POSITIONS,
  REGIONS,
  TRIAL_GENDERS,
  TRIAL_STATUSES,
} from "@/lib/constants";

interface TrialFormProps {
  mode: "create" | "edit";
  clubVerified: boolean;
  squads: Array<{ id: string; name: string }>;
  initial?: {
    id: string;
    title: string;
    squadId: string | null;
    positionsWanted: string[];
    ageMin: number;
    ageMax: number;
    ageGroupLabel: string;
    genderCategory: string;
    competitionLevel: string;
    region: string;
    trialDate: string;
    trialTime: string;
    venue: string;
    placesCount: number;
    deadline: string;
    whatToBring: string;
    status: string;
  };
}

export function TrialFormClient({
  mode,
  clubVerified,
  squads,
  initial,
}: TrialFormProps) {
  const router = useRouter();
  const [title, setTitle] = React.useState(initial?.title ?? "");
  const [squadId, setSquadId] = React.useState(initial?.squadId ?? "");
  const [positionsWanted, setPositionsWanted] = React.useState<string[]>(
    initial?.positionsWanted ?? ["ANY"]
  );
  const [ageMin, setAgeMin] = React.useState(String(initial?.ageMin ?? 18));
  const [ageMax, setAgeMax] = React.useState(String(initial?.ageMax ?? 26));
  const [ageGroupLabel, setAgeGroupLabel] = React.useState(
    initial?.ageGroupLabel ?? "Senior (18–26)"
  );
  const [genderCategory, setGenderCategory] = React.useState(
    initial?.genderCategory ?? "MENS"
  );
  const [competitionLevel, setCompetitionLevel] = React.useState(
    initial?.competitionLevel ?? "Semi-Professional"
  );
  const [region, setRegion] = React.useState(initial?.region ?? "Greater London");
  const [trialDate, setTrialDate] = React.useState(initial?.trialDate ?? "");
  const [trialTime, setTrialTime] = React.useState(initial?.trialTime ?? "19:00");
  const [venue, setVenue] = React.useState(initial?.venue ?? "");
  const [placesCount, setPlacesCount] = React.useState(
    String(initial?.placesCount ?? 18)
  );
  const [deadline, setDeadline] = React.useState(initial?.deadline ?? "");
  const [whatToBring, setWhatToBring] = React.useState(
    initial?.whatToBring ?? "Football boots, shin pads, water bottle."
  );
  const [status, setStatus] = React.useState(
    initial?.status ?? (clubVerified ? "OPEN" : "DRAFT")
  );
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  function togglePosition(code: string) {
    if (code === "ANY") {
      setPositionsWanted(["ANY"]);
      return;
    }
    setPositionsWanted((prev) => {
      const cleaned = prev.filter((p) => p !== "ANY");
      if (cleaned.includes(code)) {
        const next = cleaned.filter((p) => p !== code);
        return next.length === 0 ? ["ANY"] : next;
      }
      return [...cleaned, code];
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const endpoint = mode === "create" ? "/api/trials" : `/api/trials/${initial!.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          squadId: squadId || null,
          positionsWanted,
          ageMin: Number(ageMin),
          ageMax: Number(ageMax),
          ageGroupLabel,
          genderCategory,
          competitionLevel,
          region,
          trialDate,
          trialTime,
          venue,
          placesCount: Number(placesCount),
          deadline,
          whatToBring,
          status,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save trial");
        return;
      }

      router.push(`/trials/${data.trial.id}`);
      router.refresh();
    } catch {
      setError("Network error saving trial");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-5">
      <div>
        <h1 className="font-display text-3xl font-bold uppercase text-pitch-900">
          {mode === "create" ? "Post New Trial" : "Edit Trial"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Trials have no fee field. Player eligibility is checked automatically against age on trial date, positions, and guardian consent.
        </p>
      </div>

      <NonPaymentNotice />

      {!clubVerified && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <strong>Club Verification Required to Publish:</strong> Your club is not verified yet. You may save a <strong>Draft</strong> trial, but publishing to <strong>Open</strong> is blocked by the server until a platform admin verifies your club.
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Trial Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="trial-title">Trial Title</Label>
                <Input
                  id="trial-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. First Team Summer Midfield Trial"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-squad">Squad (optional)</Label>
                <Select id="trial-squad" value={squadId} onChange={(e) => setSquadId(e.target.value)}>
                  <option value="">Club-wide / Unassigned</option>
                  {squads.map((sq) => (
                    <option key={sq.id} value={sq.id}>
                      {sq.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-status">Status</Label>
                <Select id="trial-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                  {TRIAL_STATUSES.map((st) => (
                    <option key={st} value={st} disabled={!clubVerified && st === "OPEN"}>
                      {st}
                      {!clubVerified && st === "OPEN" ? " (Verified clubs only)" : ""}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-gender">Gender Category</Label>
                <Select
                  id="trial-gender"
                  value={genderCategory}
                  onChange={(e) => setGenderCategory(e.target.value)}
                >
                  {TRIAL_GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g === "MENS" ? "Men's / Boys'" : g === "WOMENS" ? "Women's / Girls'" : "Mixed"}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-level">Competition Level</Label>
                <Select
                  id="trial-level"
                  value={competitionLevel}
                  onChange={(e) => setCompetitionLevel(e.target.value)}
                >
                  {COMPETITION_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-age-min">Min Age (on trial date)</Label>
                <Input
                  id="trial-age-min"
                  type="number"
                  min={13}
                  max={45}
                  required
                  value={ageMin}
                  onChange={(e) => setAgeMin(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-age-max">Max Age (on trial date)</Label>
                <Input
                  id="trial-age-max"
                  type="number"
                  min={13}
                  max={45}
                  required
                  value={ageMax}
                  onChange={(e) => setAgeMax(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-age-label">Age Range Label</Label>
                <Input
                  id="trial-age-label"
                  required
                  value={ageGroupLabel}
                  onChange={(e) => setAgeGroupLabel(e.target.value)}
                  placeholder="e.g. U16–U18 or Senior (18–26)"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-region">Region</Label>
                <Select id="trial-region" value={region} onChange={(e) => setRegion(e.target.value)}>
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-date">Trial Date</Label>
                <Input
                  id="trial-date"
                  type="date"
                  required
                  value={trialDate}
                  onChange={(e) => setTrialDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-time">Kick-off / Start Time</Label>
                <Input
                  id="trial-time"
                  required
                  value={trialTime}
                  onChange={(e) => setTrialTime(e.target.value)}
                  placeholder="19:00"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-venue">Venue</Label>
                <Input
                  id="trial-venue"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="Alderwick Park Pitch 1"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-places">Number of Places</Label>
                <Input
                  id="trial-places"
                  type="number"
                  min={1}
                  max={200}
                  required
                  value={placesCount}
                  onChange={(e) => setPlacesCount(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trial-deadline">Application Deadline</Label>
                <Input
                  id="trial-deadline"
                  type="date"
                  required
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Positions Wanted</Label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => togglePosition("ANY")}
                  className={
                    positionsWanted.includes("ANY")
                      ? "rounded-full bg-pitch-900 px-3 py-1 text-xs font-bold text-volt"
                      : "rounded-full border px-3 py-1 text-xs font-semibold hover:bg-pitch-50"
                  }
                >
                  ALL / ANY
                </button>
                {POSITIONS.map((p) => {
                  const selected = positionsWanted.includes(p.code);
                  return (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => togglePosition(p.code)}
                      className={
                        selected
                          ? "rounded-full bg-pitch-900 px-3 py-1 text-xs font-bold text-volt"
                          : "rounded-full border px-3 py-1 text-xs font-semibold hover:bg-pitch-50"
                      }
                    >
                      {p.code}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trial-bring">What to Bring</Label>
              <Textarea
                id="trial-bring"
                required
                value={whatToBring}
                onChange={(e) => setWhatToBring(e.target.value)}
              />
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : mode === "create" ? "Save Trial" : "Update Trial"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
