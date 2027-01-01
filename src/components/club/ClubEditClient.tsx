"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Crop, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImageCropDialog } from "@/components/shared/ImageCropDialog";
import { fetchImageUrlAsFile, uploadImageFile } from "@/lib/upload-client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { COMPETITION_LEVELS, TRIAL_GENDERS } from "@/lib/constants";
import { RegionSelector } from "@/components/shared/RegionSelector";

interface ClubEditData {
  id: string;
  slug: string;
  name: string;
  crestUrl: string | null;
  region: string;
  location: string;
  league: string;
  competitionLevel: string;
  foundedYear: number | null;
  description: string;
  verificationStatus: string;
  squads: Array<{
    id: string;
    name: string;
    ageGroup: string | null;
    genderCategory: string;
  }>;
}

export function ClubEditClient({ club }: { club: ClubEditData }) {
  const router = useRouter();
  const [name, setName] = React.useState(club.name);
  const [region, setRegion] = React.useState(club.region);
  const [location, setLocation] = React.useState(club.location);
  const [league, setLeague] = React.useState(club.league);
  const [competitionLevel, setCompetitionLevel] = React.useState(club.competitionLevel);
  const [foundedYear, setFoundedYear] = React.useState(club.foundedYear ? String(club.foundedYear) : "");
  const [description, setDescription] = React.useState(club.description);
  const [crestUrl, setCrestUrl] = React.useState(club.crestUrl ?? "");

  const [squadName, setSquadName] = React.useState("");
  const [squadAgeGroup, setSquadAgeGroup] = React.useState("Senior");
  const [squadGender, setSquadGender] = React.useState("MENS");

  const [error, setError] = React.useState<string | null>(null);
  const [savedMsg, setSavedMsg] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [cropCrestFile, setCropCrestFile] = React.useState<File | null>(null);
  const crestInputRef = React.useRef<HTMLInputElement>(null);

  async function uploadCrest(file: File) {
    setError(null);
    setCropCrestFile(null);
    const result = await uploadImageFile(file);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCrestUrl(result.url);
    if (crestInputRef.current) crestInputRef.current.value = "";
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/club", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          region,
          location,
          league,
          competitionLevel,
          foundedYear: foundedYear ? Number(foundedYear) : null,
          description,
          crestUrl: crestUrl || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update club");
        return;
      }
      setSavedMsg("Club details saved.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleAddSquad(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/club/squads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: squadName,
        ageGroup: squadAgeGroup || null,
        genderCategory: squadGender,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Failed to add squad");
      return;
    }
    setSquadName("");
    router.refresh();
  }

  async function handleDeleteSquad(id: string) {
    await fetch(`/api/club/squads/${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-3xl font-bold uppercase text-pitch-900">
              Manage Club Page
            </h1>
            <Badge variant={club.verificationStatus === "VERIFIED" ? "success" : "warning"}>
              {club.verificationStatus}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Update organisation details, crest, and squads.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href={`/clubs/${club.slug}`}>View Club Page</Link>
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-900">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {savedMsg}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Club Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="flex flex-wrap items-center gap-4">
              {crestUrl && (
                <img src={crestUrl} alt="Club crest preview" className="h-16 w-16 rounded-lg border object-cover" />
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor="crest-upload" className="cursor-pointer inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-pitch-50">
                  <Upload className="h-3.5 w-3.5" />
                  Upload Club Crest
                </Label>
                <input
                  ref={crestInputRef}
                  id="crest-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setCropCrestFile(file);
                  }}
                />
                {crestUrl && !crestUrl.startsWith("data:image/svg+xml") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const f = await fetchImageUrlAsFile(crestUrl, "crest");
                      if (f) setCropCrestFile(f);
                    }}
                    className="h-8 gap-1 text-xs"
                  >
                    <Crop className="h-3.5 w-3.5" />
                    Crop Crest
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="club-name">Club Name</Label>
                <Input id="club-name" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <RegionSelector
                  idPrefix="club-region"
                  value={region}
                  onChange={setRegion}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="club-location">Ground / Location</Label>
                <Input id="club-location" required value={location} onChange={(e) => setLocation(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="club-league">League</Label>
                <Input id="club-league" required value={league} onChange={(e) => setLeague(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="club-level">Competition Level</Label>
                <Select id="club-level" value={competitionLevel} onChange={(e) => setCompetitionLevel(e.target.value)}>
                  {COMPETITION_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="club-founded">Founded Year</Label>
                <Input id="club-founded" type="number" min={1850} max={2027} value={foundedYear} onChange={(e) => setFoundedYear(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="club-description">Description</Label>
              <Textarea id="club-description" required value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Club Details"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Teams & Squads</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            {club.squads.map((sq) => (
              <div key={sq.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                <div>
                  <span className="font-semibold">{sq.name}</span>{" "}
                  <span className="text-xs text-muted-foreground">
                    ({sq.ageGroup || "Open"} · {sq.genderCategory})
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${sq.name}`}
                  onClick={() => handleDeleteSquad(sq.id)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddSquad} className="grid grid-cols-1 gap-3 rounded-md border bg-pitch-50/40 p-4 sm:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="sq-name">Squad Name</Label>
              <Input id="sq-name" required value={squadName} onChange={(e) => setSquadName(e.target.value)} placeholder="e.g. U18 Scholars" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sq-age">Age Group</Label>
              <Input id="sq-age" value={squadAgeGroup} onChange={(e) => setSquadAgeGroup(e.target.value)} placeholder="U18 or Senior" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sq-gender">Category</Label>
              <Select id="sq-gender" value={squadGender} onChange={(e) => setSquadGender(e.target.value)}>
                {TRIAL_GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-end">
              <Button type="submit" variant="secondary" className="w-full">Add Squad</Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <ImageCropDialog
        file={cropCrestFile}
        title="Crop Club Crest"
        defaultPreset="1:1"
        onCancel={() => {
          setCropCrestFile(null);
          if (crestInputRef.current) crestInputRef.current.value = "";
        }}
        onConfirm={(croppedFile) => {
          void uploadCrest(croppedFile);
        }}
      />
    </div>
  );
}
