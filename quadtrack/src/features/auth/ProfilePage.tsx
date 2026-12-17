import { useEffect, useState } from 'react'
import { GlassActionButton } from '@/components/liquid-glass'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { api } from '@/services/api'
import { errorText } from '@/lib/format'
import { passwordOk, PHONE_RE } from '@/lib/india'
import { ROLE_LABEL } from '@/lib/status'
import { DL, Notice, PageHeader, Panel, TextField } from '@/components/ui'
import { PasswordField } from './AuthLayout'

export function ProfilePage() {
  const { profile, role, session, refresh } = useAuth()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null)
  useEffect(() => {
    setName(profile?.full_name ?? '')
    setPhone(profile?.phone ?? '')
  }, [profile])

  return (
    <div className="max-w-2xl">
      <PageHeader title="Your profile" sub="Your name and phone appear to people you work with on a shipment." />
      <div className="flex flex-col gap-5">
        <Panel title="Account">
          <DL items={[
            ['Email', profile?.email],
            ['Role', role ? ROLE_LABEL[role] : '—'],
            ['Email verified', session?.user.email_confirmed_at ? 'Yes' : 'No'],
            ['Signed in with', session?.user.app_metadata?.provider ?? 'email'],
          ]} />
          <p className="mt-3 text-[12.5px] text-ink-3">Roles are assigned by administrators. They cannot be changed from this page.</p>
        </Panel>
        <Panel title="Details">
          <form className="flex flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
            <TextField label="Full name" name="full_name" required value={name} onChange={setName} />
            <TextField label="Mobile number" name="phone" type="tel" value={phone} onChange={setPhone} />
            {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
            <GlassActionButton className="self-start" material="tinted" size="md" pendingLabel="Saving" successLabel="Saved" resetAfter={1500}
              onAction={async () => {
                setMsg(null)
                if (phone && !PHONE_RE.test(phone)) { setMsg({ tone: 'bad', text: 'Enter a 10-digit Indian mobile number.' }); throw new Error('phone') }
                try { await api.updateProfile(name, phone); await refresh() } catch (e) { setMsg({ tone: 'bad', text: errorText(e) }); throw e }
              }}>
              Save details
            </GlassActionButton>
          </form>
        </Panel>
        <Panel title="Change password">
          <form className="flex flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
            <PasswordField label="New password" value={pw} onChange={setPw} showStrength autoComplete="new-password" />
            <GlassActionButton className="self-start" size="md" pendingLabel="Changing" successLabel="Password changed" resetAfter={1500}
              onAction={async () => {
                if (!passwordOk(pw)) { setMsg({ tone: 'bad', text: 'Choose a stronger password.' }); throw new Error('weak') }
                const { error } = await supabase.auth.updateUser({ password: pw })
                if (error) { setMsg({ tone: 'bad', text: errorText(error) }); throw error }
                setPw('')
              }}>
              Change password
            </GlassActionButton>
          </form>
        </Panel>
      </div>
    </div>
  )
}
