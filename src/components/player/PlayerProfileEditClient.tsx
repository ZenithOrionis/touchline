"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Crop, ShieldCheck, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImageCropDialog } from "@/components/shared/ImageCropDialog";
import { fetchImageUrlAsFile, uploadImageFile } from "@/lib/upload-client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AVAILABILITY_OPTIONS,
  COMPETITION_LEVELS,
  FOOTBALL_CATEGORIES,
  POSITIONS,
  PREFERRED_FEET,
} from "@/lib/constants";
import { NATIONALITIES } from "@/lib/nationalities";
import { RegionSelector } from "@/components/shared/RegionSelector";
import type { SafePlayerProfileDTO } from "@/lib/safeguarding";
import type { ScoutingCardAchievementItem, ScoutingCardCareerItem } from "./ScoutingCard";
import { formatDateShort } from "@/lib/utils";

export function PlayerProfileEditClient({
  profile,
  career,
  achievements,
  completeness,
}: {
  profile: SafePlayerProfileDTO;
  career: ScoutingCardCareerItem[];
  achievements: ScoutingCardAchievementItem[];
  completeness: { percent: number; missing: string[] };
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = React.useState(profile.displayName);
  const [region, setRegion] = React.useState(profile.region);
  const [footballCategory, setFootballCategory] = React.useState(profile.footballCategory);
  const [primaryPosition, setPrimaryPosition] = React.useState(profile.primaryPosition);
  const [secondaryPosition, setSecondaryPosition] = React.useState(profile.secondaryPosition ?? "");
  const [preferredFoot, setPreferredFoot] = React.useState(profile.preferredFoot);
  const [availability, setAvailability] = React.useState(profile.availability);
  const [nationality, setNationality] = React.useState(profile.nationality ?? "");
  const [heightCm, setHeightCm] = React.useState(profile.heightCm ? String(profile.heightCm) : "");
  const [weightKg, setWeightKg] = React.useState(profile.weightKg ? String(profile.weightKg) : "");
  const [bio, setBio] = React.useState(profile.bio ?? "");
  const [avatarUrl, setAvatarUrl] = React.useState(profile.avatarUrl ?? "");

  // Career form
  const [clubName, setClubName] = React.useState("");
  const [season, setSeason] = React.useState("2025/26");
  const [competitionLevel, setCompetitionLevel] = React.useState<string>("Regional Amateur");
  const [appearances, setAppearances] = React.useState("0");
  const [goals, setGoals] = React.useState("0");
  const [assists, setAssists] = React.useState("0");
  const [cleanSheets, setCleanSheets] = React.useState("0");

  // Achievement form
  const [achTitle, setAchTitle] = React.useState("");
  const [achDate, setAchDate] = React.useState("");
  const [achDesc, setAchDesc] = React.useState("");
  const [achVideoUrl, setAchVideoUrl] = React.useState("");
  const [achImageUrl, setAchImageUrl] = React.useState("");

  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [cropRequest, setCropRequest] = React.useState<{
    file: File;
    target: "avatar" | "achievement";
  } | null>(null);
  const avatarInputRef = React.useRef<HTMLInputElement>(null);
  const achInputRef = React.useRef<HTMLInputElement>(null);

  async function uploadImage(file: File, target: "avatar" | "achievement") {
    setError(null);
    setCropRequest(null);
    const result = await uploadImageFile(file);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (target === "avatar") setAvatarUrl(result.url);
    else setAchImageUrl(result.url);
    if (avatarInputRef.current) avatarInputRef.current.value = "";
    if (achInputRef.current) achInputRef.current.value = "";
  }

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          region,
          footballCategory,
          primaryPosition,
          secondaryPosition: secondaryPosition || null,
          preferredFoot,
          availability,
          bio: bio || null,
          avatarUrl: avatarUrl || null,
          nationality: profile.isMinor ? null : nationality || null,
          heightCm: profile.isMinor || !heightCm ? null : Number(heightCm),
          weightKg: profile.isMinor || !weightKg ? null : Number(weightKg),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not update profile");
        return;
      }
      setStatusMsg("Scouting card saved.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleAddCareer(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/profile/career", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clubName,
        season,
        competitionLevel,
        appearances: Number(appearances),
        goals: Number(goals),
        assists: Number(assists),
        cleanSheets: Number(cleanSheets),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Failed to add career entry");
      return;
    }
    setClubName("");
    router.refresh();
  }

  async function handleDeleteCareer(id: string) {
    await fetch(`/api/profile/career/${id}`, { method: "DELETE" });
    router.refresh();
  }

  async function handleAddAchievement(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/profile/achievements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: achTitle,
        date: achDate,
        description: achDesc,
        imageUrl: achImageUrl || null,
        videoUrl: achVideoUrl || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Failed to add achievement");
      return;
    }
    setAchTitle("");
    setAchDate("");
    setAchDesc("");
    setAchVideoUrl("");
    setAchImageUrl("");
    router.refresh();
  }

  async function handleDeleteAchievement(id: string) {
    await fetch(`/api/profile/achievements/${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-4xl px-3.5 py-5 sm:px-6 sm:py-8 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase text-pitch-900 sm:text-3xl">
            Edit Player Profile & Football CV
          </h1>
          <p className="text-sm text-muted-foreground">
            Completeness: <strong>{completeness.percent}%</strong>
            {completeness.missing.length > 0 && ` · Missing: ${completeness.missing.join(", ")}`}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href={`/players/${profile.id}`}>View Public Card</Link>
        </Button>
      </div>

      {profile.isMinor && (
        <div className="rounded-lg border border-pitch-900/20 bg-pitch-50 p-4 text-sm text-pitch-950">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-pitch-700" />
            <div>
              <p className="font-semibold">
                Under-18 Safeguarding ({profile.ageGroup}) — Consent Status: {profile.consentStatus}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Nationality, height, weight, date of birth, and contact details are hidden for under-18 players.
                {profile.inviteCode && (
                  <>
                    {" "}
                    Share invite code <strong className="font-mono text-pitch-900">{profile.inviteCode}</strong> with your parent or guardian so they can manage consent in the Guardian Dashboard.
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-900">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {statusMsg}
        </div>
      )}

      {/* Scouting Card Form */}
      <Card>
        <CardHeader>
          <CardTitle>Scouting Card Details</CardTitle>
          <CardDescription>Keep your position, region, and availability current.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleProfileSave} className="space-y-4">
            <div className="flex flex-wrap items-center gap-4">
              <img
                src={avatarUrl || profile.avatarUrl || ""}
                alt="Profile avatar preview"
                className="h-16 w-16 rounded-lg border object-cover object-top"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor="avatar-upload" className="cursor-pointer inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-pitch-50">
                  <Upload className="h-3.5 w-3.5" />
                  Upload Photo (PNG/JPEG/WebP)
                </Label>
                <input
                  ref={avatarInputRef}
                  id="avatar-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setCropRequest({ file, target: "avatar" });
                  }}
                />
                {avatarUrl && !avatarUrl.startsWith("data:image/svg+xml") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const f = await fetchImageUrlAsFile(avatarUrl, "avatar");
                      if (f) setCropRequest({ file: f, target: "avatar" });
                    }}
                    className="h-8 gap-1 text-xs"
                  >
                    <Crop className="h-3.5 w-3.5" />
                    Crop Photo
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-display-name">Display Name</Label>
                <Input
                  id="edit-display-name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <RegionSelector
                  idPrefix="edit-player-region"
                  value={region}
                  onChange={setRegion}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-primary-pos">Primary Position</Label>
                <Select
                  id="edit-primary-pos"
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
              <div className="space-y-1.5">
                <Label htmlFor="edit-secondary-pos">Secondary Position (optional)</Label>
                <Select
                  id="edit-secondary-pos"
                  value={secondaryPosition}
                  onChange={(e) => setSecondaryPosition(e.target.value)}
                >
                  <option value="">None</option>
                  {POSITIONS.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.code} — {p.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-foot">Preferred Foot</Label>
                <Select
                  id="edit-foot"
                  value={preferredFoot}
                  onChange={(e) => setPreferredFoot(e.target.value)}
                >
                  {PREFERRED_FEET.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-availability">Availability</Label>
                <Select
                  id="edit-availability"
                  value={availability}
                  onChange={(e) => setAvailability(e.target.value)}
                >
                  {AVAILABILITY_OPTIONS.map((a) => (
                    <option key={a} value={a}>
                      {a === "OPEN_TO_TRIALS" ? "Open to Trials" : "Not Looking"}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-category">Football Category</Label>
                <Select
                  id="edit-category"
                  value={footballCategory}
                  onChange={(e) => setFootballCategory(e.target.value)}
                >
                  {FOOTBALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c === "MENS" ? "Men's / Boys'" : "Women's / Girls'"}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {!profile.isMinor && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-nationality">Nationality</Label>
                  <Select
                    id="edit-nationality"
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                  >
                    <option value="">Select nationality (optional)</option>
                    {NATIONALITIES.map((nat) => (
                      <option key={nat} value={nat}>
                        {nat}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-height">Height (cm)</Label>
                  <Input
                    id="edit-height"
                    type="number"
                    min={120}
                    max={230}
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-weight">Weight (kg)</Label>
                  <Input
                    id="edit-weight"
                    type="number"
                    min={35}
                    max={150}
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="edit-bio">Football Bio</Label>
              <Textarea
                id="edit-bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Playing style, strengths, recent football summary..."
              />
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Profile"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Playing History */}
      <Card id="career">
        <CardHeader>
          <CardTitle>Playing History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {career.length > 0 && (
            <div className="space-y-2">
              {career.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                  <div>
                    <span className="font-semibold">{row.clubName}</span> · {row.season} ({row.competitionLevel})
                    <p className="text-xs text-muted-foreground">
                      {row.appearances} apps · {row.goals} G · {row.assists} A · {row.cleanSheets} CS
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${row.clubName}`}
                    onClick={() => handleDeleteCareer(row.id)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddCareer} className="grid grid-cols-1 gap-3 rounded-md border bg-pitch-50/40 p-4 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="career-club">Club Name</Label>
              <Input id="career-club" required value={clubName} onChange={(e) => setClubName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="career-season">Season</Label>
              <Input id="career-season" required value={season} onChange={(e) => setSeason(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="career-level">Level</Label>
              <Select id="career-level" value={competitionLevel} onChange={(e) => setCompetitionLevel(e.target.value)}>
                {COMPETITION_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="career-apps">Appearances</Label>
              <Input id="career-apps" type="number" min={0} value={appearances} onChange={(e) => setAppearances(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="career-goals">Goals</Label>
              <Input id="career-goals" type="number" min={0} value={goals} onChange={(e) => setGoals(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="career-assists">Assists</Label>
              <Input id="career-assists" type="number" min={0} value={assists} onChange={(e) => setAssists(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="career-cs">Clean Sheets</Label>
              <Input id="career-cs" type="number" min={0} value={cleanSheets} onChange={(e) => setCleanSheets(e.target.value)} />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <Button type="submit" variant="secondary">Add Playing History</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Achievements */}
      <Card id="achievements">
        <CardHeader>
          <CardTitle>Achievements</CardTitle>
          <CardDescription>
            Player-posted achievements are labelled &ldquo;Self-reported&rdquo; unless confirmed by a club. Video is link-only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {achievements.length > 0 && (
            <div className="space-y-2">
              {achievements.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{item.title}</span>
                      <Badge variant={item.confirmedClubName ? "success" : "outline"}>
                        {item.confirmedClubName ? `Confirmed by ${item.confirmedClubName}` : "Self-reported"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{formatDateShort(item.date)}</p>
                    <p className="text-xs mt-1">{item.description}</p>
                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="mt-2 block h-auto w-auto max-h-48 max-w-full rounded-md border"
                      />
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => handleDeleteAchievement(item.id)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddAchievement} className="space-y-3 rounded-md border bg-pitch-50/40 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="ach-title">Achievement Title</Label>
                <Input id="ach-title" required value={achTitle} onChange={(e) => setAchTitle(e.target.value)} placeholder="e.g. U16 Top Scorer" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ach-date">Date</Label>
                <Input id="ach-date" type="date" required value={achDate} onChange={(e) => setAchDate(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ach-desc">Description</Label>
              <Textarea id="ach-desc" required value={achDesc} onChange={(e) => setAchDesc(e.target.value)} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="ach-video">Highlight Video Link (URL only)</Label>
                <Input id="ach-video" type="url" value={achVideoUrl} onChange={(e) => setAchVideoUrl(e.target.value)} placeholder="https://..." />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ach-image">Optional Photo</Label>
                <Input
                  ref={achInputRef}
                  id="ach-image"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setCropRequest({ file, target: "achievement" });
                  }}
                />
                {achImageUrl && (
                  <img
                    src={achImageUrl}
                    alt="Achievement upload preview"
                    className="mt-2 block h-auto w-auto max-h-48 max-w-full rounded-md border"
                  />
                )}
              </div>
            </div>
            <Button type="submit" variant="secondary">Post Achievement</Button>
          </form>
        </CardContent>
      </Card>
      <ImageCropDialog
        file={cropRequest?.file ?? null}
        title={cropRequest?.target === "avatar" ? "Crop Profile Picture" : "Crop Achievement Photo"}
        defaultPreset={cropRequest?.target === "avatar" ? "1:1" : "free"}
        circularPreview={cropRequest?.target === "avatar"}
        onCancel={() => {
          setCropRequest(null);
          if (avatarInputRef.current) avatarInputRef.current.value = "";
          if (achInputRef.current) achInputRef.current.value = "";
        }}
        onConfirm={(croppedFile) => {
          if (cropRequest) {
            void uploadImage(croppedFile, cropRequest.target);
          }
        }}
      />
    </div>
  );
}
