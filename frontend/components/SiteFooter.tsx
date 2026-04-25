import Link from 'next/link'

export default function SiteFooter() {
  return (
    <footer className="app-site-footer">
      <div className="app-site-footer-inner">
        <p className="app-site-footer-copy">
          © {new Date().getFullYear()} TierUp AI. All rights reserved.
        </p>
        <nav className="app-site-footer-legal" aria-label="Legal">
          <Link href="/terms">Terms of Use</Link>
          <Link href="/privacy">Privacy Policy</Link>
        </nav>
      </div>
    </footer>
  )
}
