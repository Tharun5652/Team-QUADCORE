import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { HugeiconsIcon } from '@hugeicons/react'
import { Camera01Icon, Image01Icon, Search01Icon } from '@hugeicons/core-free-icons'
import { GlassButton } from '@/components/liquid-glass'
import { GlassTabs } from '@/components/liquid-glass'
import { TextField } from '@/components/ui'

type Mode = 'camera' | 'upload' | 'manual'

function decodeFromCanvas(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' })?.data ?? null
}

/**
 * Reads a tracking ID from the camera, from a photo of the label, or typed by hand.
 * It only identifies the shipment: nothing is updated until the person confirms an action.
 */
export function Scanner({ onResult, defaultMode = 'camera' }: { onResult: (text: string) => void; defaultMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(defaultMode)
  const [manual, setManual] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (mode !== 'camera') return
    let stream: MediaStream | null = null
    let raf = 0
    let stopped = false
    setMessage(null)

    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage('This browser cannot open the camera here. Camera access needs HTTPS or localhost; use a photo or type the ID.')
      return
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop())
        stream = s
        const v = video.current!
        v.srcObject = s
        v.play().catch(() => undefined)
        const tick = () => {
          if (stopped) return
          const c = canvas.current
          if (c && v.readyState >= 2) {
            c.width = v.videoWidth
            c.height = v.videoHeight
            c.getContext('2d', { willReadFrequently: true })?.drawImage(v, 0, 0)
            const text = decodeFromCanvas(c)
            if (text) {
              stopped = true
              onResult(text)
              return
            }
          }
          raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
      })
      .catch((e: Error) => {
        setMessage(
          e.name === 'NotAllowedError'
            ? 'Camera permission was refused. Allow it in the browser, or use a photo or type the ID.'
            : 'No camera is available. Use a photo of the label or type the tracking ID.',
        )
      })
    return () => {
      stopped = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [mode, onResult])

  const fromFile = async (file: File) => {
    setMessage(null)
    const bmp = await createImageBitmap(file).catch(() => null)
    if (!bmp) return setMessage('That file is not an image the browser can read.')
    const c = canvas.current!
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
    c.width = Math.round(bmp.width * scale)
    c.height = Math.round(bmp.height * scale)
    c.getContext('2d', { willReadFrequently: true })?.drawImage(bmp, 0, 0, c.width, c.height)
    const text = decodeFromCanvas(c)
    if (text) onResult(text)
    else setMessage('No QR code found in that image. Try a sharper photo, or type the tracking ID.')
  }

  return (
    <div className="flex flex-col gap-4">
      <GlassTabs
        aria-label="How to identify the shipment"
        value={mode}
        onValueChange={setMode}
        options={[
          { value: 'camera', label: 'Camera', icon: <HugeiconsIcon icon={Camera01Icon} /> },
          { value: 'upload', label: 'Photo', icon: <HugeiconsIcon icon={Image01Icon} /> },
          { value: 'manual', label: 'Type ID', icon: <HugeiconsIcon icon={Search01Icon} /> },
        ]}
      />
      <canvas ref={canvas} className="hidden" />
      {mode === 'camera' && (
        <div className="relative aspect-square w-full max-w-sm overflow-hidden rounded-2xl bg-midnight">
          <video ref={video} className="size-full object-cover" muted playsInline />
          <div className="pointer-events-none absolute inset-[18%] rounded-2xl border-2 border-cyan/80" />
        </div>
      )}
      {mode === 'upload' && (
        <label className="flex cursor-pointer flex-col items-start gap-2 rounded-2xl border border-dashed border-line-strong p-5 text-[14px]">
          <span className="font-[600]">Choose a photo of the shipping label</span>
          <span className="text-ink-3">The QR code is read in your browser; the photo is not uploaded.</span>
          <input type="file" accept="image/*" capture="environment" className="text-[13px]" onChange={(e) => e.target.files?.[0] && fromFile(e.target.files[0])} />
        </label>
      )}
      {mode === 'manual' && (
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault()
            if (manual.trim()) onResult(manual.trim())
          }}
        >
          <TextField label="Tracking ID" name="tracking" value={manual} onChange={(v) => setManual(v.toUpperCase())} placeholder="QT-2026-0001" required pattern="QT-[0-9]{4}-[0-9]{4,}" className="sm:flex-1" />
          <GlassButton size="lg" type="submit" material="tinted" className="bg-midnight text-white dark:bg-cyan dark:text-midnight">
            Find shipment
          </GlassButton>
        </form>
      )}
      {message && <p className="text-[13.5px] text-amber-800 dark:text-amber-200" role="status">{message}</p>}
    </div>
  )
}
