import Link from 'next/link'
import TerminalIllustration from '@/components/illustrations/TerminalIllustration'

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center py-16 text-center">
      <div className="mb-8 w-full max-w-[260px] select-none">
        <TerminalIllustration variant="notFound" className="h-auto w-full drop-shadow-sm" />
      </div>
      <p className="text-sm font-semibold text-neutral-500">404</p>
      <h1 className="page-title mt-2">Page not found</h1>
      <p className="page-subtitle mt-2 max-w-md">
        That URL doesn&apos;t match any page in TierUp AI. Check the address or go back to Jobs.
      </p>
      <Link href="/jobs" className="btn-primary mt-8 inline-flex">
        Go to Jobs
      </Link>
    </div>
  )
}
