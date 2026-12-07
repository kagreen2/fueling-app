'use client'

import { useMemo, useState } from 'react'

interface ScanData {
  scan_date: string
  weight_lbs: number | null
  fat_free_mass_lbs: number | null
  body_fat_mass_lbs: number | null
  percent_body_fat: number | null
  skeletal_muscle_mass_lbs: number | null
}

interface InBodyProgressChartsProps {
  scans: ScanData[]
  compact?: boolean
  appearance?: 'dark' | 'light'
}

type MetricKey = 'weight_lbs' | 'fat_free_mass_lbs' | 'body_fat_mass_lbs' | 'percent_body_fat' | 'skeletal_muscle_mass_lbs'

interface MetricConfig {
  key: MetricKey
  label: string
  shortLabel: string
  unit: string
  color: string
  tailwindText: string
  tailwindBg: string
  lowerIsBetter: boolean
}

const METRICS: MetricConfig[] = [
  { key: 'weight_lbs', label: 'Weight', shortLabel: 'Weight', unit: 'lbs', color: '#f1f5f9', tailwindText: 'text-slate-100', tailwindBg: 'bg-slate-400/10', lowerIsBetter: false },
  { key: 'fat_free_mass_lbs', label: 'Lean Body Mass', shortLabel: 'LBM', unit: 'lbs', color: '#22c55e', tailwindText: 'text-green-400', tailwindBg: 'bg-green-500/10', lowerIsBetter: false },
  { key: 'body_fat_mass_lbs', label: 'Fat Mass', shortLabel: 'Fat', unit: 'lbs', color: '#ef4444', tailwindText: 'text-red-400', tailwindBg: 'bg-red-500/10', lowerIsBetter: true },
  { key: 'percent_body_fat', label: 'Body Fat %', shortLabel: 'BF%', unit: '%', color: '#a855f7', tailwindText: 'text-purple-400', tailwindBg: 'bg-purple-500/10', lowerIsBetter: true },
  { key: 'skeletal_muscle_mass_lbs', label: 'Skeletal Muscle', shortLabel: 'SMM', unit: 'lbs', color: '#3b82f6', tailwindText: 'text-blue-400', tailwindBg: 'bg-blue-500/10', lowerIsBetter: false },
]

// Athlete-only presentation tokens. Other consumers retain the original dark palette.
const LIGHT_METRIC_STYLES: Record<MetricKey, Pick<MetricConfig, 'color' | 'tailwindText' | 'tailwindBg'>> = {
  weight_lbs: { color: '#0f172a', tailwindText: 'text-slate-950', tailwindBg: 'bg-slate-50' },
  fat_free_mass_lbs: { color: '#15803d', tailwindText: 'text-green-800', tailwindBg: 'bg-green-50' },
  body_fat_mass_lbs: { color: '#b91c1c', tailwindText: 'text-red-800', tailwindBg: 'bg-red-50' },
  percent_body_fat: { color: 'var(--color-purple-600, #9333ea)', tailwindText: 'text-purple-600', tailwindBg: 'bg-purple-600/5' },
  skeletal_muscle_mass_lbs: { color: '#1d4ed8', tailwindText: 'text-blue-800', tailwindBg: 'bg-blue-50' },
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function formatDateFull(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function TrendChart({ scans, metric, compact, light = false }: { scans: ScanData[]; metric: MetricConfig; compact?: boolean; light?: boolean }) {
  const dataPoints = useMemo(() => {
    return scans
      .map(s => ({ date: s.scan_date, value: s[metric.key] as number | null }))
      .filter(d => d.value != null && d.value > 0) as { date: string; value: number }[]
  }, [scans, metric.key])

  if (dataPoints.length < 2) {
    return (
      <div className={light ? "min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4" : "bg-white/[0.03] border border-white/[0.08] rounded-xl p-4"}>
        <div className="flex items-center gap-2 mb-2">
          <div className="w-2.5 h-2.5 rounded-full" style={{ background: metric.color }} />
          <span className={light ? "text-sm font-bold text-slate-800" : "text-[13px] text-slate-400 font-semibold"}>{metric.label}</span>
        </div>
        <p className={light ? "text-sm text-slate-700" : "text-xs text-slate-600"}>
          {dataPoints.length === 0 ? 'No data yet' : 'Need at least 2 scans to show trends'}
        </p>
        {dataPoints.length === 1 && (
          <p className={`${light ? "text-3xl font-black tracking-tight" : "text-xl font-bold"} tabular-nums mt-1 ${metric.tailwindText}`}>
            {dataPoints[0].value.toFixed(1)} <span className={light ? "text-sm font-medium text-slate-700" : "text-xs text-slate-500"}>{metric.unit}</span>
          </p>
        )}
      </div>
    )
  }

  const values = dataPoints.map(d => d.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1
  const padding = range * 0.1

  const chartWidth = 300
  const chartHeight = compact ? 80 : 100
  const paddingX = 0
  const paddingY = 8

  const points = dataPoints.map((d, i) => ({
    x: paddingX + (i / (dataPoints.length - 1)) * (chartWidth - 2 * paddingX),
    y: paddingY + (1 - (d.value - (min - padding)) / (range + 2 * padding)) * (chartHeight - 2 * paddingY),
    value: d.value,
    date: d.date,
  }))

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${chartHeight} L ${points[0].x} ${chartHeight} Z`

  const latest = dataPoints[dataPoints.length - 1]
  const first = dataPoints[0]
  const totalChange = latest.value - first.value
  const isImproved = metric.lowerIsBetter ? totalChange < 0 : totalChange > 0
  const changeColor = Math.abs(totalChange) < 0.1 ? (light ? 'text-slate-700' : 'text-slate-500') : isImproved ? (light ? 'text-green-800' : 'text-green-400') : (light ? 'text-red-800' : 'text-red-400')
  const changePrefix = totalChange > 0 ? '+' : ''

  return (
    <div className={light ? "min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4 relative" : "bg-white/[0.03] border border-white/[0.08] rounded-xl p-4 relative overflow-hidden"}>
      <div className={light ? "flex flex-wrap items-start justify-between gap-2 mb-3" : "flex items-center justify-between mb-2"}>
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full" style={{ background: metric.color }} />
          <span className={light ? "text-sm font-bold text-slate-800" : "text-[13px] text-slate-400 font-semibold"}>{metric.label}</span>
        </div>
        <div className="text-right">
          <span className={`${light ? "text-3xl font-black tracking-tight" : "text-lg font-bold"} tabular-nums ${metric.tailwindText}`}>
            {latest.value.toFixed(1)}
          </span>
          <span className={light ? "text-sm text-slate-700 ml-1" : "text-[11px] text-slate-500 ml-1"}>{metric.unit}</span>
        </div>
      </div>

      <svg
        role="img"
        aria-label={`${metric.label}: ${first.value.toFixed(1)} ${metric.unit} on ${formatDateFull(first.date)} to ${latest.value.toFixed(1)} ${metric.unit} on ${formatDateFull(latest.date)}`}
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        className={compact ? 'w-full h-[60px] block' : 'w-full h-[80px] block'}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={`grad-${metric.key}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={metric.color} stopOpacity="0.25" />
            <stop offset="100%" stopColor={metric.color} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#grad-${metric.key})`} />
        <path d={linePath} fill="none" stroke={metric.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={i === points.length - 1 ? 4 : 2.5} fill={metric.color} stroke={i === points.length - 1 ? (light ? '#f8fafc' : '#0f172a') : 'none'} strokeWidth={i === points.length - 1 ? 2 : 0} />
        ))}
      </svg>

      <div className={light ? "flex flex-wrap justify-between items-center gap-2 mt-3" : "flex justify-between items-center mt-2"}>
        <span className={light ? "text-xs text-slate-700" : "text-[10px] text-slate-600"}>
          {formatDate(first.date)} — {formatDate(latest.date)}
        </span>
        <span className={`${light ? "text-sm" : "text-[11px]"} font-semibold tabular-nums ${changeColor}`}>
          {changePrefix}{totalChange.toFixed(1)} {metric.unit}
        </span>
      </div>
    </div>
  )
}

function SummaryCard({ scans, metric, light = false }: { scans: ScanData[]; metric: MetricConfig; light?: boolean }) {
  const dataPoints = scans
    .map(s => ({ value: s[metric.key] as number | null }))
    .filter(d => d.value != null && d.value > 0) as { value: number }[]

  if (dataPoints.length === 0) return null

  const latest = dataPoints[dataPoints.length - 1].value
  const previous = dataPoints.length >= 2 ? dataPoints[dataPoints.length - 2].value : null
  const change = previous != null ? latest - previous : null
  const isImproved = change != null && (metric.lowerIsBetter ? change < 0 : change > 0)
  const changeColor = change == null || Math.abs(change) < 0.05 ? (light ? 'text-slate-700' : 'text-slate-500') : isImproved ? (light ? 'text-green-800' : 'text-green-400') : (light ? 'text-red-800' : 'text-red-400')
  const arrow = change != null ? (change > 0 ? '▲' : change < 0 ? '▼' : '●') : ''

  return (
    <div className={`${metric.tailwindBg} ${light ? "min-w-0 border border-slate-200 rounded-xl p-4" : "border border-white/5 rounded-lg p-3"} text-center`}>
      <div className={light ? "text-xs font-bold text-slate-700 uppercase tracking-wide mb-2" : "text-[10px] text-slate-500 uppercase tracking-wider mb-1"}>{metric.shortLabel}</div>
      <div className={`${light ? "text-3xl font-black tracking-tight" : "text-lg font-bold"} tabular-nums ${metric.tailwindText}`}>{latest.toFixed(1)}</div>
      <div className={light ? "text-sm text-slate-700 mt-1" : "text-[10px] text-slate-500 mt-0.5"}>{metric.unit}</div>
      {change != null && (
        <div className={`${light ? "text-sm font-semibold" : "text-[11px]"} tabular-nums mt-1 ${changeColor}`}>
          {arrow} {Math.abs(change).toFixed(1)}
        </div>
      )}
    </div>
  )
}

export default function InBodyProgressCharts({ scans, compact = false, appearance = 'dark' }: InBodyProgressChartsProps) {
  const [showAll, setShowAll] = useState(false)

  const sortedScans = useMemo(() => {
    return [...scans].sort((a, b) => a.scan_date.localeCompare(b.scan_date))
  }, [scans])

  const light = appearance === 'light'

  if (sortedScans.length === 0) {
    return (
      <div className={light ? "min-w-0 rounded-2xl border border-slate-200 bg-white p-8 text-center" : "bg-white/[0.03] border border-white/[0.08] rounded-xl p-8 text-center"}>
        <div className="text-3xl mb-3">📊</div>
        <p className={light ? "text-lg font-bold text-slate-950" : "text-slate-500 text-sm"}>No InBody scans yet</p>
        <p className={light ? "text-sm text-slate-700 mt-2" : "text-slate-600 text-xs mt-1"}>Add your first scan to start tracking body composition trends</p>
      </div>
    )
  }

  const metrics = light ? METRICS.map(metric => ({ ...metric, ...LIGHT_METRIC_STYLES[metric.key] })) : METRICS
  const primaryMetrics = metrics.slice(0, 4)
  const secondaryMetrics = metrics.slice(4)

  return (
    <section className={light ? "min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" : undefined}>
      {/* Section header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className={light ? `${compact ? 'text-lg' : 'text-xl sm:text-2xl'} font-extrabold tracking-tight text-slate-950` : `${compact ? 'text-[15px]' : 'text-lg'} font-bold text-slate-100`}>
            Body Composition Trends
          </h3>
          <p className={light ? "mt-2 text-sm leading-relaxed text-slate-700" : "text-xs text-slate-600 mt-0.5"}>
            {sortedScans.length} scan{sortedScans.length !== 1 ? 's' : ''} · {formatDateFull(sortedScans[0].scan_date)} — {formatDateFull(sortedScans[sortedScans.length - 1].scan_date)}
          </p>
        </div>
      </div>

      {/* Summary cards — responsive: 3 cols mobile, 5 cols desktop */}
      <div className={`grid ${compact ? 'grid-cols-2 sm:grid-cols-4' : light ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5' : 'grid-cols-3 sm:grid-cols-5'} gap-2 mb-4`}>
        {(compact ? primaryMetrics : metrics).map(m => (
          <SummaryCard key={m.key} scans={sortedScans} metric={m} light={light} />
        ))}
      </div>

      {/* Trend charts — 1 col mobile, 2 cols desktop */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {primaryMetrics.map(m => (
          <TrendChart key={m.key} scans={sortedScans} metric={m} compact={compact} light={light} />
        ))}
      </div>

      {/* Show more toggle */}
      {!compact && secondaryMetrics.length > 0 && (
        <>
          {showAll && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              {secondaryMetrics.map(m => (
                <TrendChart key={m.key} scans={sortedScans} metric={m} light={light} />
              ))}
            </div>
          )}
          <button
            onClick={() => setShowAll(!showAll)}
            aria-expanded={showAll}
            className={light ? "block min-h-11 mx-auto mt-4 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-purple-600 hover:bg-purple-600/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2" : "block mx-auto mt-3 bg-transparent border border-white/10 text-slate-400 text-xs px-4 py-1.5 rounded-full hover:border-white/20 hover:text-slate-300 transition-colors"}
          >
            {showAll ? 'Show less' : 'Show more metrics'}
          </button>
        </>
      )}
    </section>
  )
}
