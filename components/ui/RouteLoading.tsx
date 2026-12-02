import LightningBolt from '@/components/ui/LightningBolt'

export default function RouteLoading() {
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
