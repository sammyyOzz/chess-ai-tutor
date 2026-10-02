import { ReactNode, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

/**
 * A confirmation step for anything that cannot be undone.
 *
 * `onConfirm` is awaited and the dialog stays open, with its buttons disabled,
 * until it settles — closing early would let a second click fire the same
 * delete twice.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = false,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: ReactNode
  confirmLabel: string
  destructive?: boolean
  onConfirm: () => Promise<void>
}) {
  const [isWorking, setIsWorking] = useState(false)

  const handleConfirm = async () => {
    setIsWorking(true)
    try {
      await onConfirm()
      onOpenChange(false)
    } finally {
      setIsWorking(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !isWorking && onOpenChange(next)}>
      <AlertDialogContent className="border-border bg-card">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-foreground">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isWorking} className="border-border bg-transparent">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={isWorking}
            className={destructive ? 'bg-destructive/15 text-destructive hover:bg-destructive/25' : undefined}
            onClick={(event) => {
              // Radix closes on click by default; the dialog has to outlive the
              // request so it can report a failure.
              event.preventDefault()
              handleConfirm()
            }}
          >
            {isWorking ? 'Working…' : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
