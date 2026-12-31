import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { createReportSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }

    const body = await request.json();
    const parsed = createReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid report" },
        { status: 400 }
      );
    }

    const report = await prisma.report.create({
      data: {
        reporterUserId: user.id,
        targetType: parsed.data.targetType,
        targetId: parsed.data.targetId,
        reason: parsed.data.reason,
        details: parsed.data.details ?? null,
      },
    });

    return NextResponse.json({ report }, { status: 201 });
  } catch (err) {
    console.error("Report create error:", err);
    return NextResponse.json({ error: "Failed to submit report" }, { status: 500 });
  }
}
