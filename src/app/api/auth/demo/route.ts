import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clearSessionCookie, setSessionCookie } from "@/lib/auth";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { demoLoginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (body?.email === "VISITOR") {
      await clearSessionCookie();
      return NextResponse.json({ visitor: true });
    }

    const parsed = demoLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid demo account" }, { status: 400 });
    }

    const allowedDemo = DEMO_ACCOUNTS.some((a) => a.email === parsed.data.email);
    if (!allowedDemo) {
      return NextResponse.json(
        { error: "Demo login is restricted to seeded demo accounts" },
        { status: 403 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email },
    });

    if (!user) {
      return NextResponse.json({ error: "Demo user not found" }, { status: 404 });
    }

    if (user.suspended) {
      return NextResponse.json(
        { error: "This demo account is currently suspended" },
        { status: 403 }
      );
    }

    await setSessionCookie(user.id, user.sessionVersion);
    return NextResponse.json({ id: user.id, role: user.role, email: user.email });
  } catch (err) {
    console.error("Demo login error:", err);
    return NextResponse.json({ error: "Demo login failed" }, { status: 500 });
  }
}
