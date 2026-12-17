import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { GlassActionButton, GlassButton } from '@/components/liquid-glass'
import { supabase } from '@/lib/supabase'
import { errorText } from '@/lib/format'
import { EMAIL_RE, passwordOk } from '@/lib/india'
import { useAuth } from '@/hooks/useAuth'
import { ROLE_HOME } from '@/lib/status'
import { Notice, TextField } from '@/components/ui'
import { AuthLayout, PasswordField } from './AuthLayout'

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <AuthLayout title="Reset your password" sub="We email you a link to choose a new password." footer={<Link className="underline" to="/signin">Back to sign in</Link>}>
      {sent ? (
        <Notice tone="good" title="Check your email">If an account exists for {email}, a reset link is on its way. The link works once.</Notice>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
          <TextField label="Email" name="email" type="email" required value={email} onChange={setEmail} />
          {error && <Notice tone="bad">{error}</Notice>}
          <GlassActionButton size="lg" material="tinted" className="w-full bg-midnight text-white" pendingLabel="Sending" successLabel="Sent"
            onAction={async () => {
              if (!EMAIL_RE.test(email.trim())) {
                setError('Enter a valid email address.')
                throw new Error('invalid')
              }
              const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
              if (error) {
                setError(errorText(error))
                throw error
              }
              setSent(true)
            }}>
            Send reset link
          </GlassActionButton>
        </form>
      )}
    </AuthLayout>
  )
}

export function ResetPassword() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!session) {
    return (
      <AuthLayout title="Reset link expired" sub="This link has been used or is too old.">
        <GlassButton asChild size="lg" className="w-full"><Link to="/forgot-password">Request a new link</Link></GlassButton>
      </AuthLayout>
    )
  }
  return (
    <AuthLayout title="Choose a new password">
      <form className="flex flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
        <PasswordField label="New password" value={password} onChange={setPassword} showStrength autoComplete="new-password" />
        <PasswordField label="Repeat new password" name="confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        {error && <Notice tone="bad">{error}</Notice>}
        <GlassActionButton size="lg" material="tinted" className="w-full bg-midnight text-white" pendingLabel="Saving" successLabel="Password changed"
          onAction={async () => {
            if (!passwordOk(password)) { setError('Choose a stronger password.'); throw new Error('weak') }
            if (password !== confirm) { setError('The two passwords do not match.'); throw new Error('mismatch') }
            const { error } = await supabase.auth.updateUser({ password })
            if (error) { setError(errorText(error)); throw error }
            setTimeout(() => navigate('/'), 900)
          }}>
          Save new password
        </GlassActionButton>
      </form>
    </AuthLayout>
  )
}

/** Landing point for email confirmation and OAuth links. */
export function AuthCallback() {
  const { session, role, loading } = useAuth()
  const navigate = useNavigate()
  const [error] = useState(() => new URLSearchParams(window.location.hash.slice(1) || window.location.search).get('error_description'))
  useEffect(() => {
    if (!loading && session && role) navigate(ROLE_HOME[role], { replace: true })
  }, [loading, session, role, navigate])
  return (
    <AuthLayout title={error ? 'That link did not work' : 'Confirming…'}>
      {error ? (
        <>
          <Notice tone="bad">{error}</Notice>
          <GlassButton asChild size="lg" className="mt-4 w-full"><Link to="/signin">Back to sign in</Link></GlassButton>
        </>
      ) : (
        <p className="text-[14px] text-ink-3">Your email is being verified. You will be taken to your dashboard.</p>
      )}
    </AuthLayout>
  )
}
