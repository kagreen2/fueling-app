'use client'

import React, { useId } from 'react'
import clsx from 'clsx'
import { twMerge } from 'tailwind-merge'

const cn = (...values: Parameters<typeof clsx>) => twMerge(clsx(...values))
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2 focus-visible:ring-offset-white'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  isLoading?: boolean
  children: React.ReactNode
}

export function Button({ variant = 'primary', size = 'md', isLoading = false, children, className, disabled, ...props }: ButtonProps) {
  const variants = {
    primary: 'bg-[#AAFF00] text-slate-950 hover:bg-[#9aeb00]',
    secondary: 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100',
    ghost: 'bg-transparent text-purple-600 hover:bg-purple-600/10',
    danger: 'bg-red-700 text-white hover:bg-red-800',
  }
  const sizes = { sm: 'px-3 py-2 text-sm', md: 'px-4 py-3 text-base', lg: 'w-full px-6 py-4 text-lg' }
  return <button className={cn('inline-flex min-h-11 items-center justify-center gap-2 rounded-xl font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60', focus, variants[variant], sizes[size], className)} disabled={disabled || isLoading} aria-busy={isLoading || undefined} {...props}>
    {isLoading ? <span role="status" className="flex items-center justify-center gap-2"><span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" />Loading…</span> : children}
  </button>
}

interface CardProps {
  children: React.ReactNode
  className?: string
  onClick?: () => void
  variant?: 'default' | 'elevated' | 'outlined'
  interactive?: boolean
}

export function Card({ children, className, onClick, variant = 'default', interactive = false }: CardProps) {
  return <div className={cn('min-w-0 rounded-2xl border border-slate-200 bg-white p-5 text-slate-950 sm:p-6', variant === 'elevated' && 'shadow-sm', variant === 'outlined' && 'border-2', (interactive || onClick) && `cursor-pointer hover:border-purple-600 ${focus}`, className)} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} onKeyDown={onClick ? event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onClick() } } : undefined}>{children}</div>
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return <div className="mb-4 flex min-w-0 flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h3 className="text-xl font-extrabold leading-tight tracking-tight text-slate-950 sm:text-2xl">{title}</h3>{subtitle && <p className="mt-2 text-sm leading-relaxed text-slate-700">{subtitle}</p>}</div>{action && <div>{action}</div>}</div>
}
export function CardContent({ children, className }: { children: React.ReactNode; className?: string }) { return <div className={className}>{children}</div> }
export function CardFooter({ children, className }: { children: React.ReactNode; className?: string }) { return <div className={cn('mt-4 border-t border-slate-200 pt-4', className)}>{children}</div> }

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> { label?: string; error?: string; helperText?: string; icon?: React.ReactNode }
const inputStyle = `w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60 ${focus}`

export function Input({ label, error, helperText, icon, className, id, ...props }: InputProps) {
  const generatedId = useId()
  const inputId = id || generatedId
  const description = error || helperText
  return <div className="w-full min-w-0">{label && <label htmlFor={inputId} className="mb-2 block text-base font-bold text-slate-950">{label}</label>}<div className="relative">{icon && <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-600">{icon}</span>}<input id={inputId} aria-invalid={error ? true : undefined} aria-describedby={description ? `${inputId}-help` : undefined} className={cn(inputStyle, error && 'border-red-700', icon && 'pl-10', className)} {...props} /></div>{description && <p id={`${inputId}-help`} role={error ? 'alert' : undefined} className={cn('mt-2 text-sm leading-relaxed', error ? 'text-red-800' : 'text-slate-700')}>{description}</p>}</div>
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> { label?: string; error?: string; options: Array<{ value: string; label: string }> }
export function Select({ label, error, options, className, id, ...props }: SelectProps) {
  const generatedId = useId()
  const inputId = id || generatedId
  return <div className="w-full min-w-0">{label && <label htmlFor={inputId} className="mb-2 block text-base font-bold text-slate-950">{label}</label>}<select id={inputId} aria-invalid={error ? true : undefined} aria-describedby={error ? `${inputId}-error` : undefined} className={cn(inputStyle, error && 'border-red-700', className)} {...props}><option value="">Select...</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{error && <p id={`${inputId}-error`} role="alert" className="mt-2 text-sm text-red-800">{error}</p>}</div>
}

interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> { label?: string; error?: string }
export function TextArea({ label, error, className, id, ...props }: TextAreaProps) {
  const generatedId = useId()
  const inputId = id || generatedId
  return <div className="w-full min-w-0">{label && <label htmlFor={inputId} className="mb-2 block text-base font-bold text-slate-950">{label}</label>}<textarea id={inputId} aria-invalid={error ? true : undefined} aria-describedby={error ? `${inputId}-error` : undefined} className={cn(inputStyle, 'min-h-28 resize-y', error && 'border-red-700', className)} {...props} />{error && <p id={`${inputId}-error`} role="alert" className="mt-2 text-sm text-red-800">{error}</p>}</div>
}

interface StatCardProps {
  icon?: React.ReactNode; label: string; value: string | number; unit?: string
  trend?: 'up' | 'down' | 'neutral'; trendValue?: string
  color?: 'green' | 'blue' | 'yellow' | 'red' | 'purple'; size?: 'sm' | 'md' | 'lg'
}
export function StatCard({ icon, label, value, unit, trend, trendValue, color = 'green', size = 'md' }: StatCardProps) {
  const colors = { green: 'text-green-800', blue: 'text-blue-800', yellow: 'text-amber-800', red: 'text-red-800', purple: 'text-purple-600' }
  const trends = { up: 'text-green-800', down: 'text-red-800', neutral: 'text-slate-700' }
  return <Card className={{ sm: 'p-3', md: 'p-4', lg: 'p-6' }[size]}><div className="flex min-w-0 items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="mb-2 text-sm font-bold text-slate-800">{label}</p><div className="flex flex-wrap items-baseline gap-2"><span className={cn('break-words text-3xl font-black tracking-tight sm:text-4xl', colors[color])}>{value}</span>{unit && <span className="text-sm text-slate-700">{unit}</span>}</div>{trend && trendValue && <p className={cn('mt-2 text-sm font-semibold', trends[trend])}>{trend === 'up' ? '↑' : trend === 'down' ? '↓' : '→'} {trendValue}</p>}</div>{icon && <span aria-hidden="true" className="text-2xl">{icon}</span>}</div></Card>
}

interface ProgressRingProps { percentage: number; size?: number; strokeWidth?: number; color?: string; label?: string; value?: string | number; unit?: string }
export function ProgressRing({ percentage, size = 120, strokeWidth = 8, color = '#9333EA', label, value, unit }: ProgressRingProps) {
  const radius = (size - strokeWidth) / 2
  const circumference = radius * 2 * Math.PI
  const safePercentage = Number.isFinite(percentage) ? Math.max(0, Math.min(100, percentage)) : 0
  return <div className="flex min-w-0 flex-col items-center gap-3"><div className="relative max-w-full" style={{ width: size, height: size }}><svg aria-hidden="true" width={size} height={size} className="max-w-full -rotate-90"><circle cx={size / 2} cy={size / 2} r={radius} stroke="#e2e8f0" strokeWidth={strokeWidth} fill="none" /><circle cx={size / 2} cy={size / 2} r={radius} stroke={color} strokeWidth={strokeWidth} fill="none" strokeDasharray={circumference} strokeDashoffset={circumference - safePercentage / 100 * circumference} strokeLinecap="round" /></svg><div className="absolute inset-0 flex items-center justify-center">{value !== undefined && <div className="text-center text-3xl font-black text-slate-950">{value}{unit && <span className="ml-1 text-sm font-medium text-slate-700">{unit}</span>}</div>}</div></div>{label && <p className="text-center text-sm font-semibold text-slate-700">{label}</p>}</div>
}

export const athletePageStyle = { fontFamily: 'var(--font-geist-sans), sans-serif', colorScheme: 'light' as const }
export const athleteFocusStyle = focus
