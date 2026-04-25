'use client'

import { useState, useEffect, useCallback } from 'react'
import { api } from '@/lib/api'

type Profile = {
  name: string
  email: string
  phone: string
  current_location: string
  linkedin: string
  github: string
  summary: string
  skills: {
    technical: string[]
    soft: string[]
    tools: string[]
  }
  experience: {
    title: string
    company: string
    location: string
    duration: string
    description: string
    achievements: string[]
    technologies: string[]
  }[]
  education: {
    degree: string
    institution: string
    location: string
    year: string
    gpa: string
    relevant_courses: string[]
  }[]
  certifications: string[]
  languages: string[]
  projects: {
    name: string
    description: string
    technologies: string[]
    link: string
  }[]
  preferences: {
    desired_roles: string[]
    preferred_industries: string[]
    work_type: string
    salary_range: string
    willing_to_relocate: boolean
    notice_period: string
  }
}

const EMPTY_PROFILE: Profile = {
  name: '', email: '', phone: '', current_location: '',
  linkedin: '', github: '', summary: '',
  skills: { technical: [], soft: [], tools: [] },
  experience: [], education: [], certifications: [],
  languages: [], projects: [],
  preferences: {
    desired_roles: [], preferred_industries: [],
    work_type: '', salary_range: '',
    willing_to_relocate: false, notice_period: '',
  },
}

type Tab = 'basic' | 'skills' | 'experience' | 'education' | 'projects' | 'preferences'

const TABS: { value: Tab; label: string }[] = [
  { value: 'basic', label: 'LinkedIn & summary' },
  { value: 'skills', label: 'Skills' },
  { value: 'experience', label: 'Experience' },
  { value: 'education', label: 'Education' },
  { value: 'projects', label: 'Projects' },
  { value: 'preferences', label: 'Preferences' },
]

function TagInput({
  label,
  values,
  onChange,
  placeholder,
}: {
  label: string
  values: string[]
  onChange: (v: string[]) => void
  placeholder?: string
}) {
  const [input, setInput] = useState('')

  function add() {
    const trimmed = input.trim()
    if (trimmed && !values.includes(trimmed)) {
      onChange([...values, trimmed])
    }
    setInput('')
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[12px] font-medium text-neutral-600">{label}</label>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px',
          padding: '8px',
          border: '1px solid #e5e5e5',
          borderRadius: '6px',
          background: '#fff',
          minHeight: '40px',
        }}
      >
        {values.map((v) => (
          <span
            key={v}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '12px',
              background: '#f5f5f5',
              border: '1px solid #e5e5e5',
              borderRadius: '4px',
              padding: '2px 8px',
            }}
          >
            {v}
            <button
              type="button"
              onClick={() => onChange(values.filter((x) => x !== v))}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#a3a3a3', padding: '0 2px', fontSize: '13px' }}
            >
              ×
            </button>
          </span>
        ))}
        <input
          style={{
            border: 'none',
            outline: 'none',
            fontSize: '12px',
            flex: 1,
            minWidth: '120px',
            color: '#0a0a0a',
          }}
          placeholder={placeholder ?? 'Type and press Enter…'}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); add() }
          }}
          onBlur={add}
        />
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  rows,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
  rows?: number
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[12px] font-medium text-neutral-600">{label}</label>
      {rows ? (
        <textarea
          className="input-base min-h-[100px] resize-y sm:min-h-0"
          rows={rows}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{ resize: 'vertical' }}
        />
      ) : (
        <input
          type={type}
          className="input-base min-h-[44px] sm:min-h-0"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  )
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE)
  const [tab, setTab] = useState<Tab>('basic')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const [versions, setVersions] = useState<{ name: string; created_at: string }[]>([])
  const [versionName, setVersionName] = useState('')
  const [savingVersion, setSavingVersion] = useState(false)

  const [cvUploading, setCvUploading] = useState(false)
  const [cvDragOver, setCvDragOver] = useState(false)
  const [cvMessage, setCvMessage] = useState('')

  const loadProfile = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api.get<Partial<Profile>>('/api/profile')
      setProfile({ ...EMPTY_PROFILE, ...(data && typeof data === 'object' ? data : {}) })
    } catch {
      // use empty profile
    } finally {
      setLoading(false)
    }
  }, [])

  const loadVersions = useCallback(async () => {
    try {
      const data = await api.get<{ name: string; created_at: string }[] | { versions?: { name: string; created_at: string }[] }>(
        '/api/profile/versions'
      )
      setVersions(Array.isArray(data) ? data : data.versions ?? [])
    } catch {
      setVersions([])
    }
  }, [])

  useEffect(() => {
    loadProfile()
    loadVersions()
  }, [loadProfile, loadVersions])

  function set<K extends keyof Profile>(key: K, value: Profile[K]) {
    setProfile((prev) => ({ ...prev, [key]: value }))
  }

  function setSkill(key: keyof Profile['skills'], values: string[]) {
    setProfile((prev) => ({ ...prev, skills: { ...prev.skills, [key]: values } }))
  }

  function setPref<K extends keyof Profile['preferences']>(key: K, value: Profile['preferences'][K]) {
    setProfile((prev) => ({ ...prev, preferences: { ...prev.preferences, [key]: value } }))
  }

  async function handleSave() {
    setSaving(true)
    setSaved(false)
    setError('')
    try {
      await api.post('/api/profile', profile)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveVersion() {
    if (!versionName.trim()) return
    setSavingVersion(true)
    try {
      await api.post('/api/profile/versions', { name: versionName.trim() })
      setVersionName('')
      loadVersions()
    } catch {
      // ignore
    } finally {
      setSavingVersion(false)
    }
  }

  async function handleLoadVersion(name: string) {
    try {
      await api.post(`/api/profile/versions/${encodeURIComponent(name)}/load`, {})
      loadProfile()
    } catch {
      // ignore
    }
  }

  async function handleDeleteVersion(name: string) {
    try {
      await api.delete(`/api/profile/versions/${encodeURIComponent(name)}`)
      loadVersions()
    } catch {
      // ignore
    }
  }

  async function handleCvFile(file: File) {
    const allowed = ['.pdf', '.docx', '.txt']
    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
    if (!allowed.includes(ext)) {
      setCvMessage('Only PDF, DOCX, or TXT files are supported.')
      return
    }
    setCvUploading(true)
    setCvMessage('Analysing your CV with GPT-4o…')
    try {
      const form = new FormData()
      form.append('file', file)
      const resp = await fetch('/api/profile/import-cv', { method: 'POST', body: form })
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ detail: 'Upload failed' }))
        throw new Error(err.detail || 'Upload failed')
      }
      const parsed = await resp.json()
      setProfile((prev) => ({ ...prev, ...parsed, skills: { ...prev.skills, ...(parsed.skills || {}) } }))
      setCvMessage('CV imported! Review the fields below then click Save profile.')
    } catch (err) {
      setCvMessage(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setCvUploading(false)
    }
  }

  function addExperience() {
    set('experience', [
      ...profile.experience,
      { title: '', company: '', location: '', duration: '', description: '', achievements: [], technologies: [] },
    ])
  }

  function updateExp(i: number, key: keyof Profile['experience'][0], value: unknown) {
    const updated = profile.experience.map((e, idx) => idx === i ? { ...e, [key]: value } : e)
    set('experience', updated)
  }

  function removeExp(i: number) {
    set('experience', profile.experience.filter((_, idx) => idx !== i))
  }

  function addEducation() {
    set('education', [
      ...profile.education,
      { degree: '', institution: '', location: '', year: '', gpa: '', relevant_courses: [] },
    ])
  }

  function updateEdu(i: number, key: keyof Profile['education'][0], value: unknown) {
    const updated = profile.education.map((e, idx) => idx === i ? { ...e, [key]: value } : e)
    set('education', updated)
  }

  function removeEdu(i: number) {
    set('education', profile.education.filter((_, idx) => idx !== i))
  }

  function addProject() {
    set('projects', [
      ...profile.projects,
      { name: '', description: '', technologies: [], link: '' },
    ])
  }

  function updateProj(i: number, key: keyof Profile['projects'][0], value: unknown) {
    const updated = profile.projects.map((p, idx) => idx === i ? { ...p, [key]: value } : p)
    set('projects', updated)
  }

  function removeProj(i: number) {
    set('projects', profile.projects.filter((_, idx) => idx !== i))
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-20 text-neutral-500">
        <span className="spinner inline-block" />
        <p className="text-[13px]">Loading profile…</p>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">Profile</h1>
          <p className="page-subtitle max-w-2xl">
            Your profile here mirrors your LinkedIn story: add your URL and a short summary we keep aligned for job
            matching and CVs. Use the other tabs when you need more structure.
          </p>
        </div>
        <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:items-end">
          {saved ? (
            <span className="text-center text-[12px] font-medium text-green-700 sm:text-right">Saved</span>
          ) : null}
          <button
            type="button"
            className="btn-primary min-h-[44px] w-full sm:w-auto sm:min-w-[140px]"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? 'Saving…' : 'Save profile'}
          </button>
        </div>
      </div>

      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-900" role="alert">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_240px] lg:gap-8">
        {/* Main editor */}
        <div className="min-w-0">
          {/* CV Upload */}
          <div
            onDragOver={(e) => { e.preventDefault(); setCvDragOver(true) }}
            onDragLeave={() => setCvDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setCvDragOver(false)
              const file = e.dataTransfer.files[0]
              if (file) handleCvFile(file)
            }}
            style={{
              marginBottom: '20px',
              border: `2px dashed ${cvDragOver ? '#0a0a0a' : '#d4d4d4'}`,
              borderRadius: '10px',
              padding: '20px 24px',
              background: cvDragOver ? '#fafafa' : '#fff',
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              transition: 'border-color 0.15s, background 0.15s',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: '13px', fontWeight: 600, color: '#0a0a0a' }}>
                Import CV
              </p>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#737373' }}>
                {cvMessage || 'Drop your CV here or click Upload — PDF, DOCX, or TXT. GPT-4o will auto-fill the form.'}
              </p>
            </div>
            <label style={{ cursor: cvUploading ? 'default' : 'pointer', flexShrink: 0 }}>
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                style={{ display: 'none' }}
                disabled={cvUploading}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleCvFile(file)
                  e.target.value = ''
                }}
              />
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 18px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  background: cvUploading ? '#f5f5f5' : '#0a0a0a',
                  color: cvUploading ? '#a3a3a3' : '#fff',
                  pointerEvents: cvUploading ? 'none' : 'auto',
                  whiteSpace: 'nowrap',
                }}
              >
                {cvUploading ? 'Analysing…' : 'Upload CV'}
              </span>
            </label>
          </div>

          {/* Tabs */}
          <div
            className="-mx-1 mb-5 overflow-x-auto border-b border-neutral-200 px-1"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            <div className="flex min-w-0 gap-0.5 pb-px">
              {TABS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setTab(t.value)}
                  className="shrink-0 whitespace-nowrap px-3 py-2 text-[13px] bg-transparent border-0 cursor-pointer mb-[-1px]"
                  style={{
                    fontWeight: tab === t.value ? 600 : 400,
                    color: tab === t.value ? '#0a0a0a' : '#737373',
                    borderBottom: tab === t.value ? '2px solid #0a0a0a' : '2px solid transparent',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Basic Info */}
          {tab === 'basic' && (
            <div className="card flex flex-col gap-4">
              <div className="section-label">LinkedIn & summary</div>
              <Field
                label="LinkedIn profile URL"
                value={profile.linkedin}
                onChange={(v) => set('linkedin', v)}
                placeholder="https://www.linkedin.com/in/your-profile"
              />
              <p className="text-[12px] leading-relaxed text-neutral-500 -mt-2">
                Paste your public LinkedIn URL. Your summary below is the distilled view we rely on—mirror your headline
                and About section, or write a tighter version yourself.
              </p>
              <Field
                label="Profile summary"
                value={profile.summary}
                onChange={(v) => set('summary', v)}
                rows={5}
                placeholder="Short summary of your LinkedIn profile: role, strengths, and what you’re looking for next."
              />
              <div className="border-t border-neutral-200 pt-4">
                <p className="text-[12px] font-semibold text-neutral-800 mb-3">Contact & other links</p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-4">
                  <Field label="Full name" value={profile.name} onChange={(v) => set('name', v)} placeholder="Jane Smith" />
                  <Field label="Email" type="email" value={profile.email} onChange={(v) => set('email', v)} placeholder="jane@example.com" />
                  <Field label="Phone" value={profile.phone} onChange={(v) => set('phone', v)} placeholder="+44 7700 000000" />
                  <Field label="Location" value={profile.current_location} onChange={(v) => set('current_location', v)} placeholder="London, UK" />
                  <Field label="GitHub URL (optional)" value={profile.github} onChange={(v) => set('github', v)} placeholder="https://github.com/..." />
                </div>
              </div>
              <TagInput label="Certifications" values={profile.certifications} onChange={(v) => set('certifications', v)} placeholder="e.g. AWS Solutions Architect" />
              <TagInput label="Languages" values={profile.languages} onChange={(v) => set('languages', v)} placeholder="e.g. English, Spanish" />
            </div>
          )}

          {/* Skills */}
          {tab === 'skills' && (
            <div className="card flex flex-col gap-4">
              <div className="section-label">Skills</div>
              <TagInput label="Technical skills" values={profile.skills.technical} onChange={(v) => setSkill('technical', v)} placeholder="e.g. Python, React, SQL" />
              <TagInput label="Tools & platforms" values={profile.skills.tools} onChange={(v) => setSkill('tools', v)} placeholder="e.g. Docker, AWS, Figma" />
              <TagInput label="Soft skills" values={profile.skills.soft} onChange={(v) => setSkill('soft', v)} placeholder="e.g. Leadership, Communication" />
            </div>
          )}

          {/* Experience */}
          {tab === 'experience' && (
            <div className="flex flex-col gap-4">
              {profile.experience.map((exp, i) => (
                <div key={i} className="card flex flex-col gap-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <span className="text-[13px] font-semibold text-neutral-950">
                      {exp.title || exp.company ? `${exp.title} @ ${exp.company}` : `Role ${i + 1}`}
                    </span>
                    <button
                      type="button"
                      className="shrink-0 self-start text-[12px] text-neutral-400 hover:text-red-600"
                      onClick={() => removeExp(i)}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Job title" value={exp.title} onChange={(v) => updateExp(i, 'title', v)} placeholder="Software Engineer" />
                    <Field label="Company" value={exp.company} onChange={(v) => updateExp(i, 'company', v)} placeholder="Acme Corp" />
                    <Field label="Location" value={exp.location} onChange={(v) => updateExp(i, 'location', v)} placeholder="London, UK" />
                    <Field label="Duration" value={exp.duration} onChange={(v) => updateExp(i, 'duration', v)} placeholder="Jan 2022 – Present" />
                  </div>
                  <Field label="Description" value={exp.description} onChange={(v) => updateExp(i, 'description', v)} rows={3} placeholder="Brief role description…" />
                  <TagInput label="Key achievements" values={exp.achievements} onChange={(v) => updateExp(i, 'achievements', v)} placeholder="e.g. Led migration saving £50k/yr" />
                  <TagInput label="Technologies used" values={exp.technologies} onChange={(v) => updateExp(i, 'technologies', v)} placeholder="e.g. Python, AWS" />
                </div>
              ))}
              <button type="button" className="btn-secondary" onClick={addExperience}>
                + Add Experience
              </button>
            </div>
          )}

          {/* Education */}
          {tab === 'education' && (
            <div className="flex flex-col gap-4">
              {profile.education.map((edu, i) => (
                <div key={i} className="card flex flex-col gap-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <span className="text-[13px] font-semibold text-neutral-950">
                      {edu.degree || edu.institution || `Education ${i + 1}`}
                    </span>
                    <button
                      type="button"
                      className="shrink-0 self-start text-[12px] text-neutral-400 hover:text-red-600"
                      onClick={() => removeEdu(i)}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Degree" value={edu.degree} onChange={(v) => updateEdu(i, 'degree', v)} placeholder="BSc Computer Science" />
                    <Field label="Institution" value={edu.institution} onChange={(v) => updateEdu(i, 'institution', v)} placeholder="University of London" />
                    <Field label="Location" value={edu.location} onChange={(v) => updateEdu(i, 'location', v)} placeholder="London, UK" />
                    <Field label="Year" value={edu.year} onChange={(v) => updateEdu(i, 'year', v)} placeholder="2019" />
                    <Field label="GPA / Grade" value={edu.gpa} onChange={(v) => updateEdu(i, 'gpa', v)} placeholder="First Class" />
                  </div>
                  <TagInput label="Relevant courses" values={edu.relevant_courses} onChange={(v) => updateEdu(i, 'relevant_courses', v)} placeholder="e.g. Machine Learning" />
                </div>
              ))}
              <button type="button" className="btn-secondary" onClick={addEducation}>
                + Add Education
              </button>
            </div>
          )}

          {/* Projects */}
          {tab === 'projects' && (
            <div className="flex flex-col gap-4">
              {profile.projects.map((proj, i) => (
                <div key={i} className="card flex flex-col gap-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <span className="text-[13px] font-semibold text-neutral-950">{proj.name || `Project ${i + 1}`}</span>
                    <button
                      type="button"
                      className="shrink-0 self-start text-[12px] text-neutral-400 hover:text-red-600"
                      onClick={() => removeProj(i)}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Project name" value={proj.name} onChange={(v) => updateProj(i, 'name', v)} placeholder="My Project" />
                    <Field label="Link" value={proj.link} onChange={(v) => updateProj(i, 'link', v)} placeholder="https://github.com/..." />
                  </div>
                  <Field label="Description" value={proj.description} onChange={(v) => updateProj(i, 'description', v)} rows={3} placeholder="What does this project do?" />
                  <TagInput label="Technologies" values={proj.technologies} onChange={(v) => updateProj(i, 'technologies', v)} placeholder="e.g. React, FastAPI" />
                </div>
              ))}
              <button type="button" className="btn-secondary" onClick={addProject}>
                + Add Project
              </button>
            </div>
          )}

          {/* Preferences */}
          {tab === 'preferences' && (
            <div className="card flex flex-col gap-4">
              <TagInput
                label="Desired roles"
                values={profile.preferences.desired_roles}
                onChange={(v) => setPref('desired_roles', v)}
                placeholder="e.g. Software Engineer, Data Engineer"
              />
              <TagInput
                label="Preferred industries"
                values={profile.preferences.preferred_industries}
                onChange={(v) => setPref('preferred_industries', v)}
                placeholder="e.g. Fintech, SaaS"
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  label="Work type"
                  value={profile.preferences.work_type}
                  onChange={(v) => setPref('work_type', v)}
                  placeholder="Remote / Hybrid / On-site"
                />
                <Field
                  label="Salary range"
                  value={profile.preferences.salary_range}
                  onChange={(v) => setPref('salary_range', v)}
                  placeholder="£60k – £80k"
                />
                <Field
                  label="Notice period"
                  value={profile.preferences.notice_period}
                  onChange={(v) => setPref('notice_period', v)}
                  placeholder="1 month"
                />
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <span className="text-[12px] font-medium text-neutral-600">Willing to relocate</span>
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-[13px] sm:min-h-0">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-neutral-300"
                      checked={profile.preferences.willing_to_relocate}
                      onChange={(e) => setPref('willing_to_relocate', e.target.checked)}
                    />
                    Yes, open to relocation
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[88px] lg:self-start">
          <div className="card">
            <div className="text-[12px] font-semibold text-neutral-950">Profile versions</div>
            <p className="mt-1 text-[11px] text-neutral-500">Named snapshots of your full profile JSON.</p>
            <div className="mt-4 flex flex-col gap-2">
              <input
                className="input-base min-h-[44px] text-[12px] sm:min-h-0"
                placeholder="Version name…"
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveVersion()
                }}
              />
              <button
                type="button"
                className="btn-secondary min-h-[44px] text-[12px] sm:min-h-0"
                onClick={handleSaveVersion}
                disabled={savingVersion || !versionName.trim()}
              >
                {savingVersion ? 'Saving…' : 'Save as version'}
              </button>
            </div>

            {versions.length > 0 ? (
              <div className="mt-4 flex flex-col gap-2 border-t border-neutral-100 pt-4">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">Saved</div>
                {versions.map((v) => (
                  <div
                    key={v.name}
                    className="flex items-center justify-between gap-2 border-b border-neutral-100 py-2 last:border-0"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-medium text-neutral-950">{v.name}</div>
                      <div className="text-[11px] text-neutral-400">{new Date(v.created_at).toLocaleDateString()}</div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        className="text-[11px] font-medium text-neutral-600 hover:text-neutral-950"
                        onClick={() => handleLoadVersion(v.name)}
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        className="text-[11px] text-neutral-400 hover:text-red-600"
                        onClick={() => handleDeleteVersion(v.name)}
                        aria-label={`Delete ${v.name}`}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 text-[12px] leading-relaxed text-neutral-600">
            We prioritise your LinkedIn story: the URL plus summary drive matching and CVs. Other tabs add structure
            when you need it.
          </div>
        </aside>
      </div>
    </div>
  )
}
