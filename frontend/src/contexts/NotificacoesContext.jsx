import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import api from '@/services/api'
import { NotificacoesContext } from './notificacoes-context'

// Intervalo de atualização automática do contador (ms)
const INTERVALO_POLL = 60_000

const RESUMO_VAZIO = { naoLidas: 0, criticasNaoLidas: 0, totalAtivas: 0 }

const temToken = () => Boolean(localStorage.getItem('token'))

/**
 * Mantém o contador de notificações (sino) atualizado enquanto o usuário
 * está logado e oferece as ações de leitura usadas pelo sino e pela página.
 *
 * Deve ficar dentro do layout autenticado: sem token, nada é consultado.
 * Erros de polling são ignorados de propósito — o sino nunca deve atrapalhar
 * a navegação; o 401 fica a cargo do interceptor do `api`.
 */
export function NotificacoesProvider({ children }) {
  const [resumo, setResumo] = useState(RESUMO_VAZIO)
  // Incrementa a cada alteração (marcar lida, reavaliar...). Listas abertas
  // (sino, página) usam isso para se recarregar quando a mudança veio de fora.
  const [versao, setVersao] = useState(0)

  const emAndamentoRef = useRef(false)
  const sequenciaRef = useRef(0)
  const montadoRef = useRef(true)

  /**
   * Busca o resumo no servidor.
   * @param {object}  [opcoes]
   * @param {boolean} [opcoes.forcar] ignora o guard de concorrência (use depois
   *                                  de ações do usuário); respostas antigas que
   *                                  chegarem depois são descartadas
   */
  const recarregarResumo = useCallback(async ({ forcar = true } = {}) => {
    if (!temToken()) return
    if (emAndamentoRef.current && !forcar) return
    emAndamentoRef.current = true
    const seq = ++sequenciaRef.current
    try {
      const { data } = await api.get('/notificacoes/resumo')
      if (!montadoRef.current || seq !== sequenciaRef.current) return
      setResumo({
        naoLidas: Number(data?.naoLidas ?? 0),
        criticasNaoLidas: Number(data?.criticasNaoLidas ?? 0),
        totalAtivas: Number(data?.totalAtivas ?? 0),
      })
    } catch {
      // silencioso de propósito
    } finally {
      if (seq === sequenciaRef.current) emAndamentoRef.current = false
    }
  }, [])

  /** Lista paginada. Erros sobem para quem chamou decidir (toast, estado vazio...). */
  const listar = useCallback(async ({ status = 'ativa', lida, page = 1, limit = 20 } = {}) => {
    const params = { status, page, limit }
    if (lida !== undefined && lida !== null && lida !== '') params.lida = String(lida)
    const { data } = await api.get('/notificacoes', { params })
    return {
      dados: data?.dados ?? [],
      total: Number(data?.total ?? 0),
      page: Number(data?.page ?? page),
      limit: Number(data?.limit ?? limit),
    }
  }, [])

  /**
   * Marca uma notificação como lida. Aceita o objeto (preferível: permite
   * descontar o contador de críticas na hora) ou só o id.
   */
  const marcarComoLida = useCallback(async notificacao => {
    const n = typeof notificacao === 'object' ? notificacao : { id: notificacao }
    if (!n?.id) return
    if (n.lida === false && n.status !== 'resolvida') {
      setResumo(prev => ({
        ...prev,
        naoLidas: Math.max(0, prev.naoLidas - 1),
        criticasNaoLidas: n.severidade === 'critico'
          ? Math.max(0, prev.criticasNaoLidas - 1)
          : prev.criticasNaoLidas,
      }))
    }
    try {
      await api.patch(`/notificacoes/${n.id}/lida`)
    } finally {
      setVersao(v => v + 1)
      // Confirma com o servidor: se algo falhou, o número real volta na hora.
      recarregarResumo()
    }
  }, [recarregarResumo])

  const marcarTodasComoLidas = useCallback(async () => {
    setResumo(prev => ({ ...prev, naoLidas: 0, criticasNaoLidas: 0 }))
    try {
      const { data } = await api.patch('/notificacoes/lidas')
      return data
    } finally {
      setVersao(v => v + 1)
      recarregarResumo()
    }
  }, [recarregarResumo])

  /** Roda a varredura no servidor agora e atualiza o contador. */
  const reavaliar = useCallback(async () => {
    try {
      const { data } = await api.post('/notificacoes/reavaliar')
      return data
    } finally {
      setVersao(v => v + 1)
      recarregarResumo()
    }
  }, [recarregarResumo])

  // Poll periódico + atualização ao voltar para a aba
  useEffect(() => {
    montadoRef.current = true
    recarregarResumo()

    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') recarregarResumo({ forcar: false })
    }, INTERVALO_POLL)
    const aoFocar = () => {
      if (document.visibilityState === 'visible') recarregarResumo({ forcar: false })
    }

    document.addEventListener('visibilitychange', aoFocar)
    window.addEventListener('focus', aoFocar)

    return () => {
      montadoRef.current = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', aoFocar)
      window.removeEventListener('focus', aoFocar)
    }
  }, [recarregarResumo])

  const valor = useMemo(() => ({
    naoLidas: resumo.naoLidas,
    criticasNaoLidas: resumo.criticasNaoLidas,
    totalAtivas: resumo.totalAtivas,
    versao,
    recarregarResumo,
    listar,
    marcarComoLida,
    marcarTodasComoLidas,
    reavaliar,
  }), [resumo, versao, recarregarResumo, listar, marcarComoLida, marcarTodasComoLidas, reavaliar])

  return (
    <NotificacoesContext.Provider value={valor}>
      {children}
    </NotificacoesContext.Provider>
  )
}
