export interface CompletenessInput {
  isMinor: boolean;
  avatarUrl: string | null;
  region: string;
  primaryPosition: string;
  secondaryPosition: string | null;
  preferredFoot: string;
  nationality: string | null;
  heightCm: number | null;
  weightKg: number | null;
  bio: string | null;
  careerCount: number;
  achievementCount: number;
}

export function calculateProfileCompleteness(input: CompletenessInput): {
  percent: number;
  missing: string[];
} {
  const checks: Array<{ label: string; done: boolean }> = [
    { label: "Profile photo", done: Boolean(input.avatarUrl) },
    { label: "Region", done: Boolean(input.region.trim()) },
    { label: "Primary position", done: Boolean(input.primaryPosition.trim()) },
    { label: "Secondary position", done: Boolean(input.secondaryPosition) },
    { label: "Preferred foot", done: Boolean(input.preferredFoot) },
    { label: "Football bio", done: Boolean(input.bio && input.bio.trim().length >= 10) },
    { label: "Playing history entry", done: input.careerCount > 0 },
    { label: "Achievement", done: input.achievementCount > 0 },
  ];

  if (!input.isMinor) {
    checks.push(
      { label: "Nationality", done: Boolean(input.nationality) },
      { label: "Height & weight", done: Boolean(input.heightCm && input.weightKg) }
    );
  }

  const completed = checks.filter((c) => c.done).length;
  const percent = Math.round((completed / checks.length) * 100);
  const missing = checks.filter((c) => !c.done).map((c) => c.label);

  return { percent, missing };
}
