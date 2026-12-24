import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Check, CheckCheck, RefreshCw, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { SEVERIDADE, TIPOS, tempoRelativo, dataHora } from '@/lib/notificacoes'
import { useNotificacoes } from '@/hooks/useNotificacoes'

const LIMIT = 20

const FILTROS_STATUS = [
    { value: 'ativa', label: 'Ativas' },
    { value: 'resolvida', label: 'Resolvidas' },
    { value: 'todas', label: 'Todas' },
]

const FILTROS_LEITURA = [
    { value: '', label: 'Todas' },
    { value: 'false', label: 'Não lidas' },
]

function FilterChip({ active, onClick, children }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={active}
            className={`h-7 px-3 rounded-full border text-xs transition-colors whitespace-nowrap ${active
                ? 'border-brand-600 bg-brand-50 text-brand-700 font-medium'
                : 'border-border bg-background text-muted-foreground hover:border-border/80 hover:text-foreground'
                }`}
        >
            {children}
        </button>
    )
}

// ─── Componente principal ─────────────────────────────────────
export default function Notificacoes() {
    const navigate = useNavigate()
    const toast = useToast()
    const {
        naoLidas, versao, listar, marcarComoLida, marcarTodasComoLidas, reavaliar,
    } = useNotificacoes()

    const [itens, setItens] = useState([])
    const [total, setTotal] = useState(0)
    const [loading, setLoading] = useState(true)
    const [page, setPage] = useState(1)
    const [filtroStatus, setFiltroStatus] = useState('ativa')
    const [filtroLeitura, setFiltroLeitura] = useState('')
    const [reavaliando, setReavaliando] = useState(false)

    const carregar = useCallback(async ({ silencioso = false } = {}) => {
        if (!silencioso) setLoading(true)
        try {
            const data = await listar({ status: filtroStatus, lida: filtroLeitura, page, limit: LIMIT })
            setItens(data.dados)
            setTotal(data.total)
        } catch {
            if (!silencioso) setItens([])
        } finally {
            setLoading(false)
        }
    }, [listar, filtroStatus, filtroLeitura, page])

    useEffect(() => { carregar() }, [carregar])
    useEffect(() => { setPage(1) }, [filtroStatus, filtroLeitura])
    // Mudanças feitas pelo sino (ou por esta página) recarregam a lista sem piscar
    const carregarRef = useRef(carregar)
    useEffect(() => { carregarRef.current = carregar }, [carregar])
    useEffect(() => {
        if (versao > 0) carregarRef.current({ silencioso: true })
    }, [versao])

    function abrir(n) {
        if (!n.lida) marcarLida(n)
        if (n.link) navigate(n.link)
    }

    function marcarLida(n) {
        setItens(prev => prev.map(x => (x.id === n.id ? { ...x, lida: true } : x)))
        marcarComoLida(n).catch(() => {
            toast({ title: 'Não foi possível marcar como lida', variant: 'destructive' })
        })
    }

    async function marcarTodas() {
        try {
            const res = await marcarTodasComoLidas()
            const qtd = Number(res?.marcadas ?? 0)
            toast({ title: qtd ? `${qtd} notificaç${qtd > 1 ? 'ões marcadas' : 'ão marcada'} como lida${qtd > 1 ? 's' : ''}` : 'Nada a marcar' })
        } catch {
            toast({ title: 'Não foi possível marcar as notificações', variant: 'destructive' })
        }
    }

    async function reavaliarAgora() {
        setReavaliando(true)
        try {
            const r = await reavaliar()
            const partes = []
            if (r?.criadas) partes.push(`${r.criadas} nova${r.criadas > 1 ? 's' : ''}`)
            if (r?.atualizadas) partes.push(`${r.atualizadas} atualizada${r.atualizadas > 1 ? 's' : ''}`)
            if (r?.resolvidas) partes.push(`${r.resolvidas} resolvida${r.resolvidas > 1 ? 's' : ''}`)
            toast({
                title: 'Notificações reavaliadas',
                description: partes.length ? partes.join(' · ') : 'Nenhuma alteração',
            })
            // Lista e contador recarregam sozinhos: o contexto avisa via `versao`
        } catch {
            toast({ title: 'Não foi possível reavaliar', variant: 'destructive' })
        } finally {
            setReavaliando(false)
        }
    }

    const totalPages = Math.ceil(total / LIMIT)
    const filtrado = filtroStatus !== 'ativa' || filtroLeitura !== ''

    return (
        <div className="flex flex-col h-full overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-border" style={{ height: '79px' }}>
                <div>
                    <h1 className="text-lg font-semibold leading-none">Notificações</h1>
                    <p className="text-xs text-muted-foreground mt-1">
                        {total} {total !== 1 ? 'registros' : 'registro'}
                        {naoLidas > 0 && <> · {naoLidas} não lida{naoLidas > 1 ? 's' : ''}</>}
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={marcarTodas} disabled={naoLidas === 0}>
                        <CheckCheck className="h-4 w-4" />
                        <span className="hidden sm:inline">Marcar todas como lidas</span>
                    </Button>
                    <Button onClick={reavaliarAgora} disabled={reavaliando}>
                        <RefreshCw className={cn('h-4 w-4', reavaliando && 'animate-spin')} />
                        <span className="hidden sm:inline">Reavaliar agora</span>
                    </Button>
                </div>
            </div>

            {/* Filtros */}
            <div className="flex flex-col border-b border-border bg-card/50 py-2">
                <div className="flex items-center px-6 py-2 gap-3 overflow-x-auto">
                    <span className="text-[12px] text-muted-foreground whitespace-nowrap w-14">Status</span>
                    {FILTROS_STATUS.map(opt => (
                        <FilterChip key={opt.value} active={filtroStatus === opt.value} onClick={() => setFiltroStatus(opt.value)}>
                            {opt.label}
                        </FilterChip>
                    ))}
                </div>
                <div className="flex items-center px-6 py-2 gap-3 overflow-x-auto">
                    <span className="text-[12px] text-muted-foreground whitespace-nowrap w-14">Leitura</span>
                    {FILTROS_LEITURA.map(opt => (
                        <FilterChip key={opt.value || 'todas'} active={filtroLeitura === opt.value} onClick={() => setFiltroLeitura(opt.value)}>
                            {opt.label}
                        </FilterChip>
                    ))}
                </div>
            </div>

            {/* Lista */}
            <div className="flex-1 min-h-0 overflow-auto px-6 pb-4 mt-4">
                {loading ? (
                    <div className="space-y-2">
                        {Array(6).fill(0).map((_, i) => (
                            <div key={i} className="h-16 rounded-xl bg-muted animate-pulse" />
                        ))}
                    </div>
                ) : itens.length === 0 ? (
                    <div className="text-center text-muted-foreground" style={{ paddingTop: '4rem' }}>
                        <Bell className="h-8 w-8 mx-auto mb-3 opacity-25" />
                        <p className="text-sm">Nenhuma notificação encontrada</p>
                        {filtrado && <p className="text-xs mt-1">Tente ajustar os filtros</p>}
                    </div>
                ) : (
                    <ul className="rounded-xl border border-border bg-card overflow-hidden">
                        {itens.map(n => {
                            const cfg = SEVERIDADE[n.severidade] ?? SEVERIDADE.info
                            const Icone = cfg.icon
                            const resolvida = n.status === 'resolvida'
                            return (
                                <li
                                    key={n.id}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => abrir(n)}
                                    onKeyDown={e => {
                                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(n) }
                                    }}
                                    className={cn(
                                        'group flex gap-3 px-4 py-3 border-b border-border last:border-b-0',
                                        'cursor-pointer transition-colors hover:bg-accent/40 focus:outline-none focus-visible:bg-accent/60',
                                        !n.lida && 'bg-brand-50/40'
                                    )}
                                >
                                    <div className={cn('h-8 w-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5', cfg.bg)}>
                                        <Icone className={cn('h-4 w-4', cfg.cor)} aria-label={cfg.label} />
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <p className={cn('text-sm leading-snug', !n.lida ? 'font-medium' : 'text-foreground/80')}>
                                                {n.titulo}
                                            </p>
                                            <Badge variant={cfg.variant}>{cfg.label}</Badge>
                                            {resolvida && <Badge variant="success">Resolvida</Badge>}
                                        </div>
                                        {n.mensagem && (
                                            <p className="text-xs text-muted-foreground mt-0.5">{n.mensagem}</p>
                                        )}
                                        <p className="text-[11px] text-muted-foreground/70 mt-1">
                                            {TIPOS[n.tipo] ?? n.tipo}
                                            {' · '}
                                            <span title={dataHora(n.created_at)}>{tempoRelativo(n.created_at)}</span>
                                            {resolvida && n.resolvida_em && <> · resolvida {tempoRelativo(n.resolvida_em)}</>}
                                            {n.lida && ' · lida'}
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                        {!n.lida && (
                                            <>
                                                <span className="h-1.5 w-1.5 rounded-full bg-brand-600 mr-0.5" aria-hidden="true" />
                                                <button
                                                    type="button"
                                                    title="Marcar como lida"
                                                    aria-label="Marcar como lida"
                                                    onClick={e => { e.stopPropagation(); marcarLida(n) }}
                                                    onKeyDown={e => e.stopPropagation()}
                                                    className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground/70 hover:text-foreground hover:bg-accent transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                                >
                                                    <Check className="h-3.5 w-3.5" />
                                                </button>
                                            </>
                                        )}
                                        {n.link && <ChevronRight className="h-4 w-4 text-muted-foreground/50" aria-hidden="true" />}
                                    </div>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </div>

            {/* Paginação */}
            {totalPages > 1 && (
                <div className="flex items-center justify-between px-6 py-3 border-t border-border">
                    <p className="text-xs text-muted-foreground">
                        Página {page} de {totalPages} · {total} registros
                    </p>
                    <div className="flex items-center gap-1.5">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={page <= 1}
                            onClick={() => setPage(p => p - 1)}
                        >
                            Anterior
                        </Button>
                        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                            const p = Math.max(1, Math.min(page - 2, totalPages - 4)) + i
                            return (
                                <Button
                                    key={p}
                                    variant={p === page ? 'default' : 'outline'}
                                    size="sm"
                                    className="w-8 px-0"
                                    onClick={() => setPage(p)}
                                >
                                    {p}
                                </Button>
                            )
                        })}
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={page >= totalPages}
                            onClick={() => setPage(p => p + 1)}
                        >
                            Próxima
                        </Button>
                    </div>
                </div>
            )}
        </div>
    )
}
