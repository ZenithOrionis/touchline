import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateShort(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/);
  const raw =
    parts.length === 1
      ? (parts[0] ?? "TL").slice(0, 2)
      : (parts[0]?.[0] ?? "") + (parts[parts.length - 1]?.[0] ?? "");
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return clean || "TL";
}
