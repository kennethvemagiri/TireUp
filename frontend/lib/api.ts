const BASE = (process.env.NEXT_PUBLIC_API_BASE || '').replace(/\/$/, '')

function extractErrorMessage(text: string, status: number): string {
  try {
    const j = JSON.parse(text) as { detail?: unknown }
    const d = j.detail
    if (typeof d === 'string') return d
    if (Array.isArray(d)) {
      return d.map((x: { msg?: string }) => x.msg).filter(Boolean).join(', ') || `Request failed (${status})`
    }
    if (d && typeof d === 'object') {
      if ('duplicate' in d && (d as { duplicate?: boolean }).duplicate) {
        return 'This role at this company is already in your list.'
      }
      return JSON.stringify(d)
    }
  } catch {
    if (text) return text.length > 280 ? `${text.slice(0, 280)}…` : text
  }
  return `Request failed (${status})`
}

async function parseJsonResponse<T>(r: Response): Promise<T> {
  const text = await r.text()
  if (!r.ok) {
    throw new Error(extractErrorMessage(text, r.status))
  }
  if (!text) return {} as T
  return JSON.parse(text) as T
}

export async function* streamPost(
  path: string,
  body: unknown
): AsyncGenerator<{ type: string; data: unknown }> {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok || !res.body) throw new Error(await res.text())
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const parts = buffer.split('\n\n')
    buffer = parts.pop() ?? ''
    for (const part of parts) {
      const lines = part.trim().split('\n')
      let etype = 'message'
      let edata = ''
      for (const line of lines) {
        if (line.startsWith('event: ')) etype = line.slice(7)
        if (line.startsWith('data: ')) edata = line.slice(6)
      }
      if (edata) {
        try {
          yield { type: etype, data: JSON.parse(edata) }
        } catch {
          yield { type: etype, data: { text: edata } }
        }
      }
    }
  }
}

export const api = {
  get: <T = unknown>(path: string) => fetch(BASE + path).then(parseJsonResponse<T>),
  post: <T = unknown>(path: string, body?: unknown) =>
    fetch(BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }).then(parseJsonResponse<T>),
  patch: <T = unknown>(path: string, body: unknown) =>
    fetch(BASE + path, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(parseJsonResponse<T>),
  delete: <T = unknown>(path: string) =>
    fetch(BASE + path, { method: 'DELETE' }).then(parseJsonResponse<T>),
}
