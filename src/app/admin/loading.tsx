export default function AdminLoadingSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-7 w-56 bg-zinc-800 rounded-xl" />
        <div className="h-3.5 w-80 bg-zinc-900 rounded-lg" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 bg-zinc-900 border border-zinc-800 rounded-2xl p-5"
          />
        ))}
      </div>

      <div className="h-72 bg-zinc-900 border border-zinc-800 rounded-2xl p-6" />
    </div>
  );
}