import { useState, useRef, useEffect, useCallback, useId } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, Check, CheckCheck, Inbox, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SEVERIDADE, tempoRelativo, dataHora } from '@/lib/notificacoes'
import { useNotificacoes } from '@/hooks/useNotificacoes'

// Quantas notificações o painel mostra (as mais recentes, só ativas)
const LIMITE_PAINEL = 10

// ─── Item da lista ────────────────────────────────────────────
function ItemNotificacao({ notificacao, onAbrir, onMarcarLida }) {
  const config = SEVERIDADE[notificacao.severidade] ?? SEVERIDADE.info
  const Icone = config.icon

  return (
    <li
      role="button"
      tabIndex={0}
      onClick={() => onAbrir(notificacao)}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAbrir(notificacao) }
      }}
      className={cn(
        'group relative flex gap-3 px-4 py-3 border-b border-border last:border-b-0',
        'cursor-pointer transition-colors hover:bg-accent/50 focus:outline-none focus-visible:bg-accent/60',
        !notificacao.lida && 'bg-brand-50/40'
      )}
    >
      <div className={cn('h-7 w-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5', config.bg)}>
        <Icone className={cn('h-3.5 w-3.5', config.cor)} aria-label={config.label} />
      </div>

      <div className="flex-1 min-w-0">
        <p className={cn('text-sm leading-snug', !notificacao.lida ? 'font-medium' : 'text-foreground/80')}>
          {notificacao.titulo}
        </p>
        {notificacao.mensagem && (
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
            {notificacao.mensagem}
          </p>
        )}
        <p className="text-[11px] text-muted-foreground/70 mt-1" title={dataHora(notificacao.created_at)}>
          {tempoRelativo(notificacao.created_at)}
          {notificacao.lida && ' · lida'}
        </p>
      </div>

      <div className="flex items-start gap-0.5 shrink-0">
        {!notificacao.lida && (
          <>
            <span className="h-1.5 w-1.5 rounded-full bg-brand-600 mt-2.5 mr-0.5" aria-hidden="true" />
            <button
              type="button"
              title="Marcar como lida"
              aria-label="Marcar como lida"
              onClick={e => { e.stopPropagation(); onMarcarLida(notificacao) }}
              onKeyDown={e => e.stopPropagation()}
              className={cn(
                'h-6 w-6 rounded-md flex items-center justify-center shrink-0',
                'text-muted-foreground/70 hover:text-foreground hover:bg-accent',
                'transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ring'
              )}
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    </li>
  )
}

// ─── Sino ─────────────────────────────────────────────────────
/**
 * Sino de notificações com contador e painel das mais recentes.
 * Precisa estar dentro do NotificacoesProvider (montado no AppLayout).
 *
 * @param {'left'|'right'} [props.alinhamento] lado em que o painel abre
 */
export default function SinoNotificacoes({ alinhamento = 'left', className }) {
  const [aberto, setAberto] = useState(false)
  const [itens, setItens] = useState([])
  const [carregando, setCarregando] = useState(false)
  const containerRef = useRef(null)
  const botaoRef = useRef(null)
  const painelId = useId()
  const navigate = useNavigate()

  const {
    naoLidas, criticasNaoLidas, versao,
    listar, marcarComoLida, marcarTodasComoLidas,
  } = useNotificacoes()

  const carregarItens = useCallback(async () => {
    setCarregando(true)
    try {
      const { dados } = await listar({ status: 'ativa', page: 1, limit: LIMITE_PAINEL })
      setItens(dados)
    } catch {
      // mantém o que já estava na tela
    } finally {
      setCarregando(false)
    }
  }, [listar])

  // Busca ao abrir e sempre que algo mudar (marcar lida, reavaliar...)
  useEffect(() => {
    if (aberto) carregarItens()
  }, [aberto, versao, carregarItens])

  // Fecha ao clicar fora / apertar Esc
  useEffect(() => {
    if (!aberto) return
    const aoClicarFora = e => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setAberto(false)
    }
    const aoTeclar = e => {
      if (e.key === 'Escape') {
        setAberto(false)
        botaoRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', aoClicarFora)
    document.addEventListener('keydown', aoTeclar)
    return () => {
      document.removeEventListener('mousedown', aoClicarFora)
      document.removeEventListener('keydown', aoTeclar)
    }
  }, [aberto])

  function marcarItemLocal(id) {
    setItens(prev => prev.map(n => (n.id === id ? { ...n, lida: true } : n)))
  }

  function marcarLida(notificacao) {
    marcarItemLocal(notificacao.id)
    marcarComoLida(notificacao).catch(() => { /* o recarregamento corrige */ })
  }

  function abrirNotificacao(notificacao) {
    if (!notificacao.lida) marcarLida(notificacao)
    if (notificacao.link) {
      setAberto(false)
      navigate(notificacao.link)
    }
  }

  function marcarTodas() {
    setItens(prev => prev.map(n => ({ ...n, lida: true })))
    marcarTodasComoLidas().catch(() => { /* o recarregamento corrige */ })
  }

  const contador = naoLidas > 99 ? '99+' : naoLidas

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <button
        ref={botaoRef}
        type="button"
        onClick={() => setAberto(a => !a)}
        title="Notificações"
        aria-label={`Notificações${naoLidas ? ` (${naoLidas} não lida${naoLidas > 1 ? 's' : ''})` : ''}`}
        aria-haspopup="true"
        aria-expanded={aberto}
        aria-controls={aberto ? painelId : undefined}
        className={cn(
          'relative h-8 w-8 rounded-lg flex items-center justify-center transition-colors',
          'text-muted-foreground hover:text-foreground hover:bg-accent',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          aberto && 'bg-accent text-foreground'
        )}
      >
        <Bell className="h-4 w-4" />
        {naoLidas > 0 && (
          <span
            aria-hidden="true"
            className={cn(
              'absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full',
              'text-white text-[10px] font-semibold leading-4 text-center',
              criticasNaoLidas > 0 ? 'bg-red-500' : 'bg-brand-600'
            )}
          >
            {contador}
          </span>
        )}
      </button>

      {aberto && (
        <div
          id={painelId}
          role="dialog"
          aria-label="Notificações"
          className={cn(
            'absolute top-full mt-2 z-50 w-[380px] max-w-[calc(100vw-2rem)]',
            'rounded-xl border border-border bg-card shadow-xl overflow-hidden',
            alinhamento === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {/* Cabeçalho */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <div>
              <p className="text-sm font-semibold leading-none">Notificações</p>
              <p className="text-[11px] text-muted-foreground mt-1">
                {naoLidas > 0 ? `${naoLidas} não lida${naoLidas > 1 ? 's' : ''}` : 'Tudo em dia'}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {carregando && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
              {naoLidas > 0 && (
                <button
                  type="button"
                  onClick={marcarTodas}
                  className="flex items-center gap-1 h-7 px-2 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Marcar todas como lidas
                </button>
              )}
            </div>
          </div>

          {/* Lista */}
          <div className="max-h-[420px] overflow-y-auto">
            {itens.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 px-4 text-center">
                {carregando ? (
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                ) : (
                  <>
                    <div className="h-10 w-10 rounded-full bg-secondary flex items-center justify-center">
                      <Inbox className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <p className="text-sm font-medium">Nenhuma notificação</p>
                    <p className="text-xs text-muted-foreground">
                      Vencimentos e alertas de estoque aparecem aqui.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <ul>
                {itens.map(n => (
                  <ItemNotificacao
                    key={n.id}
                    notificacao={n}
                    onAbrir={abrirNotificacao}
                    onMarcarLida={marcarLida}
                  />
                ))}
              </ul>
            )}
          </div>

          {/* Rodapé */}
          <div className="border-t border-border px-4 py-2.5 text-center">
            <Link
              to="/notificacoes"
              onClick={() => setAberto(false)}
              className="text-xs font-medium text-brand-600 hover:underline underline-offset-2"
            >
              Ver todas
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
