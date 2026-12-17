import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import { ViewIcon, ViewOffIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'
import { config } from '@/lib/config'
import { passwordStrength, STRENGTH_LABEL } from '@/lib/india'
import { cx, TextField, Wordmark } from '@/components/ui'

/** A field of route lines: the clear glass of the form bends real shapes, not a flat fill. */
function RouteField() {
  const lines = [
    { top: '14%', left: '-5%', width: '70%', rot: 0 },
    { top: '31%', left: '20%', width: '90%', rot: 0 },
    { top: '52%', left: '-10%', width: '60%', rot: 0 },
    { top: '68%', left: '35%', width: '80%', rot: 0 },
    { top: '84%', left: '5%', width: '75%', rot: 0 },
  ]
  const stops = [
    { top: '14%', left: '22%' }, { top: '14%', left: '48%' }, { top: '31%', left: '61%' }, { top: '31%', left: '83%' },
    { top: '52%', left: '12%' }, { top: '52%', left: '38%' }, { top: '68%', left: '57%' }, { top: '84%', left: '30%' }, { top: '84%', left: '66%' },
  ]
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-midnight">
      {/* verticals: hub connectors */}
      {[22, 48, 61, 83, 38].map((x, i) => (
        <div key={i} className="absolute w-[3px] bg-harbor" style={{ left: `${x}%`, top: `${10 + i * 6}%`, height: `${40 + (i % 3) * 12}%` }} />
      ))}
      {lines.map((l, i) => (
        <div key={i} className={cx('absolute h-[5px] rounded-full', i === 2 ? 'bg-cyan' : 'bg-harbor')} style={{ top: l.top, left: l.left, width: l.width }} />
      ))}
      {stops.map((s, i) => (
        <div key={i} className={cx('absolute size-4 -translate-x-1/2 -translate-y-[6px] rounded-full border-[3px]', i === 5 ? 'border-cyan bg-midnight' : 'border-glacier bg-midnight')} style={{ top: s.top, left: s.left }} />
      ))}
      <div className="wide absolute right-6 bottom-5 text-right text-[11px] text-glacier/70">Demonstration network · not a real route map</div>
    </div>
  )
}

export function AuthLayout({ title, sub, children, footer, wide = false }: { title: string; sub?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  return (
    <div className="relative isolate flex min-h-full items-center justify-center px-4 py-10">
      <RouteField />
      <div className={cx('relative w-full rounded-[28px] border border-white/40 bg-white/88 p-6 text-ink shadow-[0_30px_80px_-30px_rgb(0_0_0/0.6)] backdrop-blur-md sm:p-8 dark:border-white/10 dark:bg-[#0c1a36]/90', wide ? 'max-w-2xl' : 'max-w-md')}>
        <Link to="/" className="mb-6 inline-flex" aria-label="QUADTRACK home">
          <Wordmark />
        </Link>
        <h1 className="semi-wide text-[24px] leading-tight font-[700]">{title}</h1>
        {sub && <p className="mt-1.5 text-[14px] text-ink-3">{sub}</p>}
        <div className="mt-6">{children}</div>
        {footer && <div className="mt-6 border-t border-line pt-4 text-[13.5px] text-ink-2">{footer}</div>}
      </div>
    </div>
  )
}

export function PasswordField({ label = 'Password', name = 'password', value, onChange, showStrength, autoComplete = 'current-password' }: { label?: string; name?: string; value: string; onChange: (v: string) => void; showStrength?: boolean; autoComplete?: string }) {
  const [visible, setVisible] = useState(false)
  const score = passwordStrength(value)
  return (
    <div className="flex flex-col gap-1.5">
      <TextField
        label={label}
        name={name}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        required
        minLength={8}
        autoComplete={autoComplete}
        end={
          <button type="button" className="pointer-events-auto grid size-7 place-items-center rounded-full" aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} onClick={() => setVisible((v) => !v)}>
            <HugeiconsIcon icon={visible ? ViewOffIcon : ViewIcon} />
          </button>
        }
      />
      {showStrength && value && (
        <div className="flex items-center gap-2 px-1" aria-live="polite">
          <div className="flex flex-1 gap-1">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={cx('h-1 flex-1 rounded-full', i < score ? (score < 2 ? 'bg-signal' : score < 3 ? 'bg-amber' : 'bg-emerald') : 'bg-line')} />
            ))}
          </div>
          <span className="text-[12px] text-ink-3">{STRENGTH_LABEL[score]}</span>
        </div>
      )}
      {showStrength && <p className="px-1 text-[12px] text-ink-3">At least 8 characters, mixing upper and lower case, numbers or symbols.</p>}
    </div>
  )
}

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void; remove: (id: string) => void }
  }
}

/** Cloudflare Turnstile, only when a site key is configured (and the secret is set in Supabase Auth). */
export function Captcha({ onToken }: { onToken: (t: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!config.turnstileSiteKey || !box.current) return
    let id: string | undefined
    const mount = () => {
      if (!window.turnstile || !box.current) return
      id = window.turnstile.render(box.current, {
        sitekey: config.turnstileSiteKey,
        callback: (t: string) => onToken(t),
        'expired-callback': () => onToken(null),
      })
    }
    if (window.turnstile) mount()
    else {
      const s = document.createElement('script')
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.async = true
      s.onload = mount
      document.head.appendChild(s)
    }
    return () => {
      if (id) window.turnstile?.remove(id)
    }
  }, [onToken])
  if (!config.turnstileSiteKey) return null
  return <div ref={box} className="min-h-[65px]" />
}
