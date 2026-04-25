'use client'

import { ActivityStats } from '@/lib/types'

interface Props {
  stats?: ActivityStats | null
  suggestedSkills?: string[]
}

export default function RightPanel({ stats, suggestedSkills }: Props) {
  return (
    <div className="flex flex-col gap-4">
      {stats ? (
        <div className="card">
          <div className="section-label">Activity</div>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-neutral-600">Searches</span>
              <span className="text-[14px] font-semibold text-neutral-950">{stats.searches}</span>
            </div>
            <div className="h-px bg-neutral-100" />
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-neutral-600">CVs generated</span>
              <span className="text-[14px] font-semibold text-neutral-950">{stats.cvs}</span>
            </div>
            <div className="h-px bg-neutral-100" />
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-neutral-600">Jobs found</span>
              <span className="text-[14px] font-semibold text-neutral-950">{stats.jobs_found}</span>
            </div>
          </div>
        </div>
      ) : null}

      {suggestedSkills && suggestedSkills.length > 0 ? (
        <div className="card">
          <div className="section-label">Trending skills</div>
          <div className="flex flex-wrap gap-1">
            {suggestedSkills.map((skill) => (
              <span
                key={skill}
                className="rounded border border-neutral-200 bg-neutral-100 px-1.5 py-0.5 text-[11px] text-neutral-600"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
