import { initialsFromName } from "./utils";

const AVATAR_PALETTES = [
  ["#0B2B1E", "#B6F500"],
  ["#103828", "#F7F7F4"],
  ["#174B36", "#D9F99D"],
  ["#0F2942", "#B6F500"],
  ["#2D1E3E", "#E4EFE9"],
  ["#3B1D1A", "#FDE68A"],
] as const;

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function generateAvatarDataUri(name: string): string {
  const initials = initialsFromName(name);
  const palette = AVATAR_PALETTES[hashString(name) % AVATAR_PALETTES.length] ?? AVATAR_PALETTES[0];
  const [bg, fg] = palette;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="20" fill="${bg}"/><circle cx="96" cy="24" r="32" fill="${fg}" fill-opacity="0.12"/><text x="60" y="72" text-anchor="middle" font-family="Arial Narrow, sans-serif" font-weight="700" font-size="42" fill="${fg}">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function safeHexColor(hex: string, fallback: string): string {
  return /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex : fallback;
}

export function generateCrestDataUri(clubName: string, primaryHex = "#0B2B1E", accentHex = "#B6F500"): string {
  const initials = initialsFromName(clubName);
  const safePrimary = safeHexColor(primaryHex, "#0B2B1E");
  const safeAccent = safeHexColor(accentHex, "#B6F500");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path d="M18 16 H102 V64 C102 90 60 108 60 108 C60 108 18 90 18 64 Z" fill="${safePrimary}" stroke="${safeAccent}" stroke-width="5"/><path d="M60 22 V100" stroke="${safeAccent}" stroke-opacity="0.25" stroke-width="3"/><text x="60" y="68" text-anchor="middle" font-family="Arial Narrow, sans-serif" font-weight="800" font-size="34" fill="#F7F7F4">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
