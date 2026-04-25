'use client'

import { useState, useRef, useEffect } from 'react'
import JobCard from '@/components/JobCard'
import RightPanel from '@/components/RightPanel'
import { streamPost, api } from '@/lib/api'
import { Application, JobCard as JobCardType, ActivityStats } from '@/lib/types'

const SALARY_OPTIONS = [
  { value: '', label: 'Any salary' },
  { value: '20000', label: '£20k+' },
  { value: '30000', label: '£30k+' },
  { value: '40000', label: '£40k+' },
  { value: '50000', label: '£50k+' },
  { value: '60000', label: '£60k+' },
  { value: '70000', label: '£70k+' },
  { value: '80000', label: '£80k+' },
  { value: '100000', label: '£100k+' },
]

const EXPERIENCE_OPTIONS = [
  { value: '', label: 'Any level' },
  { value: 'entry', label: 'Entry level' },
  { value: 'junior', label: 'Junior' },
  { value: 'mid', label: 'Mid level' },
  { value: 'senior', label: 'Senior' },
  { value: 'lead', label: 'Lead / Principal' },
  { value: 'director', label: 'Director' },
]

const LIMIT_OPTIONS = [
  { value: '5', label: '5 jobs' },
  { value: '10', label: '10 jobs' },
  { value: '20', label: '20 jobs' },
  { value: '50', label: '50 jobs' },
]

const BATCH_OPTIONS = [
  { value: '3', label: 'Top 3' },
  { value: '5', label: 'Top 5' },
  { value: '10', label: 'Top 10' },
]

const LINKEDIN_TIME_OPTIONS = [
  { value: '', label: 'Any time' },
  { value: 'day', label: 'Past 24 hours (f_TPR)' },
  { value: 'week', label: 'Past week' },
  { value: 'month', label: 'Past month' },
]

const SUGGESTED_SKILLS = [
  'TypeScript', 'React', 'Node.js', 'Python', 'FastAPI', 'AWS', 'Docker', 'Kubernetes',
  'PostgreSQL', 'GraphQL', 'Next.js', 'Tailwind CSS',
]

function SearchFilterFields({
  salary,
  setSalary,
  experience,
  setExperience,
  limit,
  setLimit,
  datePosted,
  setDatePosted,
}: {
  salary: string
  setSalary: (v: string) => void
  experience: string
  setExperience: (v: string) => void
  limit: string
  setLimit: (v: string) => void
  datePosted: string
  setDatePosted: (v: string) => void
}) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label className="text-[12px] font-medium text-neutral-600">Date posted</label>
        <select className="input-base min-h-[44px] md:min-h-0" value={datePosted} onChange={(e) => setDatePosted(e.target.value)}>
          {LINKEDIN_TIME_OPTIONS.map((o) => (
            <option key={o.value || 'any'} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-[12px] font-medium text-neutral-600">Salary</label>
        <select className="input-base min-h-[44px] md:min-h-0" value={salary} onChange={(e) => setSalary(e.target.value)}>
          {SALARY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-[12px] font-medium text-neutral-600">Experience</label>
        <select
          className="input-base min-h-[44px] md:min-h-0"
          value={experience}
          onChange={(e) => setExperience(e.target.value)}
        >
          {EXPERIENCE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-[12px] font-medium text-neutral-600">Max results</label>
        <select className="input-base min-h-[44px] md:min-h-0" value={limit} onChange={(e) => setLimit(e.target.value)}>
          {LIMIT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </>
  )
}

export default function JobsPage() {
  const [jobTitle, setJobTitle] = useState('')
  const [company, setCompany] = useState('')
  const [location, setLocation] = useState('')
  const [salary, setSalary] = useState('')
  const [experience, setExperience] = useState('')
  const [limit, setLimit] = useState('10')

  /** Apify: paste a full LinkedIn jobs URL, or set geo + time + keywords below. */
  const [linkedinSearchUrl, setLinkedinSearchUrl] = useState('')
  const [linkedinGeoId, setLinkedinGeoId] = useState('')
  const [linkedinTimeFilter, setLinkedinTimeFilter] = useState('')
  const [keywordTagsInput, setKeywordTagsInput] = useState('')

  const [jobs, setJobs] = useState<JobCardType[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [isAnalysing, setIsAnalysing] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [statusMsg, setStatusMsg] = useState('')
  const [searchError, setSearchError] = useState('')
  const [searchSource, setSearchSource] = useState<'apify' | 'web' | null>(null)

  const [batchN, setBatchN] = useState('3')
  const [isBatching, setIsBatching] = useState(false)
  const [batchOutputs, setBatchOutputs] = useState<Map<number, string>>(new Map())
  const [batchCurrentIdx, setBatchCurrentIdx] = useState<number | null>(null)

  const [stats, setStats] = useState<ActivityStats | null>(null)

  const [titleSuggestions, setTitleSuggestions] = useState<string[]>([])
  const [companySuggestions, setCompanySuggestions] = useState<string[]>([])
  const [locationSuggestions, setLocationSuggestions] = useState<string[]>([])
  const [titleSuggestLoaded, setTitleSuggestLoaded] = useState(false)
  const [titleSuggestError, setTitleSuggestError] = useState(false)

  const searchTextRef = useRef('')

  async function refreshActivityStats() {
    try {
      const data = await api.get<{ searches: number; cvs: number; jobs_found: number }>('/api/activity')
      setStats({
        searches: data.searches,
        cvs: data.cvs,
        jobs_found: data.jobs_found,
      })
    } catch {
      // backend may be offline
    }
  }

  useEffect(() => {
    void refreshActivityStats()
  }, [])

  useEffect(() => {
    const t = window.setTimeout(() => {
      void (async () => {
        const MAX_RETRIES = 5
        for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
          try {
            setTitleSuggestError(false)
            const r = await api.get<{ suggestions: string[] }>(
              `/api/suggest/titles?q=${encodeURIComponent(jobTitle)}`
            )
            setTitleSuggestions(r.suggestions ?? [])
            setTitleSuggestLoaded(true)
            return // success
          } catch {
            if (attempt < MAX_RETRIES - 1) {
              await new Promise(res => window.setTimeout(res, 2000)) // wait 2s before retry
            } else {
              setTitleSuggestions([])
              setTitleSuggestError(true)
              setTitleSuggestLoaded(true)
            }
          }
        }
      })()
    }, 200)
    return () => window.clearTimeout(t)
  }, [jobTitle])

  useEffect(() => {
    const q = company.trim()
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          const r = await api.get<{ suggestions: string[] }>(
            `/api/suggest/companies?q=${encodeURIComponent(q)}`
          )
          setCompanySuggestions(r.suggestions ?? [])
        } catch {
          setCompanySuggestions([])
        }
      })()
    }, 200)
    return () => window.clearTimeout(t)
  }, [company])

  useEffect(() => {
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          const r = await api.get<{ suggestions: string[] }>(
            `/api/suggest/locations?q=${encodeURIComponent(location)}`
          )
          setLocationSuggestions(r.suggestions ?? [])
        } catch {
          setLocationSuggestions([])
        }
      })()
    }, 200)
    return () => window.clearTimeout(t)
  }, [location])

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search)
    const jt = sp.get('job_title')
    const loc = sp.get('location')
    const sal = sp.get('salary')
    const exp = sp.get('experience')
    const lim = sp.get('limit')
    const co = sp.get('company')
    if (jt) setJobTitle(jt)
    if (co !== null) setCompany(co)
    if (loc !== null) setLocation(loc)
    if (sal) setSalary(sal)
    if (exp) setExperience(exp)
    if (lim) setLimit(lim)
  }, [])

  async function recordSearchHistory(jobsFound: number) {
    try {
      await api.post('/api/search-history', {
        job_title: jobTitle.trim() || company.trim() || 'Search',
        company: company.trim(),
        location: location.trim(),
        salary: salary || '',
        experience: experience || '',
        limit_n: parseInt(limit, 10) || 10,
        jobs_found: jobsFound,
      })
    } catch {
      // optional; Applications still works without history
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    const hasLinkedinUrl = linkedinSearchUrl.trim().length > 0
    if (!jobTitle.trim() && !company.trim() && !hasLinkedinUrl) return

    const keyword_tags = keywordTagsInput
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)

    setIsSearching(true)
    setIsAnalysing(false)
    setSearchText('')
    setStatusMsg('')
    setSearchError('')
    setJobs([])
    setBatchOutputs(new Map())
    setBatchCurrentIdx(null)
    searchTextRef.current = ''

    let foundJobs: JobCardType[] = []

    try {
      const stream = streamPost('/api/jobs/search', {
        job_title: jobTitle,
        company: company.trim(),
        location: location || undefined,
        salary: salary || 'Any',
        experience: experience || 'Any',
        limit: parseInt(limit, 10) || 10,
        linkedin_search_url: linkedinSearchUrl.trim(),
        linkedin_geo_id: linkedinGeoId.trim(),
        linkedin_time_filter: linkedinTimeFilter,
        keyword_tags,
      })

      for await (const event of stream) {
        if (event.type === 'status') {
          const data = event.data as { message?: string }
          setStatusMsg(data.message ?? '')
        } else if (event.type === 'job') {
          // Single job arriving from Apify stream — append immediately
          const data = event.data as { job?: JobCardType; source?: 'apify' | 'web'; analysing?: boolean }
          if (data.job) {
            setJobs(prev => { const next = [...prev, data.job!]; foundJobs = next; return next })
          }
          if (data.source) setSearchSource(data.source)
          setIsAnalysing(Boolean(data.analysing))
        } else if (event.type === 'delta') {
          const data = event.data as { text?: string }
          const chunk = data.text ?? String(event.data)
          searchTextRef.current += chunk
          setSearchText(searchTextRef.current)
        } else if (event.type === 'jobs') {
          // Full scored array replacing the raw cards (Apify analysis done, or web-search cards)
          const data = event.data as { jobs?: JobCardType[]; source?: 'apify' | 'web'; analysing?: boolean }
          if (data.jobs) {
            setJobs(data.jobs)
            foundJobs = data.jobs
          }
          if (data.source) setSearchSource(data.source)
          setIsAnalysing(Boolean(data.analysing))
        } else if (event.type === 'done') {
          const data = event.data as { stats?: ActivityStats; cards?: JobCardType[] }
          setIsAnalysing(false)
          if (data.stats) setStats(data.stats)
          void refreshActivityStats()
          if (data.cards && data.cards.length > 0) {
            setJobs(data.cards)
            foundJobs = data.cards
          }
          void recordSearchHistory(foundJobs.length)
        } else if (event.type === 'error') {
          const data = event.data as { message?: string }
          setSearchError(data.message ?? 'Search failed')
        }
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed')
    } finally {
      setIsSearching(false)
    }
  }

  async function handleSave(job: JobCardType) {
    try {
      await api.post('/api/tracker', {
        title: job.title,
        company: job.company,
        url: job.url,
        status: 'saved',
        starred: false,
      })
    } catch {
      // duplicate or offline — ignore
    }
  }

  async function handleStar(job: JobCardType) {
    try {
      await api.post('/api/tracker', {
        title: job.title,
        company: job.company,
        url: job.url || '',
        status: 'saved',
        starred: true,
      })
    } catch {
      try {
        const raw = await api.get<Application[] | { applications?: Application[] }>('/api/tracker')
        const list = Array.isArray(raw) ? raw : raw.applications ?? []
        const found = list.find(
          (a) =>
            a.title.trim().toLowerCase() === job.title.trim().toLowerCase() &&
            a.company.trim().toLowerCase() === job.company.trim().toLowerCase()
        )
        if (found) {
          await api.patch(`/api/tracker/${found.id}`, { starred: true })
        }
      } catch {
        // ignore
      }
    }
  }

  async function handleCVPackage(job: JobCardType) {
    const idx = jobs.indexOf(job)
    if (idx === -1) return
    setIsBatching(true)
    setBatchCurrentIdx(idx)
    setBatchOutputs((prev) => new Map(prev).set(idx, ''))

    try {
      const stream = streamPost('/api/cv/optimize', {
        mode: job.url ? 'url' : 'text',
        job_url: job.url || '',
        job_desc: job.description || '',
      })
      let text = ''
      for await (const event of stream) {
        if (event.type === 'delta') {
          const data = event.data as { text?: string }
          text += data.text ?? String(event.data)
          setBatchOutputs((prev) => new Map(prev).set(idx, text))
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed'
      setBatchOutputs((prev) => new Map(prev).set(idx, `Error: ${msg}`))
    } finally {
      setIsBatching(false)
      setBatchCurrentIdx(null)
    }
  }

  async function handleBatchGenerate() {
    const topN = parseInt(batchN)
    const topJobs = jobs.slice(0, topN)
    if (topJobs.length === 0) return

    setIsBatching(true)
    setBatchOutputs(new Map())

    for (let i = 0; i < topJobs.length; i++) {
      const job = topJobs[i]
      setBatchCurrentIdx(i)
      setBatchOutputs((prev) => new Map(prev).set(i, ''))

      try {
        const stream = streamPost('/api/cv/optimize', {
          mode: job.url ? 'url' : 'text',
          job_url: job.url || '',
          job_desc: job.description || '',
        })
        let text = ''
        for await (const event of stream) {
          if (event.type === 'delta') {
            const data = event.data as { text?: string }
            text += data.text ?? String(event.data)
            const idx = i
            setBatchOutputs((prev) => new Map(prev).set(idx, text))
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed'
        const idx = i
        setBatchOutputs((prev) => new Map(prev).set(idx, `Error: ${msg}`))
      }
    }

    setIsBatching(false)
    setBatchCurrentIdx(null)
  }

  const topJobsForBatch = jobs.slice(0, parseInt(batchN))

  return (
    <div>
      <header className="mb-6 sm:mb-8 lg:mb-10">
        <div className="min-w-0 max-w-2xl">
          <h1 className="page-title">Find Jobs</h1>
          <p className="page-subtitle mt-1 max-w-2xl">
            AI-powered matching from your LinkedIn-based profile summary. Results may come from listings plus Claude
            analysis (source shown on each run).
          </p>
          <p className="mt-3 max-w-2xl text-[12px] leading-relaxed text-neutral-500">
            <span className="font-medium text-neutral-600">Save</span> adds a role to Applications.
            <span className="mx-1.5 text-neutral-300">·</span>
            <span className="font-medium text-neutral-600">Star</span> highlights it in Applications → Starred.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_280px] xl:gap-8">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="card">
            <div className="section-label mb-4">Search criteria</div>
            <form onSubmit={handleSearch} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="job-title" className="text-[12px] font-medium text-neutral-600">
                    Job title
                  </label>
                  <input
                    id="job-title"
                    type="text"
                    className="input-base min-h-[44px] sm:min-h-0"
                    placeholder="Type a role — suggestions from profile, past searches, and common roles"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    autoComplete="on"
                    list="jobs-suggest-titles"
                    name="job_title_search"
                  />
                  <datalist id="jobs-suggest-titles">
                    {titleSuggestions.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                  {!titleSuggestLoaded ? (
                    <p className="text-[11px] text-neutral-400">Loading suggestions…</p>
                  ) : titleSuggestError ? (
                    <p className="text-[11px] text-amber-800">
                      Start the API (e.g. backend on port 8000) to load title suggestions from your profile and history.
                    </p>
                  ) : titleSuggestions.length > 0 ? (
                    <>
                      <p className="text-[11px] text-neutral-500">Universal roles, your profile, past searches</p>
                      <div
                        className="flex flex-nowrap gap-1 overflow-hidden"
                        role="list"
                        aria-label="Suggested job titles"
                      >
                        {titleSuggestions.slice(0, 3).map((s) => (
                          <button
                            key={s}
                            type="button"
                            role="listitem"
                            className="shrink-0 rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-[10px] leading-[1.2] text-neutral-700 transition hover:border-neutral-300 hover:bg-neutral-100"
                            onClick={() => setJobTitle(s)}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : null}
                  <p className="text-[11px] leading-snug text-neutral-500 md:hidden">
                    Role, company, or LinkedIn URL (see Apify section below).
                  </p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="company-name" className="text-[12px] font-medium text-neutral-600">
                    Company name
                  </label>
                  <input
                    id="company-name"
                    type="text"
                    className="input-base min-h-[44px] sm:min-h-0"
                    placeholder="Type to search — global employers, sponsors, your apps"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    autoComplete="organization"
                    list="jobs-suggest-companies"
                  />
                  <datalist id="jobs-suggest-companies">
                    {companySuggestions.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                  {companySuggestions.length > 0 ? (
                    <>
                      <p className="text-[11px] text-neutral-500">Universal employers, visa sponsors, your history</p>
                      <div className="flex flex-nowrap gap-1 overflow-hidden" aria-label="Suggested companies">
                        {companySuggestions.slice(0, 3).map((s) => (
                          <button
                            key={s}
                            type="button"
                            className="shrink-0 rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-[10px] leading-[1.2] text-neutral-700 transition hover:border-neutral-300 hover:bg-neutral-100"
                            onClick={() => setCompany(s)}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="job-location" className="text-[12px] font-medium text-neutral-600">
                    Location
                  </label>
                  <input
                    id="job-location"
                    type="text"
                    className="input-base min-h-[44px] sm:min-h-0"
                    placeholder="Cities and regions worldwide — type to filter"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    autoComplete="address-level2"
                    list="jobs-suggest-locations"
                  />
                  <datalist id="jobs-suggest-locations">
                    {locationSuggestions.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                  {locationSuggestions.length > 0 ? (
                    <>
                      <p className="text-[11px] text-neutral-500">Global hubs, regions, your past searches</p>
                      <div className="flex gap-1 overflow-x-auto whitespace-nowrap" aria-label="Suggested locations">
                        {locationSuggestions.slice(0, 3).map((s) => (
                          <button
                            key={s}
                            type="button"
                            className="shrink-0 rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] text-neutral-700 transition hover:border-neutral-300 hover:bg-neutral-100"
                            onClick={() => setLocation(s)}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
              <p className="hidden text-[11px] leading-snug text-neutral-500 md:block">
                Enter a job title, a company name, a LinkedIn jobs search URL (Apify), or combine—at least one is required.
              </p>

              <details className="rounded-lg border border-neutral-200 bg-neutral-50/80">
                <summary className="cursor-pointer list-none px-3 py-3 text-[13px] font-medium text-neutral-800 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-2">
                    <span>LinkedIn URL &amp; keyword options (Apify)</span>
                    <span className="text-[11px] font-normal text-neutral-500">Optional — paste URL from LinkedIn</span>
                  </span>
                </summary>
                <div className="space-y-3 border-t border-neutral-200 p-3 pt-3">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="linkedin-url" className="text-[12px] font-medium text-neutral-600">
                      Full LinkedIn jobs search URL
                    </label>
                    <textarea
                      id="linkedin-url"
                      rows={2}
                      className="input-base min-h-[44px] resize-y font-mono text-[12px] sm:min-h-0"
                      placeholder={
                        'https://www.linkedin.com/jobs/search/?f_TPR=r604800&geoId=100025096&keywords=data+scientist'
                      }
                      value={linkedinSearchUrl}
                      onChange={(e) => setLinkedinSearchUrl(e.target.value)}
                    />
                    <p className="text-[11px] text-neutral-500">
                      If set, this URL is sent to Apify as-is (filters like geoId, past week, keywords). Leave empty to build
                      the URL from the fields above.
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="linkedin-geo" className="text-[12px] font-medium text-neutral-600">
                      LinkedIn geo ID (optional)
                    </label>
                    <input
                      id="linkedin-geo"
                      type="text"
                      inputMode="numeric"
                      className="input-base min-h-[44px] sm:min-h-0"
                      placeholder="e.g. 100025096 (Toronto)"
                      value={linkedinGeoId}
                      onChange={(e) => setLinkedinGeoId(e.target.value)}
                    />
                    <p className="text-[11px] text-neutral-500">Narrows results to a specific LinkedIn region. Leave empty to use the Location field above.</p>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="keyword-tags" className="text-[12px] font-medium text-neutral-600">
                      Extra keywords (merged into LinkedIn search when not using a full URL)
                    </label>
                    <input
                      id="keyword-tags"
                      type="text"
                      className="input-base min-h-[44px] sm:min-h-0"
                      placeholder="e.g. python, pytorch, NLP"
                      value={keywordTagsInput}
                      onChange={(e) => setKeywordTagsInput(e.target.value)}
                    />
                    <p className="text-[11px] text-neutral-500">Comma or semicolon separated. Combined with job title and company for the keywords= parameter.</p>
                  </div>
                </div>
              </details>

              <div className="hidden grid-cols-4 gap-3 md:grid">
                <SearchFilterFields
                  salary={salary}
                  setSalary={setSalary}
                  experience={experience}
                  setExperience={setExperience}
                  limit={limit}
                  setLimit={setLimit}
                  datePosted={linkedinTimeFilter}
                  setDatePosted={setLinkedinTimeFilter}
                />
              </div>

              <details className="rounded-lg border border-neutral-200 bg-neutral-50/80 md:hidden">
                <summary className="cursor-pointer list-none px-3 py-3 text-[13px] font-medium text-neutral-800 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-2">
                    <span>Date, salary, experience &amp; result limit</span>
                    <span className="text-[11px] font-normal text-neutral-500">Tap to expand</span>
                  </span>
                </summary>
                <div className="grid grid-cols-1 gap-3 border-t border-neutral-200 p-3 pt-3">
                  <SearchFilterFields
                    salary={salary}
                    setSalary={setSalary}
                    experience={experience}
                    setExperience={setExperience}
                    limit={limit}
                    setLimit={setLimit}
                    datePosted={linkedinTimeFilter}
                    setDatePosted={setLinkedinTimeFilter}
                  />
                </div>
              </details>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-h-[24px] flex-wrap items-center gap-2">
                  {searchSource ? (
                    <span className="rounded border border-neutral-200 bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-600">
                      Last source: {searchSource === 'apify' ? 'Apify + Claude' : 'Claude web search'}
                    </span>
                  ) : (
                    <span className="text-[12px] text-neutral-400">Run a search to see the data source.</span>
                  )}
                </div>
                <button
                  type="submit"
                  className="btn-primary min-h-[44px] w-full px-5 sm:w-auto sm:min-w-[120px]"
                  disabled={
                    isSearching ||
                    (!jobTitle.trim() && !company.trim() && !linkedinSearchUrl.trim())
                  }
                >
                  {isSearching ? (
                    <span className="flex items-center justify-center gap-2">
                      <span
                        className="spinner"
                        style={{
                          width: '14px',
                          height: '14px',
                          borderTopColor: '#fff',
                          borderColor: 'rgba(255,255,255,0.3)',
                        }}
                      />
                      Searching…
                    </span>
                  ) : (
                    'Search'
                  )}
                </button>
              </div>
            </form>
          </div>

          {searchError ? (
            <div
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-900"
              role="alert"
            >
              {searchError}
            </div>
          ) : null}

          {isSearching && !searchText && !searchError ? (
            <div className="card flex items-center justify-center gap-3 py-8">
              <span className="spinner" />
              <span className="text-[13px] text-neutral-600">
                {statusMsg || 'Starting search…'}
              </span>
            </div>
          ) : null}

          {isSearching && searchText ? (
            <div className="card">
              <div className="mb-3 flex items-center gap-2">
                <span className="pulse-dot" />
                <span className="text-[12px] text-neutral-500">Searching…</span>
              </div>
              <div
                className="stream-output max-h-[min(40vh,220px)] overflow-y-auto sm:max-h-[200px]"
              >
                {searchText}
              </div>
            </div>
          ) : null}

          {jobs.length > 0 ? (
            <div>
              {isAnalysing ? (
                <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-[12px] text-blue-700">
                  <span className="spinner" style={{ width: '12px', height: '12px', borderTopColor: '#1d4ed8', borderColor: 'rgba(29,78,216,0.2)' }} />
                  Scoring matches with AI — scores will update shortly…
                </div>
              ) : null}
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-[13px] font-medium text-neutral-700">
                  {jobs.length} job{jobs.length !== 1 ? 's' : ''} found
                </span>
                {searchSource ? (
                  <span className="w-fit rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] text-neutral-600">
                    via {searchSource === 'apify' ? 'Apify + Claude' : 'Claude web search'}
                  </span>
                ) : null}
              </div>

              <div className="flex flex-col gap-3">
                {jobs.map((job, idx) => (
                  <div key={`${job.company}-${job.title}-${idx}`}>
                    <JobCard
                      job={job}
                      onSave={handleSave}
                      onCVPackage={handleCVPackage}
                      onStar={handleStar}
                    />
                    {/* Individual CV output */}
                    {batchOutputs.has(idx) ? (
                      <div className="mt-2 rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                        <div className="mb-2.5 flex items-start justify-between gap-2">
                          <span className="text-[12px] font-semibold leading-snug text-neutral-950">
                            CV package — {job.title} at {job.company}
                          </span>
                          {batchCurrentIdx === idx && isBatching ? <span className="pulse-dot shrink-0" /> : null}
                        </div>
                        <div className="stream-output max-h-[min(50vh,400px)] overflow-y-auto">
                          {batchOutputs.get(idx)}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="card mt-6">
                <div className="mb-3">
                  <div className="text-sm font-semibold text-neutral-950">Batch CV packages</div>
                  <p className="mt-0.5 text-[13px] text-neutral-500">
                    Generate tailored CVs for your top matches at once.
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                  <select
                    className="input-base min-h-[44px] w-full sm:w-auto sm:min-w-[100px]"
                    value={batchN}
                    onChange={(e) => setBatchN(e.target.value)}
                  >
                    {BATCH_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className="btn-primary min-h-[44px] w-full sm:w-auto"
                    onClick={handleBatchGenerate}
                    disabled={isBatching || jobs.length === 0}
                  >
                    {isBatching ? (
                      <span className="flex items-center justify-center gap-2">
                        <span
                          className="spinner"
                          style={{
                            width: '14px',
                            height: '14px',
                            borderTopColor: '#fff',
                            borderColor: 'rgba(255,255,255,0.3)',
                          }}
                        />
                        Generating…
                      </span>
                    ) : (
                      'Generate'
                    )}
                  </button>

                  {topJobsForBatch.length > 0 && !isBatching ? (
                    <p className="text-[12px] leading-snug text-neutral-500 sm:max-w-md">
                      <span className="font-medium text-neutral-600">Targets: </span>
                      <span className="break-words">{topJobsForBatch.map((j) => j.company).join(', ')}</span>
                    </p>
                  ) : null}
                </div>

                {isBatching && batchCurrentIdx !== null ? (
                  <div className="mt-3 flex items-center gap-2 text-[12px] text-neutral-500">
                    <span className="pulse-dot" />
                    Processing {batchCurrentIdx + 1} of {parseInt(batchN, 10)} —{' '}
                    {topJobsForBatch[batchCurrentIdx]?.company}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {!isSearching && jobs.length === 0 && !searchError ? (
            <div className="rounded-lg border border-dashed border-neutral-300 bg-white px-6 py-14 text-center">
              <div className="mx-auto mb-3 h-12 w-12 rounded-full border-2 border-neutral-200 bg-neutral-50" aria-hidden />
              <p className="text-sm font-medium text-neutral-700">No jobs yet</p>
              <p className="mt-1 max-w-sm mx-auto text-[13px] text-neutral-500">
                Enter a job title (required), adjust filters if you like, then tap Search.
              </p>
            </div>
          ) : null}
        </div>

        <aside className="min-w-0 xl:sticky xl:top-[88px] xl:max-w-[280px] xl:self-start">
          <RightPanel stats={stats} suggestedSkills={SUGGESTED_SKILLS} />
        </aside>
      </div>
    </div>
  )
}
