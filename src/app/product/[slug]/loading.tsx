export default function ProductLoading() {
  return (
    <div className="min-h-[65vh] bg-[#F7F5F0] dark:bg-[#0C0C0E] transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-6 space-y-4">
          <div className="aspect-[4/5] rounded-3xl bg-[#EDE8DF] dark:bg-[#17171C] border border-[#E6E0D6] dark:border-[#2B2B34] animate-pulse" />
          <div className="flex gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="w-20 h-24 rounded-xl bg-[#EDE8DF] dark:bg-[#17171C] animate-pulse"
              />
            ))}
          </div>
        </div>
        <div className="lg:col-span-6 space-y-5">
          <div className="h-7 w-36 rounded-full bg-[#EDE8DF] dark:bg-[#17171C] animate-pulse" />
          <div className="h-10 w-4/5 rounded-xl bg-[#EDE8DF] dark:bg-[#17171C] animate-pulse" />
          <div className="h-8 w-32 rounded-xl bg-[#EDE8DF] dark:bg-[#17171C] animate-pulse" />
          <div className="h-44 w-full rounded-2xl bg-[#EDE8DF] dark:bg-[#17171C] animate-pulse" />
          <div className="h-14 w-full rounded-full bg-[#EDE8DF] dark:bg-[#17171C] animate-pulse" />
        </div>
      </div>
    </div>
  );
}
