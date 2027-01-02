"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";

export function LoginClient() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    const paramError = new URLSearchParams(window.location.search).get("error");
    if (paramError) {
      setError(paramError);
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Login failed");
        return;
      }

      if (data.role === "GUARDIAN") router.push("/guardian");
      else if (data.role === "PLATFORM_ADMIN") router.push("/admin");
      else if (data.role === "CLUB_ADMIN") router.push("/club/applicants");
      else router.push("/feed");
      router.refresh();
    } catch {
      setError("Network error while logging in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl uppercase text-pitch-900">Sign in to Touchline</CardTitle>
          <CardDescription>
            Sign in with Google or your Touchline email and password.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <GoogleSignInButton label="Sign in with Google" />

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t" />
            <span className="mx-3 shrink text-xs uppercase tracking-wider text-muted-foreground">
              or with email
            </span>
            <div className="flex-grow border-t" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="login-password">Password</Label>
                <Input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Button type="submit" disabled={loading} className="w-full sm:w-auto">
                {loading ? "Signing in..." : "Sign in"}
              </Button>
              <p className="text-center sm:text-left text-sm text-muted-foreground">
                New to Touchline?{" "}
                <Link href="/signup" className="font-semibold text-pitch-900 underline">
                  Create an account
                </Link>
              </p>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
