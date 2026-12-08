export default function CheckinLoading() {
  return (
    <main style={{ fontFamily: 'var(--font-geist-sans), sans-serif' }} className="min-h-screen bg-[#f6f7fa] px-4 py-6 text-slate-950 sm:px-7 sm:py-9" role="status" aria-label="Loading your check-in">
      <div className="mx-auto max-w-6xl">
        <p className="sr-only">Loading your check-in…</p>
        <div aria-hidden="true" className="motion-safe:animate-pulse">
          <div className="mb-8 h-10 w-44 rounded-xl bg-slate-200" />
          <div className="mb-3 h-12 w-64 max-w-full rounded-xl bg-slate-200" />
          <div className="mb-8 h-5 w-56 max-w-full rounded-lg bg-slate-200" />
          <div className="grid gap-5 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-3 sm:p-7">
              <div className="mb-8 h-7 w-52 max-w-full rounded-lg bg-slate-100" />
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="mb-7">
                  <div className="mb-4 h-5 w-40 rounded-lg bg-slate-100" />
                  <div className="h-3 rounded-full bg-slate-100" />
                </div>
              ))}
            </div>
            <div className="space-y-5 lg:col-span-2">
              {[1, 2, 3].map(index => <div key={index} className="h-44 rounded-2xl border border-slate-200 bg-white" />)}
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
