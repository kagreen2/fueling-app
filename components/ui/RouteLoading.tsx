import LightningBolt from '@/components/ui/LightningBolt'

export default function RouteLoading({ appearance = 'dark' }: { appearance?: 'dark' | 'light' } = {}) {
  if (appearance === 'light') {
    return (
      <main style={{ fontFamily: 'var(--font-geist-sans), sans-serif', colorScheme: 'light' }} className="min-h-screen bg-[#f6f7fa] px-4 py-6 text-slate-950 sm:px-7 sm:py-9" aria-busy="true">
        <div className="mx-auto max-w-6xl">
          <div role="status" className="mb-8 flex items-center gap-3 text-purple-600"><LightningBolt className="h-7 w-7 motion-safe:animate-pulse" /><span className="sr-only">Loading</span></div>
          <div aria-hidden="true" className="space-y-6 motion-safe:animate-pulse">
            <div className="h-12 w-72 max-w-full rounded-xl bg-slate-200" />
            <div className="h-5 w-64 max-w-full rounded-lg bg-slate-200" />
            <div className="grid gap-5 md:grid-cols-2">
              {[1, 2, 3, 4].map(index => <div key={index} className="min-h-48 rounded-2xl border border-slate-200 bg-white p-6"><div className="mb-6 h-6 w-36 rounded-lg bg-slate-100" /><div className="mb-3 h-4 w-full rounded-lg bg-slate-100" /><div className="h-4 w-2/3 rounded-lg bg-slate-100" /></div>)}
            </div>
          </div>
        </div>
      </main>
    )
  }
  return (
    <main className="min-h-screen bg-slate-900 px-4 py-8 text-white" aria-busy="true">
      <div className="mx-auto max-w-4xl">
        <div role="status" className="mb-8 flex items-center gap-3 text-sm text-slate-400">
          <LightningBolt className="h-7 w-7 motion-safe:animate-pulse" />
          <span className="sr-only">Loading</span>
        </div>
        <div aria-hidden="true" className="space-y-5 motion-safe:animate-pulse">
          <div className="h-8 w-48 rounded-lg bg-slate-800" />
          <div className="grid grid-cols-3 gap-3">
            {[1, 2, 3].map(item => <div key={item} className="h-28 rounded-xl border border-slate-700/50 bg-slate-800/60" />)}
          </div>
          <div className="h-36 rounded-xl border border-slate-700/50 bg-slate-800/60" />
        </div>
      </div>
    </main>
  )
}
