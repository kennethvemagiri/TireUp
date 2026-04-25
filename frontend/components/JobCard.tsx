'use client'

import { JobCard as JobCardType } from '@/lib/types'
import { initials, scorePillClass } from '@/lib/utils'

interface Props {
  job: JobCardType
  onSave: (job: JobCardType) => void
  onCVPackage: (job: JobCardType) => void
  /** Saves to Applications as starred (linked from Applications → Starred). */
  onStar?: (job: JobCardType) => void
}

export default function JobCard({ job, onSave, onCVPackage, onStar }: Props) {
  const scoreClass = scorePillClass(job.score)

  return (
    <div className="card flex flex-col gap-3">
      {/* Header row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          {/* Logo initials */}
          <div
            style={{
              width: '36px',
              height: '36px',
              background: '#0a0a0a',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 600,
              letterSpacing: '0.02em',
            }}
          >
            {initials(job.company)}
          </div>

          {/* Title + company */}
          <div className="flex-1 min-w-0">
            <div
              style={{
                fontSize: '14px',
                fontWeight: 600,
                color: '#0a0a0a',
                lineHeight: '1.3',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={job.title}
            >
              {job.title}
            </div>
            <div
              style={{
                fontSize: '12px',
                color: '#737373',
                marginTop: '1px',
              }}
            >
              {job.company}
            </div>
          </div>
        </div>

        {/* Score pill */}
        <div
          className={`border text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0 ${scoreClass}`}
          title={`Match score: ${job.score}/10`}
        >
          {typeof job.score === 'number' ? job.score.toFixed(1) : job.score}
        </div>
      </div>

      {/* Meta row */}
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {job.location && (
          <span
            style={{ fontSize: '12px', color: '#737373', display: 'flex', alignItems: 'center', gap: '3px' }}
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
              <circle cx="12" cy="10" r="3"/>
            </svg>
            {job.location}
          </span>
        )}
        {job.salary && (
          <span style={{ fontSize: '12px', color: '#737373' }}>
            {job.salary}
          </span>
        )}
        {job.type && (
          <span
            style={{
              fontSize: '11px',
              color: '#525252',
              background: '#f5f5f5',
              border: '1px solid #e5e5e5',
              borderRadius: '4px',
              padding: '1px 6px',
            }}
          >
            {job.type}
          </span>
        )}
        {job.level && (
          <span
            style={{
              fontSize: '11px',
              color: '#525252',
              background: '#f5f5f5',
              border: '1px solid #e5e5e5',
              borderRadius: '4px',
              padding: '1px 6px',
            }}
          >
            {job.level}
          </span>
        )}
        {job.is_uk_job && job.visa_sponsored && (
          <span
            style={{
              fontSize: '11px',
              color: '#166534',
              background: '#dcfce7',
              border: '1px solid #bbf7d0',
              borderRadius: '4px',
              padding: '1px 6px',
              fontWeight: 600,
            }}
            title="Listed on UK Home Office sponsor register"
          >
            ✓ Visa Sponsor
          </span>
        )}
        {job.is_uk_job && job.visa_sponsored === false && (
          <span
            style={{
              fontSize: '11px',
              color: '#991b1b',
              background: '#fee2e2',
              border: '1px solid #fecaca',
              borderRadius: '4px',
              padding: '1px 6px',
              fontWeight: 600,
            }}
            title="Not found on UK Home Office sponsor register"
          >
            ✗ Not Sponsor
          </span>
        )}
        {job.posted && (
          <span style={{ fontSize: '12px', color: '#a3a3a3', marginLeft: 'auto' }}>
            {job.posted}
          </span>
        )}
      </div>

      {/* Fit / Gaps / Tip */}
      {job.fit && (
        <div>
          <span style={{ fontSize: '11px', fontWeight: 600, color: '#0a0a0a', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Fit
          </span>
          <p style={{ fontSize: '13px', color: '#525252', marginTop: '2px', lineHeight: '1.5' }}>
            {job.fit}
          </p>
        </div>
      )}
      {job.gaps && (
        <div>
          <span style={{ fontSize: '11px', fontWeight: 600, color: '#0a0a0a', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Gaps
          </span>
          <p style={{ fontSize: '13px', color: '#525252', marginTop: '2px', lineHeight: '1.5' }}>
            {job.gaps}
          </p>
        </div>
      )}
      {job.tip && (
        <div>
          <span style={{ fontSize: '11px', fontWeight: 600, color: '#0a0a0a', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Tip
          </span>
          <p style={{ fontSize: '13px', color: '#525252', marginTop: '2px', lineHeight: '1.5' }}>
            {job.tip}
          </p>
        </div>
      )}

      {/* Footer row */}
      <div
        className="flex flex-col gap-2 border-t border-neutral-100 pt-2 sm:flex-row sm:items-center sm:justify-between"
        style={{ marginTop: '4px' }}
      >
        <div className="min-w-0">
          {job.url ? (
            <a
              href={job.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[12px] text-neutral-950 underline underline-offset-2"
            >
              View posting →
            </a>
          ) : (
            <span />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {onStar ? (
            <button
              type="button"
              onClick={() => onStar(job)}
              className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-neutral-800 hover:bg-neutral-50"
              aria-label="Star this job for Applications"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
              </svg>
              Star
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onSave(job)}
            className="btn-secondary"
            style={{ padding: '5px 12px', fontSize: '12px' }}
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => onCVPackage(job)}
            className="btn-primary"
            style={{ padding: '5px 12px', fontSize: '12px' }}
          >
            CV Package
          </button>
        </div>
      </div>
    </div>
  )
}
