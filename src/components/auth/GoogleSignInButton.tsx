"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export function GoogleSignInButton({ label = "Continue with Google" }: { label?: string }) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleGoogleLogin() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createBrowserSupabaseClient();
      if (!supabase) {
        setError(
          "Google Sign-In requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
        );
        setLoading(false);
        return;
      }

      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (supabaseUrl && supabaseKey) {
        try {
          const settingsRes = await fetch(`${supabaseUrl}/auth/v1/settings`, {
            headers: { apikey: supabaseKey },
          });
          if (settingsRes.ok) {
            const settings = (await settingsRes.json()) as {
              external?: { google?: boolean };
            };
            if (settings.external?.google === false) {
              setError(
                "Google Sign-In is not enabled yet in Supabase Auth (Dashboard -> Authentication -> Providers -> Google)."
              );
              setLoading(false);
              return;
            }
          }
        } catch {
          // Fall through to standard OAuth redirect if settings preflight is unreachable.
        }
      }

      const { data, error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/api/auth/google/callback`,
        },
      });

      if (oauthErr) {
        setError(
          oauthErr.message.includes("not enabled")
            ? "Google Sign-In is not enabled yet in Supabase Auth (Authentication -> Providers -> Google)."
            : oauthErr.message
        );
        setLoading(false);
        return;
      }

      if (data?.url) {
        window.location.assign(data.url);
      } else {
        setError("Could not start Google sign-in.");
        setLoading(false);
      }
    } catch {
      setError("Network error starting Google sign-in.");
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        className="w-full border-pitch-900/25 bg-white font-semibold text-pitch-900 hover:bg-pitch-50"
        disabled={loading}
        onClick={handleGoogleLogin}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        {loading ? "Redirecting to Google..." : label}
      </Button>
      {error && (
        <div role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          {error}
        </div>
      )}
    </div>
  );
}
