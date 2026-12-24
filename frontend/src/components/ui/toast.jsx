import { createContext, useContext, useState, useCallback } from 'react'
import { X, CheckCircle2, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const toast = useCallback(({ title, description, variant = 'default' }) => {
    const id = Date.now()
    setToasts(prev => [...prev, { id, title, description, variant }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000)
  }, [])

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* `print:hidden` + `data-print-hide`: um toast é feedback de tela e nunca
          deve sair no papel. Sem isso, imprimir logo após uma ação ("Orçamento
          criado!", por exemplo) capturava o aviso no meio do documento — as
          telas de impressão disparam window.print() sozinhas, então o usuário
          nem tinha como fechar o toast a tempo. */}
      <div
        data-print-hide
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-80 print:hidden"
      >
        {toasts.map(t => (
          <div
            key={t.id}
            className={cn(
              'flex items-start gap-3 rounded-xl border p-4 shadow-lg',
              'animate-in slide-in-from-bottom-4 duration-300',
              'bg-card text-card-foreground',
              t.variant === 'destructive' && 'border-red-200 bg-red-50 text-red-900'
            )}
          >
            {t.variant === 'destructive'
              ? <AlertCircle className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
              : <CheckCircle2 className="h-4 w-4 text-brand-600 mt-0.5 shrink-0" />
            }
            <div className="flex-1 min-w-0">
              {t.title && <p className="text-sm font-medium">{t.title}</p>}
              {t.description && <p className="text-xs text-muted-foreground mt-0.5">{t.description}</p>}
            </div>
            <button
              onClick={() => setToasts(prev => prev.filter(x => x.id !== t.id))}
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast deve estar dentro de ToastProvider')
  return ctx
}