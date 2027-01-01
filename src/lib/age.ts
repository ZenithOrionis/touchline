/**
 * Age calculation utilities.
 * Age is NEVER stored in the database; it is always derived from dateOfBirth at request time
 * (or on a specific trial date for eligibility checks).
 */

export function calculateAge(dateOfBirth: Date, asOfDate: Date = new Date()): number {
  const dobYear = dateOfBirth.getUTCFullYear();
  const dobMonth = dateOfBirth.getUTCMonth();
  const dobDay = dateOfBirth.getUTCDate();

  const refYear = asOfDate.getUTCFullYear();
  const refMonth = asOfDate.getUTCMonth();
  const refDay = asOfDate.getUTCDate();

  let age = refYear - dobYear;
  if (refMonth < dobMonth || (refMonth === dobMonth && refDay < dobDay)) {
    age -= 1;
  }
  return age;
}

export function isUnder13(dateOfBirth: Date, asOfDate: Date = new Date()): boolean {
  return calculateAge(dateOfBirth, asOfDate) < 13;
}

export function isMinor(dateOfBirth: Date, asOfDate: Date = new Date()): boolean {
  const age = calculateAge(dateOfBirth, asOfDate);
  return age >= 13 && age < 18;
}

export function isAdult(dateOfBirth: Date, asOfDate: Date = new Date()): boolean {
  return calculateAge(dateOfBirth, asOfDate) >= 18;
}

export function getAgeGroupLabel(dateOfBirth: Date, asOfDate: Date = new Date()): string {
  const age = calculateAge(dateOfBirth, asOfDate);
  if (age < 13) return "Under 13 (Ineligible)";
  if (age === 13) return "U14";
  if (age === 14) return "U15";
  if (age === 15) return "U16";
  if (age === 16) return "U17";
  if (age === 17) return "U18";
  return "Senior (18+)";
}

/**
 * Translate an ageGroup filter string into inclusive UTC Date bounds on `User.dateOfBirth`
 * so player search filters in SQL before `take` limits run.
 */
export function getDobBoundsForAgeGroup(
  ageGroup: string,
  asOfDate: Date = new Date()
): { gte?: Date; lte?: Date } | null {
  const year = asOfDate.getUTCFullYear();
  const month = asOfDate.getUTCMonth();
  const day = asOfDate.getUTCDate();

  const exactAgeMap: Record<string, number> = {
    U14: 13,
    U15: 14,
    U16: 15,
    U17: 16,
    U18: 17,
  };

  if (ageGroup in exactAgeMap) {
    const targetAge = exactAgeMap[ageGroup]!;
    // Born strictly after (year - targetAge - 1, month, day) and on/before (year - targetAge, month, day)
    const gte = new Date(Date.UTC(year - targetAge - 1, month, day + 1, 0, 0, 0, 0));
    const lte = new Date(Date.UTC(year - targetAge, month, day, 23, 59, 59, 999));
    return { gte, lte };
  }

  if (ageGroup === "Senior (18+)") {
    const lte = new Date(Date.UTC(year - 18, month, day, 23, 59, 59, 999));
    return { lte };
  }

  return null;
}
