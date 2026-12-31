export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 space-y-4">
      <div className="h-8 w-56 animate-pulse rounded bg-pitch-100" />
      <div className="h-36 w-full animate-pulse rounded-lg bg-white border" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="h-32 animate-pulse rounded-lg bg-white border" />
        <div className="h-32 animate-pulse rounded-lg bg-white border" />
      </div>
    </div>
  );
}
