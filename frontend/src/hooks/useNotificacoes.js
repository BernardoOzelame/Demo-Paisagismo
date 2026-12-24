import { useContext } from 'react'
import { NotificacoesContext } from '@/contexts/notificacoes-context'

export function useNotificacoes() {
  const ctx = useContext(NotificacoesContext)
  if (!ctx) throw new Error('useNotificacoes deve estar dentro de NotificacoesProvider')
  return ctx
}
