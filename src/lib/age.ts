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
