"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";

export function DemoLoginPanel() {
  const router = useRouter();
  const [loadingEmail, setLoadingEmail] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function loginAsDemo(email: string) {
    setLoadingEmail(email);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Demo login failed");
        return;
      }

      if (data.role === "GUARDIAN") {
        router.push("/guardian");
      } else if (data.role === "PLATFORM_ADMIN") {
        router.push("/admin");
      } else if (data.role === "CLUB_ADMIN") {
        router.push("/club/applicants");
      } else {
        router.push("/feed");
      }
      router.refresh();
    } catch {
      setError("Network error during demo login");
    } finally {
      setLoadingEmail(null);
    }
  }

  return (
    <div className="rounded-lg border border-pitch-900/15 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <Badge variant="accent">Demo Login Switcher</Badge>
          <h2 className="mt-1.5 font-display text-xl font-bold text-pitch-900">
            Instant Seeded Accounts
          </h2>
          <p className="text-xs text-muted-foreground">
            Password for all seeded accounts: <code className="rounded bg-pitch-50 px-1 py-0.5 font-mono">Touchline2027!</code>
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {DEMO_ACCOUNTS.map((acct) => (
          <button
            key={acct.email}
            type="button"
            disabled={loadingEmail !== null}
            onClick={() => loginAsDemo(acct.email)}
            className="flex flex-col rounded-md border border-pitch-900/15 bg-pitch-50/50 p-3 text-left transition-colors hover:border-pitch-800 hover:bg-pitch-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-pitch-900">{acct.label}</span>
              <span className="text-[11px] font-semibold text-pitch-700">
                {loadingEmail === acct.email ? "Signing in..." : "Use account →"}
              </span>
            </div>
            <span className="text-xs font-medium text-pitch-800">{acct.roleLabel}</span>
            <span className="mt-1 text-xs text-muted-foreground">{acct.summary}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
