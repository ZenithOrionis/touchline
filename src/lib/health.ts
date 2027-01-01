import { NextResponse } from "next/server";

export async function buildHealthResponse(
  checkDb: () => Promise<unknown>
): Promise<NextResponse> {
  const timestamp = new Date().toISOString();
  try {
    await checkDb();
    return NextResponse.json(
      { status: "ok", db: "up", timestamp },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Health check DB error:", err);
    return NextResponse.json(
      { status: "degraded", db: "down", timestamp },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
