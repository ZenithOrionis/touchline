export default function GlobalLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-3 w-32 rounded bg-pitch-900/15" />
        <div className="h-8 w-64 rounded bg-pitch-900/15" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="h-36 rounded-xl border bg-white/80" />
          <div className="h-52 rounded-xl border bg-white/80" />
        </div>
        <div className="space-y-4">
          <div className="h-64 rounded-xl border bg-white/80" />
        </div>
      </div>
    </div>
  );
}
