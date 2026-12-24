import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button } from './button'
import { Modal } from './modal'

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  variant = 'destructive',
  onConfirm,
  onClose,
}) {
  const [loading, setLoading] = useState(false)

  if (!open) return null

  async function handleConfirm() {
    try {
      setLoading(true)
      await onConfirm?.()
      onClose?.()
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose} width="max-w-md">
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-4 rounded-lg bg-secondary/50 text-sm">
          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="text-muted-foreground">{description}</div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={variant} onClick={handleConfirm} disabled={loading}>
            {loading ? 'Processando...' : confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  )
}