import { useCallback, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import { GoogleIcon, Mail01Icon } from '@hugeicons/core-free-icons'
import { GlassActionButton, GlassButton } from '@/components/liquid-glass'
import { supabase } from '@/lib/supabase'
import { config } from '@/lib/config'
import { errorText } from '@/lib/format'
import { ROLE_HOME } from '@/lib/status'
import { useAuth } from '@/hooks/useAuth'
import { Notice, TextField } from '@/components/ui'
import { AuthLayout, Captcha, PasswordField } from './AuthLayout'

export function SignIn() {
  const { session, role } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  const [mode, setMode] = useState<'password' | 'otp'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [captcha, setCaptcha] = useState<string | null>(null)
  const onToken = useCallback((t: string | null) => setCaptcha(t), [])

  if (session && role) return <Navigate to={from ?? ROLE_HOME[role]} replace />

  const signIn = async () => {
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken: captcha ?? undefined } })
    if (error) {
      const msg = error.message.includes('Email not confirmed')
        ? 'Confirm your email first: open the link we sent you, then sign in.'
        : error.message.includes('Invalid login') ? 'That email and password do not match an account.' : errorText(error)
      setError(msg)
      throw error
    }
    navigate(from ?? '/', { replace: true })
  }

  const sendOtp = async () => {
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, captchaToken: captcha ?? undefined } })
    if (error) {
      setError(errorText(error))
      throw error
    }
    setOtpSent(true)
  }
  const verifyOtp = async () => {
    setError(null)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })
    if (error) {
      setError('That code is wrong or has expired. Request a new one.')
      throw error
    }
    navigate(from ?? '/', { replace: true })
  }

  const google = async () => {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/auth/callback` } })
    if (error) setError(errorText(error))
  }

  return (
    <AuthLayout
      title="Sign in"
      sub="Track every paper shipment from the seller's dock to the customer's door."
      footer={
        <div className="flex flex-wrap justify-between gap-2">
          <span>
            New here? <Link className="font-[650] underline" to="/signup">Create an account</Link>
          </span>
          <Link className="underline" to="/forgot-password">Forgot password?</Link>
        </div>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => e.preventDefault()}
        noValidate={false}
      >
        <TextField label="Email" name="email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={setEmail} start={<HugeiconsIcon icon={Mail01Icon} />} />
        {mode === 'password' && <PasswordField value={password} onChange={setPassword} />}
        {mode === 'otp' && otpSent && (
          <TextField label="6-digit code from the email" name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" value={code} onChange={setCode} />
        )}
        <Captcha onToken={onToken} />
        {error && <Notice tone="bad">{error}</Notice>}
        {mode === 'password' ? (
          <GlassActionButton material="tinted" className="w-full bg-midnight text-white dark:bg-cyan dark:text-midnight" size="lg"
            pendingLabel="Signing in" successLabel="Signed in" errorLabel="Try again"
            onAction={() => {
              if (!email || password.length < 8) {
                setError('Enter your email and password (at least 8 characters).')
                return Promise.reject(new Error('invalid'))
              }
              return signIn()
            }}>
            Sign in
          </GlassActionButton>
        ) : !otpSent ? (
          <GlassActionButton material="tinted" className="w-full bg-midnight text-white" size="lg" pendingLabel="Sending code" successLabel="Code sent"
            onAction={() => (email ? sendOtp() : Promise.reject(setError('Enter your email first.')))}>
            Email me a sign-in code
          </GlassActionButton>
        ) : (
          <GlassActionButton material="tinted" className="w-full bg-midnight text-white" size="lg" pendingLabel="Checking" successLabel="Signed in" onAction={verifyOtp}>
            Sign in with code
          </GlassActionButton>
        )}
      </form>

      {(config.googleEnabled || config.emailOtpEnabled) && (
        <div className="mt-5 flex flex-col gap-2">
          <div className="flex items-center gap-3 text-[12.5px] text-ink-3"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
          {config.googleEnabled && (
            <GlassButton size="lg" className="w-full" icon={<HugeiconsIcon icon={GoogleIcon} />} iconPosition="start" onClick={google}>
              Continue with Google
            </GlassButton>
          )}
          {config.emailOtpEnabled && (
            <GlassButton size="lg" className="w-full" onClick={() => { setMode(mode === 'otp' ? 'password' : 'otp'); setOtpSent(false); setError(null) }}>
              {mode === 'otp' ? 'Use my password instead' : 'Sign in with an email code'}
            </GlassButton>
          )}
        </div>
      )}
    </AuthLayout>
  )
}
