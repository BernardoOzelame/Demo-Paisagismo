import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import api from '@/services/api'
import { NotificacoesContext } from './notificacoes-context'

const INTERVALO_POLL = 60_000

const RESUMO_VAZIO = { naoLidas: 0, criticasNaoLidas: 0, totalAtivas: 0 }

const temToken = () => Boolean(localStorage.getItem('token'))

export function NotificacoesProvider({ children }) {
  const [resumo, setResumo] = useState(RESUMO_VAZIO)
  const [versao, setVersao] = useState(0)

  const emAndamentoRef = useRef(false)
  const sequenciaRef = useRef(0)
  const montadoRef = useRef(true)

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

  const reavaliar = useCallback(async () => {
    try {
      const { data } = await api.post('/notificacoes/reavaliar')
      return data
    } finally {
      setVersao(v => v + 1)
      recarregarResumo()
    }
  }, [recarregarResumo])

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
