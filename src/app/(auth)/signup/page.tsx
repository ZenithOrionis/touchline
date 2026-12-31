"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { COMPETITION_LEVELS, FOOTBALL_CATEGORIES, POSITIONS, REGIONS } from "@/lib/constants";

type SignupRole = "PLAYER" | "GUARDIAN" | "CLUB_ADMIN";

export default function SignupPage() {
  const router = useRouter();
  const [role, setRole] = React.useState<SignupRole>("PLAYER");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [dateOfBirth, setDateOfBirth] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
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
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          email,
          password,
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
        setError(data.error ?? "Could not create account");
        return;
      }

      if (role === "GUARDIAN") router.push("/guardian");
      else if (role === "CLUB_ADMIN") router.push("/club/edit");
      else router.push("/profile/edit");
      router.refresh();
    } catch {
      setError("Network error during sign-up");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl uppercase text-pitch-900">Create Account</CardTitle>
          <CardDescription>
            Choose your Touchline role. Date of birth is required for safeguarding and age-group placement.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-5 space-y-4">
            <GoogleSignInButton label="Continue with Google" />
            <div className="relative flex items-center">
              <div className="flex-grow border-t" />
              <span className="mx-3 shrink text-xs uppercase tracking-wider text-muted-foreground">
                or register with email
              </span>
              <div className="flex-grow border-t" />
            </div>
          </div>

          {/* Role selector */}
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
              start in <em>Pending Guardian Consent</em> — their profile stays hidden and trials are
              locked until a parent/guardian approves.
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
                <Label htmlFor="signup-name">
                  {role === "CLUB_ADMIN" ? "Your Full Name" : "Display Name"}
                </Label>
                <Input
                  id="signup-name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={role === "PLAYER" ? "e.g. Jordan Bell" : "e.g. Sarah Patel"}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signup-dob">Date of Birth</Label>
                <Input
                  id="signup-dob"
                  type="date"
                  required
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="signup-email">Email</Label>
                <Input
                  id="signup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signup-password">Password (min 8 chars)</Label>
                <Input
                  id="signup-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            {role === "PLAYER" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="signup-region">Region</Label>
                  <Select
                    id="signup-region"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                  >
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="signup-category">Football Category</Label>
                  <Select
                    id="signup-category"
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
                  <Label htmlFor="signup-pos">Primary Position</Label>
                  <Select
                    id="signup-pos"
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
                <p className="text-xs font-semibold uppercase tracking-wide text-pitch-800">
                  Club Details (Starts as Pending Verification)
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="club-name">Club Name</Label>
                    <Input
                      id="club-name"
                      required
                      value={clubName}
                      onChange={(e) => setClubName(e.target.value)}
                      placeholder="e.g. Elmbridge FC"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="club-region">Region</Label>
                    <Select
                      id="club-region"
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                    >
                      {REGIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="club-league">League</Label>
                    <Input
                      id="club-league"
                      required
                      value={clubLeague}
                      onChange={(e) => setClubLeague(e.target.value)}
                      placeholder="e.g. County Senior League"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="club-level">Competition Level</Label>
                    <Select
                      id="club-level"
                      value={clubLevel}
                      onChange={(e) => setClubLevel(e.target.value)}
                    >
                      {COMPETITION_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="club-location">Ground / Location</Label>
                  <Input
                    id="club-location"
                    required
                    value={clubLocation}
                    onChange={(e) => setClubLocation(e.target.value)}
                    placeholder="e.g. Elmbridge Sports Ground"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="club-desc">Description</Label>
                  <Textarea
                    id="club-desc"
                    value={clubDescription}
                    onChange={(e) => setClubDescription(e.target.value)}
                    placeholder="Tell players about your club, squads, and pathway."
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button type="submit" disabled={loading}>
                {loading ? "Creating account..." : "Create Account"}
              </Button>
              <p className="text-sm text-muted-foreground">
                Already registered?{" "}
                <Link href="/login" className="font-semibold text-pitch-900 underline">
                  Sign in
                </Link>
              </p>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
