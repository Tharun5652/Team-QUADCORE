import type { ReactNode } from 'react'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { GlassInput, GlassInputError } from '@/components/liquid-glass/glass-input'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { STATUS_LABEL, STATUS_TONE, type Tone } from '@/lib/status'
import type { ShipmentStatus } from '@/types/app'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

/* ------------------------------------------------------------------ brand */

/** The QUADTRACK mark: four route segments closing into a square, one of them live. */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#0A1630" />
      <path d="M9 9h6M17 9h6v6M23 17v6h-6M15 23H9v-6" stroke="#CFE3F5" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <path d="M9 15V9" stroke="#18C8F0" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="9" cy="9" r="2.3" fill="#18C8F0" />
    </svg>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={cx('flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="wide text-[15px] font-[750] tracking-tight">QUADTRACK</span>
    </span>
  )
}

/* ------------------------------------------------------------------ status */

const toneClass: Record<Tone, string> = {
  neutral: 'bg-ink/[0.06] text-ink-2',
  info: 'bg-sky-500/10 text-sky-800 dark:text-sky-200',
  live: 'bg-cyan/12 text-cyan-ink dark:text-cyan',
  good: 'bg-emerald/12 text-emerald dark:text-emerald-300',
  warn: 'bg-amber/15 text-amber-800 dark:text-amber-200',
  bad: 'bg-signal/12 text-signal dark:text-red-300',
}

export function Pill({ tone = 'neutral', children, dot }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cx('inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-[550] whitespace-nowrap', toneClass[tone])}>
      {dot && <span className={cx('size-1.5 rounded-full bg-current', tone === 'live' && 'qt-live')} />}
      {children}
    </span>
  )
}

export function StatusPill({ status, delayed }: { status: ShipmentStatus; delayed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Pill tone={STATUS_TONE[status]} dot={STATUS_TONE[status] === 'live'}>
        {STATUS_LABEL[status]}
      </Pill>
      {delayed && <Pill tone="warn">Delayed</Pill>}
    </span>
  )
}

/* ------------------------------------------------------------------ layout */

export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="semi-wide text-[26px] leading-tight font-[700] tracking-tight">{title}</h1>
        {sub && <p className="mt-1 max-w-[70ch] text-[14px] text-ink-3">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({ title, actions, children, className = '', pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx('rounded-2xl border border-line bg-panel', className)}>
      {(title || actions) && (
        <header className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 className="text-[14px] font-[650]">{title}</h2>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={pad ? 'p-4' : ''}>{children}</div>
    </section>
  )
}

/** A ruled strip of key figures (one surface, not a wall of cards). */
export function Figures({ items, loading }: { items: { label: string; value: ReactNode; tone?: Tone; hint?: string }[]; loading?: boolean }) {
  return (
    <div className="mb-6 grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-panel sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(124px,1fr))]">
      {items.map((it) => (
        <div key={it.label} className="-mb-px -ml-px border-b border-l border-line px-4 py-3.5" title={it.hint}>
          <div className="text-[12.5px] text-ink-3">{it.label}</div>
          {loading ? (
            <div className="qt-skeleton mt-2 h-7 w-12" />
          ) : (
            <div
              className={cx(
                'wide mt-1 text-[26px] leading-none font-[680] tabular-nums',
                it.tone === 'bad' && 'text-signal',
                it.tone === 'warn' && 'text-amber-700 dark:text-amber',
                it.tone === 'good' && 'text-emerald',
                it.tone === 'live' && 'text-cyan-ink dark:text-cyan',
              )}
            >
              {it.value}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="qt-skeleton h-10" style={{ opacity: 1 - i * 0.15 }} />
      ))}
    </div>
  )
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-line-strong px-5 py-8">
      <div className="text-[15px] font-[650]">{title}</div>
      {children && <p className="max-w-[60ch] text-[14px] text-ink-3">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Notice({ tone = 'info', title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  const bar: Record<Tone, string> = {
    neutral: 'bg-line-strong', info: 'bg-sky-500', live: 'bg-cyan', good: 'bg-emerald', warn: 'bg-amber', bad: 'bg-signal',
  }
  return (
    <div className="relative overflow-hidden rounded-xl border border-line bg-panel py-3 pr-4 pl-5 text-[14px]" role={tone === 'bad' ? 'alert' : undefined}>
      <span className={cx('absolute inset-y-0 left-0 w-1', bar[tone])} aria-hidden />
      {title && <div className="mb-0.5 font-[650]">{title}</div>}
      <div className="text-ink-2">{children}</div>
    </div>
  )
}

export function DL({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(110px,auto)_1fr] gap-x-4 gap-y-2 text-[14px]">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-ink-3">{k}</dt>
          <dd className="min-w-0 break-words">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

/* ------------------------------------------------------------------ forms */

type TextFieldProps = {
  label: string
  name: string
  value: string
  onChange: (v: string) => void
  type?: string
  required?: boolean
  placeholder?: string
  pattern?: string
  error?: string
  hint?: string
  autoComplete?: string
  inputMode?: 'text' | 'numeric' | 'decimal' | 'email' | 'tel'
  minLength?: number
  maxLength?: number
  min?: string
  max?: string
  start?: ReactNode
  end?: ReactNode
  disabled?: boolean
  className?: string
}

/** A labelled GlassInput. `error` shows our own message (server or cross-field checks). */
export function TextField({ label, name, value, onChange, error, hint, className = '', start, end, ...input }: TextFieldProps) {
  return (
    <Field name={name} invalid={error ? true : undefined} className={cx('relative flex min-w-0 flex-col gap-1.5', className)}>
      <FieldLabel className="px-1 text-[13px] font-[600] text-ink-2">
        {label}
        {input.required && <span className="text-signal" aria-hidden> *</span>}
      </FieldLabel>
      <GlassInput
        size="lg"
        material="tinted"
        className="w-full bg-panel-2 text-ink ring-1 ring-line-strong"
        clearable={false}
        value={value}
        onValueChange={(v: string) => onChange(v)}
        start={start}
        end={end}
        {...input}
      />
      {error ? (
        <GlassInputError match hideAfter={0}>
          {error}
        </GlassInputError>
      ) : (
        <GlassInputError hideAfter={2600}>{input.required ? `${label} is required or not valid` : `${label} is not valid`}</GlassInputError>
      )}
      {hint && <p className="px-1 text-[12px] text-ink-3">{hint}</p>}
    </Field>
  )
}

export function SelectField({
  label, value, onChange, options, placeholder, className = '', disabled,
}: { label: string; value: string | null; onChange: (v: string) => void; options: { value: string; label: string; disabled?: boolean }[]; placeholder?: string; className?: string; disabled?: boolean }) {
  return (
    <div className={cx('flex min-w-0 flex-col', className)}>
      <GlassSelect
        className="w-full"
        label={<span className="text-[13px] font-[600] text-ink-2">{label}</span>}
        options={options}
        value={value}
        placeholder={placeholder ?? 'Choose'}
        disabled={disabled}
        onValueChange={(v) => v != null && onChange(v)}
      />
    </div>
  )
}

export function TextArea({ label, value, onChange, rows = 3, placeholder, required, maxLength = 1000 }: { label: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; required?: boolean; maxLength?: number }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="px-1 text-[13px] font-[600] text-ink-2">
        {label}
        {required && <span className="text-signal" aria-hidden> *</span>}
      </span>
      <textarea className="qt-field resize-y" rows={rows} value={value} placeholder={placeholder} required={required} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

/** Plain, readable table shell. */
export function Table({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left text-[13.5px]">
        <thead>
          <tr className="border-b border-line text-[12.5px] text-ink-3">
            {head.map((h, i) => (
              <th key={i} className="px-4 py-2.5 font-[550] whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-line [&>tr:last-child]:border-0 [&_td]:px-4 [&_td]:py-3 [&_td]:align-middle">{children}</tbody>
      </table>
      {empty}
    </div>
  )
}
