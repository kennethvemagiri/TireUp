'use client'

import { useState } from 'react'
import { streamPost } from '@/lib/api'

interface ValidationResult {
  company: string
  job_title: string
  score: number
  fit: string
  gaps: string
  tips: string[]
  red_flags: string[]
  visa_note: string
  salary_text: string | null
  salary_num: number | null
  salary_ok: boolean | null
  salary_threshold: number
  is_sponsor: boolean
  sponsor_match: string | null
}

function ScorePill({ score }: { score: number }) {
  const color =
    score >= 7.5 ? { bg: '#dcfce7', border: '#bbf7d0', text: '#166534' }
    : score >= 5  ? { bg: '#fef9c3', border: '#fde047', text: '#854d0e' }
    :               { bg: '#fee2e2', border: '#fecaca', text: '#991b1b' }

  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: '6px',
      background: color.bg, border: `1px solid ${color.border}`,
      borderRadius: '999px', padding: '4px 14px',
    }}>
      <span style={{ fontSize: '22px', fontWeight: 700, color: color.text, lineHeight: 1 }}>
        {score.toFixed(1)}
      </span>
      <span style={{ fontSize: '12px', color: color.text, opacity: 0.8 }}>/10</span>
    </div>
  )
}

function Badge({ ok, label, sub }: { ok: boolean | null; label: string; sub?: string }) {
  const color = ok === null
    ? { bg: '#f5f5f5', border: '#e5e5e5', text: '#525252', icon: '?' }
    : ok
    ? { bg: '#dcfce7', border: '#bbf7d0', text: '#166534', icon: '✓' }
    : { bg: '#fee2e2', border: '#fecaca', text: '#991b1b', icon: '✗' }

  return (
    <div style={{
      background: color.bg, border: `1px solid ${color.border}`,
      borderRadius: '8px', padding: '10px 14px',
      display: 'flex', flexDirection: 'column', gap: '2px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span style={{ fontWeight: 700, fontSize: '13px', color: color.text }}>
          {color.icon} {label}
        </span>
      </div>
      {sub && <span style={{ fontSize: '11px', color: color.text, opacity: 0.8 }}>{sub}</span>}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{
        fontSize: '11px', fontWeight: 600, color: '#0a0a0a',
        textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px',
      }}>
        {title}
      </div>
      {children}
    </div>
  )
}

export default function ValidatePage() {
  const [jobDesc, setJobDesc]     = useState('')
  const [loading, setLoading]     = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [result, setResult]       = useState<ValidationResult | null>(null)
  const [error, setError]         = useState('')

  async function handleValidate(e: React.FormEvent) {
    e.preventDefault()
    if (!jobDesc.trim()) return

    setLoading(true)
    setResult(null)
    setError('')
    setStatusMsg('Starting…')

    try {
      const stream = streamPost('/api/jobs/validate', { job_desc: jobDesc.trim() })
      for await (const event of stream) {
        if (event.type === 'status') {
          const d = event.data as { message?: string }
          setStatusMsg(d.message ?? '')
        } else if (event.type === 'result') {
          setResult(event.data as ValidationResult)
        } else if (event.type === 'error') {
          const d = event.data as { message?: string }
          setError(d.message ?? 'Validation failed')
        } else if (event.type === 'done') {
          setStatusMsg('')
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Validation failed')
    } finally {
      setLoading(false)
    }
  }

  const salaryLabel = result
    ? result.salary_num
      ? `£${result.salary_num.toLocaleString()} / yr`
      : result.salary_text ?? 'Not stated'
    : ''

  const salarySub = result?.salary_ok === false
    ? `Below £${result.salary_threshold.toLocaleString()} Skilled Worker threshold`
    : result?.salary_ok === true
    ? `Meets £${result?.salary_threshold.toLocaleString()} Skilled Worker threshold`
    : result?.salary_text
    ? 'Could not verify against threshold'
    : 'No salary found in JD'

  return (
    <div>
      <header className="mb-6 sm:mb-8">
        <h1 className="page-title">Job Validator</h1>
        <p className="page-subtitle max-w-2xl">
          Paste any job description — get a visa sponsor check, salary check, profile match
          score, gaps, and tips in seconds.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)] xl:gap-8">

        {/* ── LEFT: input ── */}
        <div className="flex flex-col gap-4">
          <div className="card">
            <div className="section-label mb-3">Paste job description</div>
            <form onSubmit={handleValidate} className="flex flex-col gap-3">
              <textarea
                className="input-base min-h-[280px] resize-y text-[13px]"
                placeholder="Copy the full job description from LinkedIn, Indeed, Reed, or any job board and paste it here…"
                value={jobDesc}
                onChange={(e) => setJobDesc(e.target.value)}
                rows={14}
              />
              <button
                type="submit"
                className="btn-primary min-h-[44px] w-full"
                disabled={loading || !jobDesc.trim()}
              >
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="spinner" style={{ width: '14px', height: '14px', borderTopColor: '#fff', borderColor: 'rgba(255,255,255,0.3)' }} />
                    {statusMsg || 'Validating…'}
                  </span>
                ) : 'Validate Job'}
              </button>
            </form>
          </div>

          <div className="card">
            <div className="section-label mb-2">What you get</div>
            <ul className="space-y-1.5 text-[12px] text-neutral-600 ml-4 list-disc">
              {[
                'Visa sponsor check (UK Home Office register)',
                'Salary vs Skilled Worker visa threshold (£26,200)',
                'Profile match score out of 10',
                'Why you fit this role',
                'Skills gaps to address',
                '3 tips to strengthen your application',
                'Red flags in the JD',
              ].map(i => <li key={i}>{i}</li>)}
            </ul>
          </div>
        </div>

        {/* ── RIGHT: results ── */}
        <div className="min-w-0 xl:sticky xl:top-[88px] xl:self-start flex flex-col gap-4">

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-900" role="alert">
              {error}
            </div>
          )}

          {loading && !result && (
            <div className="card flex items-center justify-center gap-3 py-12">
              <span className="spinner" />
              <span className="text-[13px] text-neutral-600">{statusMsg || 'Analysing…'}</span>
            </div>
          )}

          {result && (
            <>
              {/* Header */}
              <div className="card">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: '#0a0a0a' }}>
                      {result.job_title || 'Role'}
                    </div>
                    <div style={{ fontSize: '13px', color: '#737373', marginTop: '2px' }}>
                      {result.company}
                    </div>
                  </div>
                  <ScorePill score={result.score} />
                </div>

                {/* Badges row */}
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Badge
                    ok={result.is_sponsor}
                    label={result.is_sponsor ? 'Visa Sponsor' : 'Not Sponsor'}
                    sub={result.is_sponsor
                      ? `Matched: ${result.sponsor_match ?? result.company}`
                      : 'Not on UK Home Office register'}
                  />
                  <Badge
                    ok={result.salary_ok}
                    label={salaryLabel || 'Salary unknown'}
                    sub={salarySub}
                  />
                </div>
              </div>

              {/* Fit */}
              {result.fit && (
                <div className="card">
                  <Section title="Why you fit">
                    <p style={{ fontSize: '13px', color: '#525252', lineHeight: 1.6 }}>{result.fit}</p>
                  </Section>
                </div>
              )}

              {/* Gaps */}
              {result.gaps && (
                <div className="card">
                  <Section title="Skill gaps">
                    <p style={{ fontSize: '13px', color: '#525252', lineHeight: 1.6 }}>{result.gaps}</p>
                  </Section>
                </div>
              )}

              {/* Tips */}
              {result.tips.length > 0 && (
                <div className="card">
                  <Section title="Tips to strengthen your application">
                    <ol className="flex flex-col gap-2 mt-1">
                      {result.tips.map((tip, i) => (
                        <li key={i} style={{ display: 'flex', gap: '10px', fontSize: '13px', color: '#525252', lineHeight: 1.5 }}>
                          <span style={{ fontWeight: 700, color: '#0a0a0a', flexShrink: 0 }}>{i + 1}.</span>
                          {tip}
                        </li>
                      ))}
                    </ol>
                  </Section>
                </div>
              )}

              {/* Red flags */}
              {result.red_flags.length > 0 && (
                <div className="card" style={{ borderColor: '#fecaca' }}>
                  <Section title="⚠ Red flags">
                    <ul className="flex flex-col gap-1.5 mt-1">
                      {result.red_flags.map((flag, i) => (
                        <li key={i} style={{ fontSize: '13px', color: '#991b1b', lineHeight: 1.5 }}>
                          • {flag}
                        </li>
                      ))}
                    </ul>
                  </Section>
                </div>
              )}

              {/* Visa note */}
              {result.visa_note && (
                <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-[12px] text-blue-900">
                  <span className="font-semibold">Visa note: </span>{result.visa_note}
                </div>
              )}
            </>
          )}

          {!result && !loading && !error && (
            <div className="rounded-lg border border-dashed border-neutral-300 bg-white px-6 py-14 text-center">
              <div className="mx-auto mb-3 h-12 w-12 rounded-full border-2 border-neutral-200 bg-neutral-50" aria-hidden />
              <p className="text-sm font-medium text-neutral-700">No results yet</p>
              <p className="mx-auto mt-1 max-w-sm text-[13px] text-neutral-500">
                Paste a job description and hit Validate to see your report.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
