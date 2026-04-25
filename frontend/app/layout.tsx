import type { Metadata } from 'next'
import './critical.css'
import './globals.css'
import Navbar from '@/components/Navbar'
import SiteFooter from '@/components/SiteFooter'

export const metadata: Metadata = {
  title: 'TierUp AI',
  description:
    'Built for international students. Job search and applications from your LinkedIn profile summary.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body
        className="flex min-h-screen flex-col bg-[#fafafa] text-[#0a0a0a]"
        style={{ backgroundColor: '#fafafa', color: '#0a0a0a' }}
      >
        <Navbar />
        <main className="app-main mx-auto w-full flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  )
}
