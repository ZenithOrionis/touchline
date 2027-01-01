"use client";

export default function RootGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F7F7F4] text-[#071E14] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-[#0B2B1E]/15 bg-white p-8 text-center shadow-sm space-y-4">
          <h1 className="text-2xl font-bold uppercase tracking-tight text-[#0B2B1E]">
            Touchline Temporarily Unavailable
          </h1>
          <p className="text-sm text-neutral-600">
            We hit an unexpected error loading this page. Your session and data are safe.
          </p>
          {error.digest && (
            <p className="text-xs font-mono text-neutral-500">
              Reference: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center justify-center rounded-md bg-[#0B2B1E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#103828]"
          >
            Reload page
          </button>
        </div>
      </body>
    </html>
  );
}
