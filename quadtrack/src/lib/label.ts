import QRCode from 'qrcode'
import { jsPDF } from 'jspdf'
import { config } from './config'
import type { Shipment } from '@/types/app'

/** The QR holds only the tracking address. Opening it still requires signing in. */
export const trackingUrl = (trackingId: string) => `${config.trackingBaseUrl}/${encodeURIComponent(trackingId)}`

export function qrDataUrl(trackingId: string, size = 512) {
  return QRCode.toDataURL(trackingUrl(trackingId), { width: size, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0A1630', light: '#FFFFFF' } })
}

export async function downloadQrPng(trackingId: string) {
  const url = await qrDataUrl(trackingId, 1024)
  const a = Object.assign(document.createElement('a'), { href: url, download: `${trackingId}-qr.png` })
  a.click()
}

/** A 4 × 6 inch shipping label (the common thermal label size). */
export async function buildLabelPdf(s: Shipment, hubs: { origin?: string; destination?: string } = {}) {
  const doc = new jsPDF({ unit: 'mm', format: [101.6, 152.4] })
  const W = 101.6
  const qr = await qrDataUrl(s.tracking_id, 600)

  doc.setFillColor(10, 22, 48)
  doc.rect(0, 0, W, 16, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text('QUADTRACK', 6, 10.5)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.text('Paper shipment label', W - 6, 10.5, { align: 'right' })

  doc.setTextColor(10, 22, 48)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text(s.tracking_id, W / 2, 26, { align: 'center' })
  doc.addImage(qr, 'PNG', (W - 52) / 2, 30, 52, 52)

  doc.setDrawColor(195, 211, 227)
  doc.line(6, 86, W - 6, 86)

  const row = (label: string, value: string, y: number) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(95, 111, 136)
    doc.text(label, 6, y)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(10, 22, 48)
    doc.text(doc.splitTextToSize(value, W - 40), 34, y)
  }
  // Only city / state on the label: no street addresses, phone numbers or emails.
  row('From', `${s.origin_city}, ${s.origin_state} ${s.origin_pin_code}`, 92)
  row('To', `${s.destination_city}, ${s.destination_state} ${s.destination_pin_code}`, 99)
  if (hubs.origin || hubs.destination) row('Via', [hubs.origin, hubs.destination].filter(Boolean).join(' > '), 106)
  row('Paper', `${s.paper_type}, ${s.paper_size}, ${s.gsm} GSM`, 113)
  row('Quantity', `${s.quantity} ${s.quantity_unit}`, 120)
  row('Packages', `${s.package_count}   Weight ${s.total_weight_kg} kg   Priority ${s.priority}`, 127)
  if (s.handling_instructions) row('Handling', s.handling_instructions.slice(0, 90), 134)

  doc.setFontSize(6.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(95, 111, 136)
  doc.text('Scan to track. Updates require an authorised QUADTRACK account.', W / 2, 148, { align: 'center' })
  return doc
}

export async function downloadLabel(s: Shipment, hubs?: { origin?: string; destination?: string }) {
  const doc = await buildLabelPdf(s, hubs)
  doc.save(`${s.tracking_id}-label.pdf`)
}

export async function printLabel(s: Shipment, hubs?: { origin?: string; destination?: string }) {
  const doc = await buildLabelPdf(s, hubs)
  doc.autoPrint()
  window.open(doc.output('bloburl'), '_blank')
}
