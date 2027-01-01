import { NextResponse, type NextRequest } from "next/server";
import { isAllowedSameOriginRequest } from "@/lib/http";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function middleware(request: NextRequest) {
  if (
    request.nextUrl.pathname.startsWith("/api/") &&
    MUTATING_METHODS.has(request.method.toUpperCase())
  ) {
    if (!isAllowedSameOriginRequest(request)) {
      return NextResponse.json(
        { error: "Cross-origin state-changing request rejected" },
        { status: 403 }
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
