export default function HomeLoading() {
  return (
    <div className="min-h-[60vh] bg-[#F7F5F0] dark:bg-[#0C0C0E] transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E6E0D6] dark:border-[#2B2B34]">
          <div className="flex items-center gap-2">
            <div className="h-9 w-24 rounded-full bg-[#EDE8DF] dark:bg-[#1A1A20] animate-pulse" />
            <div className="h-9 w-24 rounded-full bg-[#EDE8DF] dark:bg-[#1A1A20] animate-pulse" />
            <div className="h-9 w-28 rounded-full bg-[#EDE8DF] dark:bg-[#1A1A20] animate-pulse" />
          </div>
          <div className="h-4 w-28 rounded-full bg-[#EDE8DF] dark:bg-[#1A1A20] animate-pulse" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="rounded-xl border border-[#E6E0D6] dark:border-[#2B2B34] bg-white dark:bg-[#17171C] overflow-hidden"
            >
              <div className="aspect-square bg-[#EDE8DF] dark:bg-[#1F1F26] animate-pulse" />
              <div className="p-3 space-y-2">
                <div className="h-3 w-1/2 rounded bg-[#EDE8DF] dark:bg-[#25252E] animate-pulse" />
                <div className="h-4 w-4/5 rounded bg-[#EDE8DF] dark:bg-[#25252E] animate-pulse" />
                <div className="h-4 w-1/3 rounded bg-[#EDE8DF] dark:bg-[#25252E] animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
