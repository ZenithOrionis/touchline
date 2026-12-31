"use client";

import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
      <h1 className="font-display text-3xl font-bold uppercase text-pitch-900">
        Something went wrong
      </h1>
      <p className="text-sm text-muted-foreground">
        {error.message || "An unexpected error occurred while loading Touchline."}
      </p>
      <Button type="button" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
