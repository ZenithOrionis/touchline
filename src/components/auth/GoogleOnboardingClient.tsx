"use client";

import * as React from "react";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { COMPETITION_LEVELS, FOOTBALL_CATEGORIES, POSITIONS, REGIONS } from "@/lib/constants";

type OnboardingRole = "PLAYER" | "GUARDIAN" | "CLUB_ADMIN";

export function GoogleOnboardingClient({
  email,
  suggestedName,
}: {
  email: string;
  suggestedName: string;
}) {
  const [role, setRole] = React.useState<OnboardingRole>("PLAYER");
  const [displayName, setDisplayName] = React.useState(suggestedName);
  const [dateOfBirth, setDateOfBirth] = React.useState("");
  const [region, setRegion] = React.useState<string>(REGIONS[0]);
  const [footballCategory, setFootballCategory] = React.useState<string>("MENS");
  const [primaryPosition, setPrimaryPosition] = React.useState<string>("CM");
  const [clubName, setClubName] = React.useState("");
  const [clubLeague, setClubLeague] = React.useState("");
  const [clubLevel, setClubLevel] = React.useState<string>("Regional Amateur");
  const [clubLocation, setClubLocation] = React.useState("");
  const [clubDescription, setClubDescription] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/google/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          dateOfBirth,
          displayName,
          region,
          footballCategory,
          primaryPosition,
          clubName: role === "CLUB_ADMIN" ? clubName : undefined,
          clubLeague: role === "CLUB_ADMIN" ? clubLeague : undefined,
          clubLevel: role === "CLUB_ADMIN" ? clubLevel : undefined,
          clubLocation: role === "CLUB_ADMIN" ? clubLocation : undefined,
          clubDescription: role === "CLUB_ADMIN" ? clubDescription : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not complete Google sign-up");
        setLoading(false);
        return;
      }

      // Full navigation prevents duplicate submit or App Router refresh racing after the pending cookie is cleared
      if (role === "GUARDIAN") window.location.assign("/guardian");
      else if (role === "CLUB_ADMIN") window.location.assign("/club/edit");
      else window.location.assign("/profile/edit");
    } catch {
      setError("Network error completing Google sign-up");
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">Google Verified</Badge>
            <span className="text-xs font-mono text-muted-foreground">{email}</span>
          </div>
          <CardTitle className="mt-1 text-3xl uppercase text-pitch-900">
            Finish Your Touchline Profile
          </CardTitle>
          <CardDescription>
            Choose your Touchline role and enter your date of birth so safeguarding rules can be applied.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div role="tablist" aria-label="Account role" className="mb-6 grid grid-cols-3 gap-2 rounded-lg bg-pitch-50 p-1">
            {(
              [
                { value: "PLAYER", label: "Player" },
                { value: "CLUB_ADMIN", label: "Club" },
                { value: "GUARDIAN", label: "Guardian" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={role === tab.value}
                onClick={() => setRole(tab.value)}
                className={
                  role === tab.value
                    ? "rounded-md bg-pitch-900 px-3 py-2 text-sm font-bold text-chalk"
                    : "rounded-md px-3 py-2 text-sm font-semibold text-pitch-800 hover:bg-white"
                }
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="mb-5 flex items-start gap-2.5 rounded-md border border-pitch-900/15 bg-pitch-50 p-3 text-xs text-pitch-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-pitch-700" />
            <div>
              <strong>Safeguarding rules:</strong> Under-13s cannot register. Players aged 13–17
              start in <em>Pending Guardian Consent</em> until a parent or guardian approves.
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="google-name">
                  {role === "CLUB_ADMIN" ? "Your Full Name" : "Display Name"}
                </Label>
                <Input
                  id="google-name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="google-dob">Date of Birth</Label>
                <Input
                  id="google-dob"
                  type="date"
                  required
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                />
              </div>
            </div>

            {role === "PLAYER" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="google-region">Region</Label>
                  <Select id="google-region" value={region} onChange={(e) => setRegion(e.target.value)}>
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="google-category">Football Category</Label>
                  <Select
                    id="google-category"
                    value={footballCategory}
                    onChange={(e) => setFootballCategory(e.target.value)}
                  >
                    {FOOTBALL_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat === "MENS" ? "Men's / Boys'" : "Women's / Girls'"}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="google-pos">Primary Position</Label>
                  <Select
                    id="google-pos"
                    value={primaryPosition}
                    onChange={(e) => setPrimaryPosition(e.target.value)}
                  >
                    {POSITIONS.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} — {p.label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            )}

            {role === "CLUB_ADMIN" && (
              <div className="space-y-4 rounded-md border bg-pitch-50/40 p-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="g-club-name">Club Name</Label>
                    <Input id="g-club-name" required value={clubName} onChange={(e) => setClubName(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="g-club-region">Region</Label>
                    <Select id="g-club-region" value={region} onChange={(e) => setRegion(e.target.value)}>
                      {REGIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="g-club-league">League</Label>
                    <Input id="g-club-league" required value={clubLeague} onChange={(e) => setClubLeague(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="g-club-level">Competition Level</Label>
                    <Select id="g-club-level" value={clubLevel} onChange={(e) => setClubLevel(e.target.value)}>
                      {COMPETITION_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="g-club-location">Ground / Location</Label>
                  <Input id="g-club-location" required value={clubLocation} onChange={(e) => setClubLocation(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="g-club-desc">Description</Label>
                  <Textarea id="g-club-desc" value={clubDescription} onChange={(e) => setClubDescription(e.target.value)} />
                </div>
              </div>
            )}

            <Button type="submit" disabled={loading}>
              {loading ? "Finishing sign-up..." : "Complete Account"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
