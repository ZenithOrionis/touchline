import { prisma } from "@/lib/db";
import { buildHealthResponse } from "@/lib/health";

export const dynamic = "force-dynamic";

export async function GET() {
  return buildHealthResponse(() => prisma.$queryRaw`SELECT 1`);
}
