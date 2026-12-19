import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <main className="flex min-h-dvh bg-background" role="status" aria-label="Loading dashboard" aria-busy="true">
      <span className="sr-only">Loading dashboard...</span>
      <aside className="hidden w-64 shrink-0 border-r border-sidebar-border bg-sidebar p-4 md:block" aria-hidden="true">
        <Skeleton className="mb-8 h-10 w-40" />
        <div className="space-y-3">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-9 w-full" />
          ))}
        </div>
        <Skeleton className="mt-8 h-9 w-full" />
      </aside>
      <div className="min-w-0 flex-1" aria-hidden="true">
        <header className="flex min-h-[58px] items-center gap-3 border-b border-border bg-card px-5 py-2.5 max-[720px]:min-h-12 max-[720px]:px-3">
          <Skeleton className="size-8 shrink-0" />
          <Skeleton className="h-5 w-28" />
          <span className="flex-1" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-28" />
        </header>
        <div className="space-y-5 p-5 max-[720px]:p-3">
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="rounded-xl border border-border bg-card p-5">
                <Skeleton className="mb-3 h-4 w-28" />
                <Skeleton className="mb-2 h-8 w-32" />
                <Skeleton className="h-3 w-36" />
              </div>
            ))}
          </section>
          <div className="rounded-xl border border-border bg-card p-5">
            <Skeleton className="mb-2 h-5 w-32" />
            <Skeleton className="mb-5 h-4 w-48" />
            <Skeleton className="h-56 w-full" />
          </div>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
            <Skeleton className="h-72 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        </div>
      </div>
    </main>
  );
}
