'use client'

import type { ReactNode } from 'react'
import OrgBrand from '@/components/OrgBrand'
import { athletePageStyle } from '@/components/athlete-ui'

interface AuthPageShellProps {
  title: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}

/** Presentation only: authentication and routing remain in the calling page. */
export default function AuthPageShell({ title, subtitle, children, footer, wide = false }: AuthPageShellProps) {
  return (
    <main style={athletePageStyle} className="flex min-h-screen flex-col items-center justify-center bg-[#f6f7fa] px-4 py-8 text-slate-950 sm:px-6 sm:py-12">
      <div className={`w-full min-w-0 ${wide ? 'max-w-xl' : 'max-w-md'}`}>
        <header className="mb-7 text-center sm:mb-8">
          <div className="mb-6 flex min-w-0 justify-center">
            <OrgBrand size="lg" appearance="light" className="max-w-full [&>span]:break-words [&>span]:text-left" />
          </div>
          <h1 className="text-[2.25rem] font-black leading-[1.06] tracking-tight text-slate-950 sm:text-5xl">{title}</h1>
          {subtitle && <p className="mx-auto mt-3 max-w-sm text-base leading-relaxed text-slate-700">{subtitle}</p>}
        </header>
        {children}
        {footer && <footer className="mt-6 text-center sm:mt-8">{footer}</footer>}
      </div>
    </main>
  )
}
