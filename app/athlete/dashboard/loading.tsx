export default function DashboardLoading() {
  return (
    <main className="min-h-screen bg-[#f6f7fa] px-4 py-8 font-[family-name:var(--font-geist-sans)] text-slate-900" role="status" aria-busy="true">
      <span className="sr-only">Loading your dashboard</span>
      <div className="mx-auto max-w-6xl space-y-6 motion-safe:animate-pulse">
        <div aria-hidden="true" className="space-y-3">
          <div className="h-9 w-64 max-w-full rounded-lg bg-slate-200" />
          <div className="h-4 w-80 max-w-full rounded bg-slate-200" />
        </div>
        <div aria-hidden="true" className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="h-5 w-40 rounded bg-purple-600/10" />
          <div className="mt-6 flex flex-wrap items-center gap-8">
            <div className="h-36 w-36 rounded-full border-[12px] border-slate-100" />
            <div className="space-y-3">
              <div className="h-6 w-48 rounded bg-slate-100" />
              <div className="h-4 w-32 rounded bg-slate-100" />
            </div>
          </div>
        </div>
        <div aria-hidden="true" className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
          <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
        </div>
      </div>
    </main>
  )
}
