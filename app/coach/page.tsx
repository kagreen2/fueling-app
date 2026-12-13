'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import RouteLoading from '@/components/ui/RouteLoading'

export default function CoachRedirect() {
  const router = useRouter()

  useEffect(() => {
    router.replace('/coach/dashboard')
  }, [router])

  return <RouteLoading appearance="light" compact label="Loading coach dashboard..." />
}
