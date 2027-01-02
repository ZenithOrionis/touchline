"use client";

import * as React from "react";
import Link from "next/link";
import { MailCheck, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { RegionSelector } from "@/components/shared/RegionSelector";
import { COMPETITION_LEVELS, FOOTBALL_CATEGORIES, POSITIONS } from "@/lib/constants";
import { DEFAULT_REGION } from "@/lib/india-locations";

type SignupRole = "PLAYER" | "GUARDIAN" | "CLUB_ADMIN";

function getPostSignupDestination(targetRole: string): string {
  if (targetRole === "GUARDIAN") return "/guardian";
  if (targetRole === "CLUB_ADMIN") return "/club/edit";
  return "/profile/edit";
}

export function SignupClient() {
  const [role, setRole] = React.useState<SignupRole>("PLAYER");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [dateOfBirth, setDateOfBirth] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [region, setRegion] = React.useState<string>(DEFAULT_REGION);
  const [footballCategory, setFootballCategory] = React.useState<string>("MENS");
  const [primaryPosition, setPrimaryPosition] = React.useState<string>("CM");
  const [clubName, setClubName] = React.useState("");
  const [clubLeague, setClubLeague] = React.useState("");
  const [clubLevel, setClubLevel] = React.useState<string>("Regional Amateur");
  const [clubLocation, setClubLocation] = React.useState("");
  const [clubDescription, setClubDescription] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  // OTP Verification state
  const [challengeId, setChallengeId] = React.useState<string | null>(null);
  const [maskedEmail, setMaskedEmail] = React.useState<string>("");
  const [verifyRole, setVerifyRole] = React.useState<string>("PLAYER");
  const [otpCode, setOtpCode] = React.useState("");
  const [verifyingOtp, setVerifyingOtp] = React.useState(false);
  const [resendingOtp, setResendingOtp] = React.useState(false);
  const [cooldownSeconds, setCooldownSeconds] = React.useState(0);
  const [otpStatus, setOtpStatus] = React.useState<string | null>(null);

  // Restore OTP challenge if user reloads /signup?verify=...
  React.useEffect(() => {
    const verifyParam = new URLSearchParams(window.location.search).get("verify");
    if (!verifyParam) return;
    let active = true;
    void (async () => {
      try {
        const res = await fetch(
          `/api/auth/verify-otp?challengeId=${encodeURIComponent(verifyParam)}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          if (active) {
            window.history.replaceState({}, "", "/signup");
          }
          return;
        }
        const data = (await res.json()) as {
          challengeId: string;
          emailMasked: string;
          role: string;
          expired: boolean;
          cooldownSeconds: number;
        };
        if (!active) return;
        setChallengeId(data.challengeId);
        setMaskedEmail(data.emailMasked);
        setVerifyRole(data.role);
        setCooldownSeconds(data.cooldownSeconds ?? 0);
        if (data.expired) {
          setError("Your previous verification code expired. Tap Resend code to receive a fresh OTP.");
        }
      } catch {
        // Ignore network error restoring challenge
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Countdown timer for Resend OTP cooldown
  React.useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const id = window.setTimeout(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [cooldownSeconds]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setOtpStatus(null);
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

      if (data.verificationRequired && data.challengeId) {
        setChallengeId(data.challengeId);
        setMaskedEmail(data.emailMasked || email);
        setVerifyRole(data.role || role);
        setCooldownSeconds(typeof data.cooldownSeconds === "number" ? data.cooldownSeconds : 60);
        setOtpCode("");
        setOtpStatus("Verification OTP sent! Check your inbox (and spam folder).");
        window.history.replaceState(
          {},
          "",
          `/signup?verify=${encodeURIComponent(data.challengeId)}`
        );
        return;
      }

      window.location.assign(getPostSignupDestination(data.role || role));
    } catch {
      setError("Network error during sign-up");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!challengeId) return;
    setVerifyingOtp(true);
    setError(null);
    setOtpStatus(null);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId,
          otp: otpCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Verification failed");
        return;
      }

      window.location.assign(getPostSignupDestination(data.role || verifyRole));
    } catch {
      setError("Network error verifying OTP");
    } finally {
      setVerifyingOtp(false);
    }
  }

  async function handleResendOtp() {
    if (!challengeId || resendingOtp || cooldownSeconds > 0) return;
    setResendingOtp(true);
    setError(null);
    setOtpStatus(null);
    try {
      const res = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not resend verification code");
        return;
      }
      setCooldownSeconds(typeof data.cooldownSeconds === "number" ? data.cooldownSeconds : 60);
      setOtpCode("");
      setOtpStatus("A new 6-digit verification code has been sent to your email.");
    } catch {
      setError("Network error resending verification code");
    } finally {
      setResendingOtp(false);
    }
  }

  if (challengeId) {
    return (
      <div className="mx-auto w-full max-w-lg px-3.5 py-6 sm:px-6 sm:py-12">
        <Card>
          <CardHeader className="space-y-2">
            <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-pitch-700/20 bg-pitch-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-pitch-800">
              <MailCheck className="h-3.5 w-3.5 text-pitch-700" />
              Email Verification Required
            </div>
            <CardTitle className="text-2xl uppercase text-pitch-900 sm:text-3xl">
              Enter 6-Digit OTP
            </CardTitle>
            <CardDescription>
              We sent a verification code to{" "}
              <strong className="text-pitch-900">{maskedEmail || email}</strong>. The code expires in 10 minutes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {otpStatus && (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
                {otpStatus}
              </div>
            )}

            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="signup-otp">Verification Code</Label>
                <Input
                  id="signup-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  autoFocus
                  value={otpCode}
                  onChange={(e) =>
                    setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="123456"
                  className="h-12 text-center font-mono text-2xl font-bold tracking-[0.45em]"
                />
              </div>

              <Button
                type="submit"
                variant="accent"
                disabled={verifyingOtp || otpCode.length !== 6}
                className="w-full"
              >
                {verifyingOtp ? "Verifying..." : "Verify & Activate Account"}
              </Button>
            </form>

            <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={resendingOtp || cooldownSeconds > 0}
                onClick={handleResendOtp}
                className="gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {resendingOtp
                  ? "Sending..."
                  : cooldownSeconds > 0
                    ? `Resend in ${cooldownSeconds}s`
                    : "Resend OTP"}
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setChallengeId(null);
                  setOtpCode("");
                  setError(null);
                  setOtpStatus(null);
                  window.history.replaceState({}, "", "/signup");
                }}
                className="text-xs text-muted-foreground"
              >
                Use a different email
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-3.5 py-5 sm:px-6 sm:py-10">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl uppercase text-pitch-900 sm:text-3xl">Create Account</CardTitle>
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
              <div className="space-y-4">
                <RegionSelector
                  idPrefix="signup-player-region"
                  value={region}
                  onChange={setRegion}
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  <div className="sm:col-span-2">
                    <RegionSelector
                      idPrefix="signup-club-region"
                      value={region}
                      onChange={setRegion}
                    />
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

            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <Button type="submit" disabled={loading} className="w-full sm:w-auto">
                {loading ? "Sending verification OTP..." : "Create Account"}
              </Button>
              <p className="text-center text-sm text-muted-foreground sm:text-left">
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
