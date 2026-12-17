import { useCallback, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { api } from '@/services/api'
import { errorText } from '@/lib/format'
import { Notice, PageHeader, Panel } from '@/components/ui'
import { Scanner } from '@/components/shipments/Scanner'
import { useAuth } from '@/hooks/useAuth'

/** Extract a tracking ID from a scanned URL or typed text. */
export function parseTracking(text: string) {
  const m = text.toUpperCase().match(/QT-\d{4}-\d{4,}/)
  return m ? m[0] : null
}

export function ScanPage() {
  const navigate = useNavigate()
  const { role } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const onResult = useCallback(async (text: string) => {
    setError(null)
    const id = parseTracking(text)
    if (!id) return setError(`That code does not contain a QUADTRACK tracking ID ("${text.slice(0, 60)}").`)
    setBusy(true)
    try {
      const s = await api.findShipment(id)
      if (!s) setError(`${id} is not a shipment your account can see. Check the ID, or ask the coordinator whether you are assigned to it.`)
      else navigate(`/shipments/${s.tracking_id}`)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }, [navigate])

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Scan or find a shipment"
        sub={role === 'hub_operator' || role === 'delivery_partner'
          ? 'Scanning opens the shipment. You confirm each handover yourself after checking the packages.'
          : 'Scan the label QR, use a photo of it, or type the tracking ID.'}
      />
      <Panel>
        <Scanner onResult={onResult} defaultMode={role === 'customer' || role === 'seller' ? 'manual' : 'camera'} />
        {busy && <p className="mt-3 text-[14px] text-ink-3">Looking up the shipment…</p>}
        {error && <div className="mt-3"><Notice tone="bad">{error}</Notice></div>}
      </Panel>
    </div>
  )
}

/** /track/:trackingId — the address inside every QR label. */
export function TrackRedirect() {
  const { trackingId = '' } = useParams()
  const id = parseTracking(trackingId)
  return <Navigate to={id ? `/shipments/${id}` : '/scan'} replace />
}
