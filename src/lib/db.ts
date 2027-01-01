import { PrismaClient } from "@prisma/client";

function buildPoolAwareUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  let updated = raw.replace(/connection_limit=1\b/, "connection_limit=10");
  if (updated.includes("?") && !updated.includes("pool_timeout=")) {
    updated += "&pool_timeout=20";
  }
  return updated;
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const datasourceUrl = buildPoolAwareUrl();

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(datasourceUrl ? { datasourceUrl } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

globalForPrisma.prisma = prisma;
