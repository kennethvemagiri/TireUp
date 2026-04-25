export function initials(name: string, n = 2): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, n)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}

export function scorePillClass(score: number | string): string {
  const s = typeof score === 'string' ? parseFloat(score) : score
  if (s >= 8) return 'bg-neutral-100 border-neutral-300 text-neutral-900'
  if (s >= 6) return 'bg-neutral-50 border-neutral-200 text-neutral-600'
  return 'bg-neutral-50 border-neutral-200 text-neutral-400'
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
