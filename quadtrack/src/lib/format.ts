const dt = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
const d = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
const t = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

export const fmtDateTime = (v?: string | null) => (v ? dt.format(new Date(v)) : '—')
export const fmtDate = (v?: string | null) => (v ? d.format(new Date(v.length === 10 ? v + 'T00:00:00' : v)) : '—')
export const fmtTime = (v?: Date | string | null) => (v ? t.format(typeof v === 'string' ? new Date(v) : v) : '—')

export function fmtAgo(v?: string | null) {
  if (!v) return '—'
  const s = Math.round((Date.now() - new Date(v).getTime()) / 1000)
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return fmtDateTime(v)
}

export const titleCase = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

/** Turn a Supabase / Postgres error into one plain sentence for the person. */
export function errorText(e: unknown): string {
  if (!e) return 'Something went wrong.'
  if (typeof e === 'string') return e
  const anyE = e as { message?: string; details?: string; hint?: string; code?: string }
  const msg = anyE.message ?? String(e)
  if (msg.includes('Failed to fetch')) return 'Cannot reach the server. Check your connection and try again.'
  if (anyE.code === '23505') return 'That record already exists.'
  if (anyE.code === '23514') return 'One of the values is not valid. Check the highlighted fields.'
  return msg
}

export function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return
  const cols = Object.keys(rows[0])
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  a.click()
  URL.revokeObjectURL(url)
}
