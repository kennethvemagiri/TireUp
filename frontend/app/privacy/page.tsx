import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Privacy Policy — TierUp AI',
  description: 'Privacy Policy for TierUp AI',
  robots: { index: false, follow: false },
}

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl pb-8">
      <div className="section-label">Legal</div>
      <h1 className="page-title">Privacy Policy</h1>
      <p className="mb-8 text-[12px] text-neutral-400">Last updated: March 2026</p>

      <div className="space-y-4 text-[13px] leading-relaxed text-neutral-600">
        <p>
          This policy describes how information may be handled when you use TierUp AI (&quot;we&quot;, &quot;our&quot;,
          or &quot;us&quot;).
        </p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">1. Information you provide</h2>
        <p>
          When you use the app, you may enter profile data, job search parameters, application notes, and similar
          content. If you self-host or run the included backend locally, that data may be stored in local files or a
          local database on your machine or server, depending on your configuration—not on our servers unless you
          deploy to infrastructure you control.
        </p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">2. Third-party services</h2>
        <p>The Service may send requests to third parties to power features, for example:</p>
        <ul className="ml-5 list-disc space-y-1">
          <li>
            <strong className="text-neutral-800">AI providers</strong> (such as Anthropic) for analysis and text
            generation—subject to their terms and privacy policies.
          </li>
          <li>
            <strong className="text-neutral-800">Job data tools</strong> (such as Apify) when configured—to obtain
            public job listings.
          </li>
        </ul>
        <p className="pt-1">Those providers may process request content according to their own policies.</p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">3. Cookies and local storage</h2>
        <p>
          The web app may use browser storage to keep UI state or preferences. This project does not add third-party
          advertising trackers by default; review your deployment if you add analytics.
        </p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">4. Security</h2>
        <p>
          If you self-host, keep API keys in environment variables or a secure secret store—not in client-side code or
          public repositories.
        </p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">5. Children</h2>
        <p>The Service is not directed at children under 13.</p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">6. Changes</h2>
        <p>We may update this policy; the date at the top will change when we do.</p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">7. Contact</h2>
        <p>For privacy questions, use the contact method provided for your deployment of TierUp AI, if any.</p>
      </div>

      <p className="mt-10 border-t border-neutral-200 pt-6 text-[12px] text-neutral-400">
        <Link href="/jobs" className="font-medium text-neutral-600 hover:text-neutral-950">
          ← Back to Jobs
        </Link>
      </p>
    </div>
  )
}
