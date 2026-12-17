import { useSyncExternalStore } from 'react'

type Theme = 'light' | 'dark'
const listeners = new Set<() => void>()

function initial(): Theme {
  try {
    const saved = localStorage.getItem('qt-theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* storage unavailable */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

let current: Theme = initial()
document.documentElement.classList.toggle('dark', current === 'dark')

function setTheme(t: Theme) {
  current = t
  document.documentElement.classList.toggle('dark', t === 'dark')
  try {
    localStorage.setItem('qt-theme', t)
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l())
}

/** One theme for the whole app; every component that reads it re-renders on a switch. */
export function useTheme() {
  const theme = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => current,
  )
  return { theme, toggle: () => setTheme(current === 'dark' ? 'light' : 'dark') }
}
