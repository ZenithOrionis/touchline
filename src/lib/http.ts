import { NextResponse } from "next/server";

export type ParsedJsonResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; response: NextResponse };

/**
 * Safely parse a JSON request body and return a uniform HTTP 400 error response
 * when the body is missing, empty, or malformed JSON.
 */
export async function parseJsonBody<T = unknown>(
  request: Request
): Promise<ParsedJsonResult<T>> {
  try {
    const text = await request.text();
    if (!text.trim()) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Request JSON body is required" },
          { status: 400 }
        ),
      };
    }
    const data = JSON.parse(text) as T;
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid or malformed JSON payload" },
        { status: 400 }
      ),
    };
  }
}

/**
 * Extract the best-effort client IP address from standard proxy headers.
 */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "unknown";
}

function normalizeHost(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const first = raw.split(",")[0]?.trim().toLowerCase();
  if (!first || /[\s/\\]/.test(first)) return null;
  return first;
}

function collectAllowedHosts(request: Request): Set<string> {
  const hosts = new Set<string>();
  const headerHost = normalizeHost(request.headers.get("host"));
  const forwardedHost = normalizeHost(request.headers.get("x-forwarded-host"));

  if (headerHost) hosts.add(headerHost);
  if (forwardedHost) hosts.add(forwardedHost);

  try {
    const urlHost = new URL(request.url).host.toLowerCase();
    if (urlHost) hosts.add(urlHost);
  } catch {
    // Ignore malformed URL in non-standard test requests
  }

  for (const envHost of [process.env.NEXT_PUBLIC_APP_URL, process.env.VERCEL_URL]) {
    if (!envHost) continue;
    try {
      const parsed = envHost.startsWith("http")
        ? new URL(envHost).host.toLowerCase()
        : normalizeHost(envHost);
      if (parsed) hosts.add(parsed);
    } catch {
      // Ignore invalid env host
    }
  }

  return hosts;
}

/**
 * Defense-in-depth CSRF check for state-changing API requests.
 * Rejects requests with `Sec-Fetch-Site: cross-site` or mismatched Origin/Referer.
 */
export function isAllowedSameOriginRequest(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") {
    return false;
  }

  const allowedHosts = collectAllowedHosts(request);
  const origin = request.headers.get("origin");
  if (origin !== null) {
    if (origin === "null") return false;
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return allowedHosts.has(originHost);
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer !== null) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      return allowedHosts.has(refererHost);
    } catch {
      return false;
    }
  }

  // Non-browser clients (e.g., server health checks or automated test runners) omit Origin/Referer.
  return true;
}

/**
 * Resolve redirect origin for OAuth callbacks strictly against an allowlist of hosts
 * so untrusted `x-forwarded-host` values cannot trigger open redirects.
 */
export function resolveSafeOAuthOrigin(
  request: Request & { nextUrl?: { origin?: string } },
  extraAllowedHosts?: string[]
): string {
  const fallbackOrigin =
    request.nextUrl?.origin || new URL(request.url).origin;

  const allowlist = new Set<string>();
  try {
    allowlist.add(new URL(fallbackOrigin).host.toLowerCase());
  } catch {
    // ignore
  }

  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_URL,
    ...(extraAllowedHosts ?? []),
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const host = candidate.startsWith("http")
        ? new URL(candidate).host.toLowerCase()
        : normalizeHost(candidate);
      if (host) allowlist.add(host);
    } catch {
      // ignore
    }
  }

  const forwardedHost = normalizeHost(request.headers.get("x-forwarded-host"));
  const rawForwarded = request.headers.get("x-forwarded-host");
  const hasMultipleHosts = Boolean(rawForwarded && rawForwarded.includes(","));
  const forwardedProtoRaw = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const proto = forwardedProtoRaw === "http" ? "http" : "https";

  if (forwardedHost && !hasMultipleHosts && allowlist.has(forwardedHost)) {
    return `${proto}://${forwardedHost}`;
  }

  return fallbackOrigin;
}

/** Narrow helper to detect Prisma unique constraint violations (P2002). */
export function isPrismaUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

/**
 * Safely parse an optional URL date string; returns undefined instead of an Invalid Date.
 */
export function parseOptionalDateParam(raw?: string | null): Date | undefined {
  if (!raw || !raw.trim()) return undefined;
  const ms = Date.parse(raw.trim());
  if (Number.isNaN(ms)) return undefined;
  return new Date(ms);
}
