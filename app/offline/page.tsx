'use client'

import LightningBolt from '@/components/ui/LightningBolt'

export default function OfflinePage() {
  return (
    <div style={{ fontFamily: 'var(--font-geist-sans), sans-serif', colorScheme: 'light' }} className="min-h-screen bg-[#f6f7fa] text-slate-950 flex items-center justify-center p-6">
      <div className="text-center max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <LightningBolt className="w-14 h-14 mx-auto mb-6" />
        <h1 className="text-3xl font-black tracking-tight text-slate-950 mb-4">You&apos;re Offline</h1>
        <p className="text-slate-600 mb-8">
          It looks like you&apos;ve lost your internet connection. Fuel Different requires an active connection to sync your nutrition data.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="min-h-11 px-6 py-3 bg-[#AAFF00] hover:bg-[#99ef00] text-slate-950 font-extrabold rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2"
        >
          Try Again
        </button>
      </div>
    </div>
  )
}
