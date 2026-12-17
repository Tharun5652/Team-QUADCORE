// QUADTRACK — send queued shipment emails through Brevo.
//
// Callers: an administrator from the app (their own JWT), or a scheduled job using the service role.
// Secrets (Supabase Dashboard > Edge Functions > Secrets):
//   BREVO_API_KEY   Brevo transactional API key (required to send)
//   EMAIL_FROM      verified sender address in Brevo, e.g. notifications@yourdomain.in (required)
//   EMAIL_FROM_NAME optional, default "QUADTRACK"
//   PUBLIC_APP_URL  optional. Only when set is a tracking link put in emails, because a localhost
//                   address is useless to a recipient.
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

type Item = { id: string; event_key: string; recipient_email: string; template: string; payload: Record<string, string>; attempts: number }

const COPY: Record<string, { subject: (p: Record<string, string>) => string; heading: string; line: (p: Record<string, string>) => string }> = {
  shipment_approved: { subject: (p) => `${p.tracking_id} approved`, heading: 'Shipment approved', line: (p) => `The paper shipment from ${p.origin} to ${p.destination} was approved. Its shipping label is ready.` },
  package_picked_up: { subject: (p) => `${p.tracking_id} picked up`, heading: 'Package collected', line: (p) => `The shipment was collected from the seller in ${p.origin}.` },
  dispatched: { subject: (p) => `${p.tracking_id} dispatched`, heading: 'Dispatched', line: (p) => `The shipment left the origin hub for ${p.destination}.` },
  delayed: { subject: (p) => `${p.tracking_id} delayed`, heading: 'Shipment delayed', line: () => 'A delay was reported on this shipment. We will update you as it moves again.' },
  out_for_delivery: { subject: (p) => `${p.tracking_id} out for delivery`, heading: 'Out for delivery', line: (p) => `The shipment is on its way to ${p.destination}.` },
  delivered: { subject: (p) => `${p.tracking_id} delivered`, heading: 'Delivered', line: () => 'The delivery partner recorded the handover. Customers: please confirm receipt in QUADTRACK.' },
  customer_invite: { subject: (p) => `${p.seller ?? 'A seller'} is sending you paper: ${p.tracking_id}`, heading: 'A shipment is on its way to you', line: (p) => `${p.seller ?? 'A seller'} created shipment ${p.tracking_id} for you. Create a QUADTRACK account with this email address and verify it to follow the shipment.` },
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function render(item: Item, appUrl: string | null) {
  const c = COPY[item.template]
  const p = item.payload
  const link = appUrl ? (item.template === 'customer_invite' ? `${appUrl}/signup` : `${appUrl}/track/${encodeURIComponent(p.tracking_id)}`) : null
  const rows = [['Tracking ID', p.tracking_id], ['From', p.origin], ['To', p.destination], ['Paper', p.paper], ['Expected by', p.expected_delivery_date]]
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td style="padding:6px 0;color:#5f6f88;font-size:13px;width:120px">${esc(k)}</td><td style="padding:6px 0;color:#0a1630;font-size:14px;font-weight:600">${esc(v)}</td></tr>`).join('')
  const html = `<!doctype html><html><body style="margin:0;background:#eaf3fb;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden" cellpadding="0" cellspacing="0">
<tr><td style="background:#0a1630;padding:18px 24px;color:#ffffff;font-size:16px;font-weight:bold;letter-spacing:1px">QUADTRACK</td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 8px;font-size:22px;color:#0a1630">${esc(c.heading)}</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#44546f">${esc(c.line(p))}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #dce6f0">${rows}</table>
${link ? `<p style="margin:24px 0 0"><a href="${esc(link)}" style="display:inline-block;background:#0a1630;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:999px;font-size:14px;font-weight:bold">${item.template === 'customer_invite' ? 'Create your account' : 'Track this shipment'}</a></p>` : ''}
</td></tr>
<tr><td style="padding:16px 24px;background:#f7fafd;color:#5f6f88;font-size:12px">You receive this because you are the seller or the recipient of this shipment. Opening the tracking page needs a QUADTRACK account.</td></tr>
</table></td></tr></table></body></html>`
  const text = `${c.heading}\n\n${c.line(p)}\n\nTracking ID: ${p.tracking_id}\nFrom: ${p.origin}\nTo: ${p.destination}${link ? `\n\n${link}` : ''}`
  return { subject: c.subject(p), html, text }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const auth = req.headers.get('Authorization') ?? ''
  const token = auth.replace(/^Bearer\s+/i, '')

  // Allow the service role (scheduled job) or a signed-in administrator. Nobody else.
  let allowed = token === serviceKey
  if (!allowed) {
    const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
    const { data, error } = await asCaller.rpc('is_admin')
    allowed = !error && data === true
  }
  if (!allowed) return json({ error: 'Only administrators can send queued emails' }, 403)

  const apiKey = Deno.env.get('BREVO_API_KEY')
  const from = Deno.env.get('EMAIL_FROM')
  if (!apiKey || !from) {
    return json({ configured: false, processed: 0, accepted: 0, failed: 0, message: 'Email delivery is not configured: set BREVO_API_KEY and EMAIL_FROM in the Edge Function secrets. In-app notifications are unaffected; queued emails stay queued.' })
  }
  const appUrl = (Deno.env.get('PUBLIC_APP_URL') ?? '').replace(/\/$/, '') || null
  const admin = createClient(url, serviceKey)

  // Claim a batch so two runs never send the same email.
  const { data: batch, error } = await admin
    .from('notification_outbox').select('id, event_key, recipient_email, template, payload, attempts')
    .in('status', ['pending', 'failed']).lt('attempts', 3).order('created_at').limit(25)
  if (error) return json({ error: error.message }, 500)

  let accepted = 0
  let failed = 0
  for (const item of (batch ?? []) as Item[]) {
    const { data: claimed } = await admin.from('notification_outbox').update({ status: 'sending', attempts: item.attempts + 1 })
      .eq('id', item.id).in('status', ['pending', 'failed']).select('id')
    if (!claimed?.length) continue
    try {
      const m = render(item, appUrl)
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { email: from, name: Deno.env.get('EMAIL_FROM_NAME') ?? 'QUADTRACK' },
          to: [{ email: item.recipient_email }],
          subject: m.subject, htmlContent: m.html, textContent: m.text,
          headers: { 'X-Mailin-custom': item.event_key },
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(`Brevo ${res.status}: ${body?.message ?? res.statusText}`)
      // "accepted" means Brevo took the message; it does not prove inbox delivery.
      await admin.from('notification_outbox').update({ status: 'accepted', provider_message_id: body?.messageId ?? null, last_error: null, processed_at: new Date().toISOString() }).eq('id', item.id)
      accepted++
    } catch (e) {
      await admin.from('notification_outbox').update({ status: 'failed', last_error: String((e as Error).message).slice(0, 500), processed_at: new Date().toISOString() }).eq('id', item.id)
      failed++
    }
  }
  return json({ configured: true, processed: accepted + failed, accepted, failed })
})
