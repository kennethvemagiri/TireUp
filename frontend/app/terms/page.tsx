import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Terms of Use — TierUp AI',
  description: 'Terms of Use for TierUp AI',
  robots: { index: false, follow: false },
}

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl pb-8">
      <div className="section-label">Legal</div>
      <h1 className="page-title">Terms of Use</h1>
      <p className="mb-8 text-[12px] text-neutral-400">Last updated: March 2026</p>

      <div className="space-y-4 text-[13px] leading-relaxed text-neutral-600">
        <p>
          By accessing or using TierUp AI (&quot;the Service&quot;), you agree to be bound by these Terms of Use. If
          you do not agree, please do not use the Service.
        </p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">1. About TierUp AI</h2>
        <p>
          TierUp AI is a personal project and AI-assisted job search tool. It is provided for personal,
          non-commercial use unless otherwise agreed in writing.
        </p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">2. Acceptable use</h2>
        <p>You agree to use the Service only for lawful purposes. You may not:</p>
        <ul className="ml-5 list-disc space-y-1">
          <li>Attempt to reverse-engineer, scrape, or abuse underlying APIs beyond normal use of the app</li>
          <li>Use the Service to harass, harm, or deceive others</li>
          <li>Attempt to gain unauthorised access to any systems</li>
          <li>Use the Service in any way that violates applicable laws or regulations</li>
        </ul>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">3. AI-generated content</h2>
        <p>
          The Service may use AI (for example Anthropic Claude) to produce job-related text, scores, and suggestions.
          That content is informational only. We do not guarantee accuracy, completeness, or fitness for a particular
          purpose. You are responsible for decisions you make using it.
        </p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">4. Third-party services</h2>
        <p>
          The Service may rely on third-party APIs and data sources (for example job listings or AI providers). Your
          use of those services may be subject to their terms. We are not responsible for third-party availability,
          accuracy, or policies.
        </p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">5. Intellectual property</h2>
        <p>
          The TierUp AI interface and original code are protected by applicable intellectual property laws. Job
          listing data belongs to respective publishers and platforms.
        </p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">6. Disclaimer of warranties</h2>
        <p>
          The Service is provided &quot;as is&quot; without warranty of any kind. We do not guarantee uninterrupted or
          error-free operation, or that listings are current or complete.
        </p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">7. Limitation of liability</h2>
        <p>
          To the fullest extent permitted by law, the operator of TierUp AI shall not be liable for any indirect,
          incidental, or consequential damages arising from your use of the Service.
        </p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">8. Changes</h2>
        <p>We may update these Terms from time to time. Continued use after changes constitutes acceptance of the updated Terms.</p>

        <h2 className="mt-8 text-[15px] font-semibold text-neutral-950">9. Contact</h2>
        <p>For questions about these Terms, use the contact options you have been given for this deployment, if any.</p>
      </div>

      <p className="mt-10 border-t border-neutral-200 pt-6 text-[12px] text-neutral-400">
        <Link href="/jobs" className="font-medium text-neutral-600 hover:text-neutral-950">
          ← Back to Jobs
        </Link>
      </p>
    </div>
  )
}
