'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { api } from '@/lib/api'

const navLinks: { href: string; label: string; title?: string }[] = [
  { href: '/jobs', label: 'Jobs' },
  { href: '/validate', label: 'Validate', title: 'Check a job — visa sponsor, salary, profile match' },
  { href: '/cv', label: 'CV' },
  { href: '/applications', label: 'Applications' },
  {
    href: '/profile',
    label: 'Profile',
    title: 'Your saved profile—structured to stay in sync with LinkedIn',
  },
]

export default function Navbar() {
  const pathname = usePathname()
  const [apiOk, setApiOk] = useState<boolean | null>(null)

  useEffect(() => {
    let cancelled = false

    async function check() {
      try {
        await api.post('/api/ping', { text: 'Hi' })
        if (!cancelled) setApiOk(true)
      } catch {
        if (!cancelled) setApiOk(false)
      }
    }

    void check()
    const t = window.setInterval(check, 15_000)
    return () => {
      cancelled = true
      window.clearInterval(t)
    }
  }, [])

  return (
    <header className="app-site-header">
      <div className="app-site-header-inner">
        <Link href="/jobs" className="brand">
          <span className="brand-title flex items-center gap-2">
            <span>TierUp</span>
            <span
              className={[
                'inline-block h-2.5 w-2.5 rounded-full',
                apiOk === null ? 'bg-neutral-300' : '',
                apiOk === true ? 'bg-green-500' : '',
                apiOk === false ? 'bg-red-500' : '',
              ].filter(Boolean).join(' ')}
              aria-label={apiOk === null ? 'Checking API' : apiOk ? 'API connected' : 'API offline'}
              title={apiOk === null ? 'Checking API…' : apiOk ? 'API connected' : 'API offline'}
            />
          </span>
          <span className="brand-tag">Built for international students</span>
        </Link>

        <nav aria-label="Main">
          {navLinks.map(({ href, label, title }) => {
            const isActive = pathname === href || pathname.startsWith(href + '/')
            return (
              <Link
                key={href}
                href={href}
                title={title}
                className={isActive ? 'nav-active' : undefined}
              >
                {label}
              </Link>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
