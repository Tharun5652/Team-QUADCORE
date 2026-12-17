import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { GlassActionButton, GlassButton, GlassTabs } from '@/components/liquid-glass'
import { Checkbox } from '@/components/liquid-glass/controls/Checkbox'
import { supabase } from '@/lib/supabase'
import { errorText } from '@/lib/format'
import { EMAIL_RE, GSTIN_RE, passwordOk, PHONE_RE, PIN_RE, STATE_OPTIONS, VEHICLES } from '@/lib/india'
import { useSetting } from '@/hooks/useData'
import { cx, Notice, SelectField, TextField } from '@/components/ui'
import { AuthLayout, Captcha, PasswordField } from './AuthLayout'

type Kind = 'customer' | 'seller' | 'delivery_partner'

const SELLER_STEPS = ['Account', 'Business', 'Address', 'Pickup'] as const

export function SignUp() {
  const [kind, setKind] = useState<Kind>('customer')
  const allowPartner = useSetting<boolean>('allow_public_partner_signup', true)
  const [step, setStep] = useState(0)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [captcha, setCaptcha] = useState<string | null>(null)
  const onToken = useCallback((t: string | null) => setCaptcha(t), [])
  const [f, setF] = useState({
    full_name: '', email: '', password: '', phone: '',
    business_name: '', representative_name: '', registration_number: '', gstin: '',
    address: '', city: '', state: '', pin_code: '',
    same_pickup: true, pickup_address: '', pickup_city: '', pickup_state: '', pickup_pin_code: '',
    vehicle_type: '', vehicle_number: '', service_area: '',
  })
  const set = (k: keyof typeof f) => (v: string | boolean) => setF((p) => ({ ...p, [k]: v }))

  // Field-by-field checks per step; the database checks everything again.
  const problems = (): string | null => {
    if (step === 0 || kind !== 'seller') {
      if (!f.full_name.trim()) return 'Enter your full name.'
      if (!EMAIL_RE.test(f.email.trim())) return 'Enter a valid email address.'
      if (!passwordOk(f.password)) return 'Choose a stronger password: 8+ characters mixing letters, numbers or symbols.'
      if ((kind !== 'customer' || f.phone) && !PHONE_RE.test(f.phone)) return 'Enter a 10-digit Indian mobile number.'
    }
    if (kind === 'delivery_partner') {
      if (!f.vehicle_type) return 'Choose your vehicle type.'
      if (!f.service_area.trim()) return 'Describe the area you serve.'
    }
    if (kind === 'seller' && step === 1) {
      if (!f.business_name.trim()) return 'Enter the business name.'
      if (f.gstin && !GSTIN_RE.test(f.gstin.toUpperCase())) return 'That GSTIN is not in the 15-character format (e.g. 29ABCDE1234F1Z5).'
    }
    if (kind === 'seller' && step === 2) {
      if (!f.address.trim() || !f.city.trim() || !f.state) return 'Complete the business address.'
      if (!PIN_RE.test(f.pin_code)) return 'Enter a 6-digit PIN code.'
    }
    if (kind === 'seller' && step === 3 && !f.same_pickup) {
      if (!f.pickup_address.trim() || !f.pickup_city.trim() || !f.pickup_state) return 'Complete the pickup location.'
      if (!PIN_RE.test(f.pickup_pin_code)) return 'Enter the pickup PIN code.'
    }
    return null
  }

  const next = () => {
    const p = problems()
    setError(p)
    if (!p) setStep((s) => s + 1)
  }

  const submit = async () => {
    const p = problems()
    if (p) {
      setError(p)
      throw new Error(p)
    }
    setError(null)
    const meta: Record<string, unknown> = { full_name: f.full_name.trim(), phone: f.phone, requested_role: kind }
    if (kind === 'seller') {
      Object.assign(meta, {
        business_name: f.business_name.trim(), representative_name: f.representative_name.trim() || f.full_name.trim(),
        registration_number: f.registration_number.trim(), gstin: f.gstin.toUpperCase().trim(),
        address: f.address.trim(), city: f.city.trim(), state: f.state, pin_code: f.pin_code,
        pickup_address: f.same_pickup ? f.address.trim() : f.pickup_address.trim(),
        pickup_city: f.same_pickup ? f.city.trim() : f.pickup_city.trim(),
        pickup_state: f.same_pickup ? f.state : f.pickup_state,
        pickup_pin_code: f.same_pickup ? f.pin_code : f.pickup_pin_code,
      })
    }
    if (kind === 'delivery_partner') Object.assign(meta, { vehicle_type: f.vehicle_type, vehicle_number: f.vehicle_number.trim(), service_area: f.service_area.trim() })
    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim(),
      password: f.password,
      options: { data: meta, emailRedirectTo: `${window.location.origin}/auth/callback`, captchaToken: captcha ?? undefined },
    })
    if (error) {
      setError(errorText(error))
      throw error
    }
    setDone(data.session ? 'signed-in' : f.email.trim())
  }

  if (done) {
    return (
      <AuthLayout title={done === 'signed-in' ? 'Account created' : 'Check your email'}>
        <p className="text-[15px] text-ink-2">
          {done === 'signed-in'
            ? 'Your account is ready.'
            : <>We sent a confirmation link to <strong>{done}</strong>. Open it to verify your email, then sign in.</>}
          {kind === 'seller' && ' An administrator reviews your business before you can create shipments. You can upload supporting documents from your business profile once you sign in.'}
          {kind === 'delivery_partner' && ' An administrator reviews your details before you receive assignments.'}
        </p>
        <GlassButton asChild size="lg" material="tinted" className="mt-6 w-full bg-midnight text-white"><Link to="/signin">Go to sign in</Link></GlassButton>
      </AuthLayout>
    )
  }

  const isLastSellerStep = kind !== 'seller' || step === SELLER_STEPS.length - 1

  return (
    <AuthLayout
      wide
      title="Create your account"
      sub="Customers track deliveries addressed to them. Sellers and delivery partners are verified by an administrator."
      footer={<span>Already registered? <Link className="font-[650] underline" to="/signin">Sign in</Link></span>}
    >
      <GlassTabs
        aria-label="Account type"
        value={kind}
        onValueChange={(v) => { setKind(v); setStep(0); setError(null) }}
        options={[
          { value: 'customer', label: 'Customer' },
          { value: 'seller', label: 'Seller' },
          ...(allowPartner ? [{ value: 'delivery_partner' as const, label: 'Delivery partner' }] : []),
        ]}
      />

      {kind === 'seller' && (
        <ol className="mt-5 flex gap-2" aria-label="Application steps">
          {SELLER_STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <div className={cx('h-1 rounded-full', i <= step ? 'bg-cyan' : 'bg-line')} />
              <div className={cx('mt-1.5 text-[12px]', i === step ? 'font-[650] text-ink' : 'text-ink-3')} aria-current={i === step ? 'step' : undefined}>
                {i + 1}. {s}
              </div>
            </li>
          ))}
        </ol>
      )}

      <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
        {(kind !== 'seller' || step === 0) && (
          <>
            <TextField label={kind === 'seller' ? 'Your full name' : 'Full name'} name="full_name" required autoComplete="name" value={f.full_name} onChange={set('full_name')} />
            <TextField label="Mobile number" name="phone" type="tel" inputMode="tel" required={kind !== 'customer'} placeholder="9876543210" pattern="[6-9][0-9]{9}" value={f.phone} onChange={set('phone')} />
            <TextField label="Email" name="email" type="email" required autoComplete="email" className="sm:col-span-2" value={f.email} onChange={set('email')} />
            <div className="sm:col-span-2"><PasswordField value={f.password} onChange={set('password')} showStrength autoComplete="new-password" /></div>
          </>
        )}
        {kind === 'delivery_partner' && (
          <>
            <SelectField label="Vehicle type" value={f.vehicle_type || null} onChange={set('vehicle_type')} options={VEHICLES} />
            <TextField label="Vehicle number" name="vehicle_number" placeholder="KA01AB1234" value={f.vehicle_number} onChange={(v) => set('vehicle_number')(v.toUpperCase())} />
            <TextField label="Service area" name="service_area" required className="sm:col-span-2" placeholder="e.g. Bengaluru city, or Bengaluru–Hyderabad corridor" value={f.service_area} onChange={set('service_area')} />
          </>
        )}
        {kind === 'seller' && step === 1 && (
          <>
            <TextField label="Business or company name" name="business_name" required className="sm:col-span-2" value={f.business_name} onChange={set('business_name')} />
            <TextField label="Authorised representative" name="representative_name" placeholder={f.full_name} value={f.representative_name} onChange={set('representative_name')} hint="Leave empty if it is you." />
            <TextField label="Business registration number" name="registration_number" value={f.registration_number} onChange={set('registration_number')} hint="Where applicable." />
            <TextField label="GSTIN" name="gstin" placeholder="29ABCDE1234F1Z5" value={f.gstin} onChange={(v) => set('gstin')(v.toUpperCase())} hint="Where applicable. 15 characters." />
          </>
        )}
        {kind === 'seller' && step === 2 && (
          <>
            <TextField label="Business address" name="address" required className="sm:col-span-2" value={f.address} onChange={set('address')} />
            <TextField label="City" name="city" required value={f.city} onChange={set('city')} />
            <TextField label="PIN code" name="pin_code" required inputMode="numeric" pattern="[1-9][0-9]{5}" value={f.pin_code} onChange={set('pin_code')} />
            <SelectField label="State" className="sm:col-span-2" value={f.state || null} onChange={set('state')} options={STATE_OPTIONS} />
          </>
        )}
        {kind === 'seller' && step === 3 && (
          <>
            <div className="sm:col-span-2">
              <Checkbox label="Pickups happen at the business address" checked={f.same_pickup} onChange={(v: boolean) => set('same_pickup')(v)} />
            </div>
            {!f.same_pickup && (
              <>
                <TextField label="Pickup address" name="pickup_address" required className="sm:col-span-2" value={f.pickup_address} onChange={set('pickup_address')} />
                <TextField label="Pickup city" name="pickup_city" required value={f.pickup_city} onChange={set('pickup_city')} />
                <TextField label="Pickup PIN code" name="pickup_pin_code" required inputMode="numeric" value={f.pickup_pin_code} onChange={set('pickup_pin_code')} />
                <SelectField label="Pickup state" className="sm:col-span-2" value={f.pickup_state || null} onChange={set('pickup_state')} options={STATE_OPTIONS} />
              </>
            )}
            <div className="text-[13.5px] text-ink-2 sm:col-span-2">
              <p className="mb-1 font-[650] text-ink">Review</p>
              {f.business_name} · {f.city}, {f.state} {f.pin_code}{f.gstin && ` · GSTIN ${f.gstin}`}
              <p className="mt-2 text-ink-3">Supporting documents (registration certificate, GST certificate) are uploaded from your business profile after you confirm your email.</p>
            </div>
          </>
        )}
        <div className="sm:col-span-2"><Captcha onToken={onToken} /></div>
        {error && <div className="sm:col-span-2"><Notice tone="bad">{error}</Notice></div>}
        <div className="flex gap-2 sm:col-span-2">
          {kind === 'seller' && step > 0 && <GlassButton size="lg" onClick={() => { setStep((s) => s - 1); setError(null) }}>Back</GlassButton>}
          {isLastSellerStep ? (
            <GlassActionButton size="lg" material="tinted" className="flex-1 bg-midnight text-white dark:bg-cyan dark:text-midnight" pendingLabel="Creating account" successLabel="Account created" errorLabel="Fix and try again" onAction={submit}>
              {kind === 'seller' ? 'Submit application' : kind === 'delivery_partner' ? 'Apply as delivery partner' : 'Create account'}
            </GlassActionButton>
          ) : (
            <GlassButton size="lg" material="tinted" className="flex-1 bg-midnight text-white dark:bg-cyan dark:text-midnight" onClick={next}>
              Continue to {SELLER_STEPS[step + 1].toLowerCase()}
            </GlassButton>
          )}
        </div>
      </form>
    </AuthLayout>
  )
}
