export type AppStatus = 'saved' | 'applied' | 'interviewing' | 'offer' | 'rejected'

export interface Application {
  id: string
  title: string
  company: string
  url: string
  status: AppStatus
  added: string
  notes: string
  /** Present when backend supports starred applications (Jobs / Applications). */
  starred?: boolean
}

export interface SearchHistoryEntry {
  id: string
  job_title: string
  company?: string
  location: string
  salary: string
  experience: string
  limit_n: number
  jobs_found: number
  created_at: string
}

export interface JobCard {
  title: string
  company: string
  location: string
  salary: string
  url: string
  description: string
  posted: string
  type: string
  level: string
  score: number
  fit: string
  gaps: string
  tip: string
  source?: 'apify' | 'web'
  visa_sponsored?: boolean
  is_uk_job?: boolean
}

export interface ActivityStats {
  searches: number
  cvs: number
  jobs_found: number
}
