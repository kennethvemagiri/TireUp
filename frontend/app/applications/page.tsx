'use client'

import Link from 'next/link'
import { useState, useEffect, useCallback, useMemo } from 'react'
import { api } from '@/lib/api'
import { Application, AppStatus, SearchHistoryEntry } from '@/lib/types'
import { formatDate } from '@/lib/utils'

type TabValue = AppStatus | 'all' | 'starred' | 'history'

const TABS: { value: TabValue; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'interviewing', label: 'Interviewing' },
  { value: 'offer', label: 'Offer' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'starred', label: 'Starred' },
  { value: 'history', label: 'Search history' },
]

function statusLabel(status: AppStatus): string {
  return TABS.find((s) => s.value === status)?.label ?? status
}

function normalizeApp(raw: Application): Application {
  const r = raw as Application & { starred?: number | boolean }
  return { ...raw, starred: Boolean(r.starred) }
}

const STATUS_COLORS: Record<AppStatus, { bg: string; text: string }> = {
  saved: { bg: '#f5f5f5', text: '#525252' },
  applied: { bg: '#eff6ff', text: '#1d4ed8' },
  interviewing: { bg: '#fefce8', text: '#854d0e' },
  offer: { bg: '#f0fdf4', text: '#15803d' },
  rejected: { bg: '#fef2f2', text: '#b91c1c' },
}

interface AddModalProps {
  onClose: () => void
  onSaved: () => void
}

function AddModal({ onClose, onSaved }: AddModalProps) {
  const [title, setTitle] = useState('')
  const [company, setCompany] = useState('')
  const [url, setUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim() || !company.trim()) return
    setSaving(true)
    setError('')
    try {
      await api.post('/api/tracker', {
        title: title.trim(),
        company: company.trim(),
        url: url.trim() || undefined,
        status: 'saved',
        starred: false,
      })
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[420px] rounded-t-xl border border-neutral-200 bg-white p-5 shadow-xl sm:rounded-[10px]"
        role="dialog"
        aria-labelledby="add-app-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div id="add-app-title" className="mb-4 text-[15px] font-semibold text-neutral-900">
          Add application
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-neutral-600">
              Job title <span className="text-red-500">*</span>
            </label>
            <input
              className="input-base min-h-[44px] sm:min-h-0"
              placeholder="e.g. Software Engineer"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-neutral-600">
              Company <span className="text-red-500">*</span>
            </label>
            <input
              className="input-base min-h-[44px] sm:min-h-0"
              placeholder="e.g. Acme Corp"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-neutral-600">Job URL (optional)</label>
            <input
              type="url"
              className="input-base min-h-[44px] sm:min-h-0"
              placeholder="https://…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          {error && <p className="text-[12px] text-red-600">{error}</p>}
          <div className="mt-1 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary min-h-[44px] w-full sm:w-auto"
              disabled={saving || !title.trim() || !company.trim()}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

interface AppCardProps {
  app: Application
  onUpdate: (id: string, status: AppStatus, notes: string) => Promise<void>
  onToggleStar: (id: string, starred: boolean) => Promise<void>
  onDelete: (id: string) => void
}

function AppCard({ app, onUpdate, onToggleStar, onDelete }: AppCardProps) {
  const [status, setStatus] = useState<AppStatus>(app.status)
  const [notes, setNotes] = useState(app.notes ?? '')
  const [editingNotes, setEditingNotes] = useState(false)
  const [saving, setSaving] = useState(false)
  const starred = Boolean(app.starred)

  async function saveStatus(newStatus: AppStatus) {
    setStatus(newStatus)
    setSaving(true)
    try {
      await onUpdate(app.id, newStatus, notes)
    } finally {
      setSaving(false)
    }
  }

  async function saveNotes() {
    setSaving(true)
    try {
      await onUpdate(app.id, status, notes)
    } finally {
      setSaving(false)
      setEditingNotes(false)
    }
  }

  const colors = STATUS_COLORS[status]

  return (
    <div className="card flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-neutral-950">{app.title}</div>
          <div className="mt-0.5 text-[13px] text-neutral-600">{app.company}</div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleStar(app.id, !starred)}
            className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 hover:bg-neutral-50"
            aria-label={starred ? 'Remove star' : 'Star application'}
            title={starred ? 'Unstar' : 'Star'}
          >
            <span className={starred ? 'text-amber-500' : 'text-neutral-400'} aria-hidden>
              {starred ? '★' : '☆'}
            </span>
            {starred ? 'Starred' : 'Star'}
          </button>
          <span
            className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium capitalize"
            style={{ background: colors.bg, color: colors.text }}
          >
            {statusLabel(status)}
          </span>
          <span className="text-[11px] text-neutral-400">{formatDate(app.added)}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          className="input-base max-w-full py-1.5 text-[12px] sm:w-auto"
          value={status}
          onChange={(e) => saveStatus(e.target.value as AppStatus)}
          disabled={saving}
          aria-label="Application status"
        >
          {TABS.filter((s) => !['all', 'starred', 'history'].includes(s.value)).map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        {app.url ? (
          <a
            href={app.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-md border border-neutral-200 bg-neutral-50 px-2 py-1 text-[12px] text-neutral-700 no-underline hover:bg-neutral-100"
          >
            View posting ↗
          </a>
        ) : null}

        <button
          type="button"
          onClick={() => setEditingNotes(!editingNotes)}
          className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-[12px] text-neutral-700 hover:bg-neutral-50"
        >
          {editingNotes ? 'Cancel' : notes ? 'Edit notes' : 'Add notes'}
        </button>

        <button
          type="button"
          onClick={() => onDelete(app.id)}
          className="ml-auto text-[12px] text-neutral-400 hover:text-red-600"
        >
          Delete
        </button>
      </div>

      {!editingNotes && notes ? (
        <div className="rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-[12px] leading-relaxed text-neutral-700">
          {notes}
        </div>
      ) : null}

      {editingNotes ? (
        <div className="flex flex-col gap-2">
          <textarea
            className="input-base text-[12px]"
            rows={3}
            placeholder="Notes about this application…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            style={{ resize: 'vertical' }}
            autoFocus
          />
          <button
            type="button"
            className="btn-primary self-start px-3 py-1.5 text-[12px]"
            onClick={saveNotes}
            disabled={saving}
          >
            {saving ? 'Saving…' : 'Save notes'}
          </button>
        </div>
      ) : null}
    </div>
  )
}

function jobsHrefFromHistory(h: SearchHistoryEntry): string {
  const q = new URLSearchParams()
  if (h.job_title) q.set('job_title', h.job_title)
  if (h.company) q.set('company', h.company)
  q.set('location', h.location ?? '')
  if (h.salary) q.set('salary', h.salary)
  if (h.experience) q.set('experience', h.experience)
  q.set('limit', String(h.limit_n ?? 10))
  return `/jobs?${q.toString()}`
}

function SearchHistoryPanel({ entries }: { entries: SearchHistoryEntry[] }) {
  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-neutral-300 bg-white px-6 py-14 text-center">
        <p className="text-sm font-medium text-neutral-700">No search history yet</p>
        <p className="mt-1 text-[13px] text-neutral-500">
          Run a search on the Jobs page—each search is stored here so you can rerun it.
        </p>
        <Link href="/jobs" className="btn-primary mt-6 inline-block">
          Go to Jobs
        </Link>
      </div>
    )
  }

  return (
    <ul className="flex list-none flex-col gap-2 p-0">
      {entries.map((h) => (
        <li key={h.id}>
          <div className="card flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-neutral-950">{h.job_title || 'Search'}</div>
              {h.company ? (
                <div className="mt-0.5 text-[12px] text-neutral-700">Company: {h.company}</div>
              ) : null}
              <div className="mt-1 text-[12px] text-neutral-600">
                {[h.location, h.salary, h.experience].filter(Boolean).join(' · ') || '—'}
              </div>
              <div className="mt-1 text-[11px] text-neutral-400">
                {formatDate(h.created_at)} · {h.jobs_found} job{h.jobs_found === 1 ? '' : 's'} found
              </div>
            </div>
            <Link
              href={jobsHrefFromHistory(h)}
              className="btn-secondary shrink-0 self-start text-center text-[12px] sm:self-center"
            >
              Run again on Jobs
            </Link>
          </div>
        </li>
      ))}
    </ul>
  )
}

export default function ApplicationsPage() {
  const [activeTab, setActiveTab] = useState<TabValue>('all')
  const [apps, setApps] = useState<Application[]>([])
  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [showAdd, setShowAdd] = useState(false)

  const loadApps = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const data = await api.get<Application[] | { applications?: Application[] }>('/api/tracker')
      const list = Array.isArray(data) ? data : data.applications ?? []
      setApps(list.map(normalizeApp))
    } catch (err) {
      setApps([])
      setLoadError(err instanceof Error ? err.message : 'Could not load applications')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadHistory = useCallback(async () => {
    try {
      const data = await api.get<SearchHistoryEntry[]>('/api/search-history')
      setSearchHistory(Array.isArray(data) ? data : [])
    } catch {
      setSearchHistory([])
    }
  }, [])

  useEffect(() => {
    loadApps()
  }, [loadApps])

  useEffect(() => {
    loadHistory()
  }, [loadHistory])

  const filteredApps = useMemo(() => {
    if (activeTab === 'all') return apps
    if (activeTab === 'starred') return apps.filter((a) => a.starred)
    if (activeTab === 'history') return []
    return apps.filter((a) => a.status === activeTab)
  }, [apps, activeTab])

  const tabCounts = useMemo(() => {
    const c: Partial<Record<TabValue, number>> = {
      all: apps.length,
      starred: apps.filter((a) => a.starred).length,
      history: searchHistory.length,
    }
    for (const a of apps) {
      const k = a.status as TabValue
      c[k] = (c[k] ?? 0) + 1
    }
    return c
  }, [apps, searchHistory.length])

  async function handleUpdate(id: string, status: AppStatus, notes: string) {
    setActionError('')
    try {
      await api.patch(`/api/tracker/${id}`, { status, notes })
      setApps((prev) => prev.map((a) => (a.id === id ? { ...a, status, notes } : a)))
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Update failed')
    }
  }

  async function handleToggleStar(id: string, starred: boolean) {
    setActionError('')
    try {
      await api.patch(`/api/tracker/${id}`, { starred })
      setApps((prev) => prev.map((a) => (a.id === id ? { ...a, starred } : a)))
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update star')
    }
  }

  async function handleDelete(id: string) {
    setActionError('')
    try {
      await api.delete(`/api/tracker/${id}`)
      setApps((prev) => prev.filter((a) => a.id !== id))
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const showHistory = activeTab === 'history'
  const listEmpty = filteredApps.length === 0

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">Applications</h1>
          <p className="page-subtitle max-w-2xl">
            Track roles you have saved or applied for. Star items from Jobs or here, and reopen past searches from
            Search history.
          </p>
        </div>
        <button
          type="button"
          className="btn-primary w-full shrink-0 sm:w-auto"
          onClick={() => setShowAdd(true)}
        >
          + Add application
        </button>
      </div>

      {loadError ? (
        <div
          className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900"
          role="alert"
        >
          <p className="font-medium">Can’t reach the server</p>
          <p className="mt-1 text-amber-800/90">{loadError}</p>
          <p className="mt-2 text-[12px] text-amber-800/80">
            Start the API (e.g. backend on port 8000) and refresh. The list will load automatically once it’s
            available.
          </p>
        </div>
      ) : null}

      {actionError ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-[13px] text-red-800" role="status">
          {actionError}
        </div>
      ) : null}

      <div className="-mx-1 mb-5 overflow-x-auto border-b border-neutral-200 px-1" style={{ WebkitOverflowScrolling: 'touch' }}>
        <div className="flex min-w-0 gap-0.5 pb-px">
          {TABS.map((s) => {
            const count = tabCounts[s.value] ?? 0
            const isActive = activeTab === s.value
            return (
              <button
                key={s.value}
                type="button"
                onClick={() => setActiveTab(s.value)}
                className="mb-[-1px] flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-0 bg-transparent px-3 py-2 text-[13px]"
                style={{
                  fontWeight: isActive ? 600 : 400,
                  color: isActive ? '#0a0a0a' : '#737373',
                  borderBottom: isActive ? '2px solid #0a0a0a' : '2px solid transparent',
                }}
              >
                {s.label}
                {count > 0 ? (
                  <span
                    className="rounded-full px-1.5 py-0 text-[10px] font-semibold"
                    style={{
                      background: isActive ? '#0a0a0a' : '#e5e5e5',
                      color: isActive ? '#fff' : '#525252',
                    }}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 py-16 text-neutral-400">
          <span className="spinner inline-block" />
          <div className="text-[13px]">Loading applications…</div>
        </div>
      ) : showHistory ? (
        <SearchHistoryPanel entries={searchHistory} />
      ) : loadError && apps.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-300 bg-white px-6 py-14 text-center">
          <p className="text-sm text-neutral-600">No data loaded yet.</p>
        </div>
      ) : listEmpty ? (
        <div className="rounded-lg border border-dashed border-neutral-300 bg-white px-6 py-14 text-center">
          <div className="mx-auto mb-3 h-10 w-10 rounded-full border-2 border-neutral-200" aria-hidden />
          <p className="text-sm font-medium text-neutral-700">
            {activeTab === 'all'
              ? 'No applications yet'
              : activeTab === 'starred'
                ? 'No starred applications'
                : `No “${statusLabel(activeTab as AppStatus)}” applications`}
          </p>
          <p className="mt-1 text-[13px] text-neutral-500">
            {activeTab === 'starred'
              ? 'Star jobs from the Jobs page or use the star on a card below.'
              : 'Add one manually or save jobs from the Jobs page.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button type="button" className="btn-primary" onClick={() => setShowAdd(true)}>
              + Add application
            </button>
            <Link href="/jobs" className="btn-secondary inline-block">
              Go to Jobs
            </Link>
          </div>
        </div>
      ) : (
        <ul className="flex list-none flex-col gap-3 p-0">
          {filteredApps.map((app) => (
            <li key={app.id}>
              <AppCard app={app} onUpdate={handleUpdate} onToggleStar={handleToggleStar} onDelete={handleDelete} />
            </li>
          ))}
        </ul>
      )}

      {showAdd ? <AddModal onClose={() => setShowAdd(false)} onSaved={loadApps} /> : null}
    </div>
  )
}
