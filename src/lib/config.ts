// Public, browser-safe configuration. Secrets never live here (see .env.example).
const env = import.meta.env

function flag(v: string | undefined) {
  return v === 'true' || v === '1'
}

export const config = {
  supabaseUrl: env.VITE_SUPABASE_URL as string | undefined,
  supabaseKey: (env.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_ANON_KEY) as string | undefined,
  /** Address encoded in QR labels. Set it to an address the scanning devices can open (e.g. your laptop's LAN IP). */
  trackingBaseUrl: ((env.VITE_TRACKING_BASE_URL as string | undefined) || `${window.location.origin}/track`).replace(/\/$/, ''),
  /** Optional sign-in methods stay hidden until they are configured in Supabase and switched on here. */
  googleEnabled: flag(env.VITE_ENABLE_GOOGLE_AUTH),
  emailOtpEnabled: flag(env.VITE_ENABLE_EMAIL_OTP),
  turnstileSiteKey: (env.VITE_TURNSTILE_SITE_KEY as string | undefined) || '',
}

export const configured = Boolean(config.supabaseUrl && config.supabaseKey)
