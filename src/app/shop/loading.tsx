export default function ShopLoading() {
  return (
    <div className="min-h-[65vh] bg-[#F7F5F0] dark:bg-[#0C0C0E] transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="h-12 w-72 rounded-2xl bg-[#EDE8DF] dark:bg-[#17171C] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
          <div className="hidden lg:block lg:col-span-3 h-96 rounded-2xl border border-[#E6E0D6] dark:border-[#2B2B34] bg-white dark:bg-[#17171C] animate-pulse" />
          <div className="lg:col-span-9 grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {Array.from({ length: 9 }).map((_, i) => (
              <div
                key={i}
                className="rounded-xl border border-[#E6E0D6] dark:border-[#2B2B34] bg-white dark:bg-[#17171C] overflow-hidden"
              >
                <div className="aspect-square bg-[#EDE8DF] dark:bg-[#1F1F26] animate-pulse" />
                <div className="p-3 space-y-2">
                  <div className="h-3 w-1/2 rounded bg-[#EDE8DF] dark:bg-[#25252E] animate-pulse" />
                  <div className="h-4 w-3/4 rounded bg-[#EDE8DF] dark:bg-[#25252E] animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
