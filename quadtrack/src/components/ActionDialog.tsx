import { useState, type ReactNode } from 'react'
import {
  GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, GlassDialogTrigger,
} from '@/components/liquid-glass/glass-dialog'
import type { GlassButtonProps } from '@/components/liquid-glass/glass-button'
import { errorText } from '@/lib/format'
import { Notice } from './ui'

/**
 * A GlassDialog holding a short form. The confirm button runs `onConfirm`; while it runs the
 * dialog stays open, and if the database refuses, the reason is shown and the dialog stays open.
 */
export function ActionDialog({
  trigger, triggerProps, title, description, confirmLabel, children, onConfirm, onOpen, wide = false,
}: {
  trigger: ReactNode
  triggerProps?: Pick<GlassButtonProps, 'material' | 'size' | 'icon' | 'iconPosition'> & { className?: string }
  title: string
  description?: ReactNode
  confirmLabel: string
  children?: ReactNode
  onConfirm: () => Promise<unknown>
  onOpen?: () => void
  wide?: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  return (
    <GlassDialog onOpenChange={(open) => { if (open) { setError(null); onOpen?.() } }}>
      <GlassDialogTrigger {...triggerProps}>{trigger}</GlassDialogTrigger>
      <GlassDialogContent className={wide ? 'w-[min(36rem,calc(100vw-2rem))] max-w-none' : undefined}>
        <GlassDialogTitle>{title}</GlassDialogTitle>
        {description && <GlassDialogDescription>{description}</GlassDialogDescription>}
        <form method="dialog" className="flex min-h-0 flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
          {children && <div className="flex max-h-[60vh] min-h-0 flex-col gap-4 overflow-y-auto text-left">{children}</div>}
          {error && <Notice tone="bad">{error}</Notice>}
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose
              type="submit"
              variant="solid"
              action={async () => {
                setError(null)
                try {
                  await onConfirm()
                } catch (e) {
                  setError(errorText(e))
                  throw e
                }
              }}
            >
              {confirmLabel}
            </GlassDialogClose>
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  )
}
