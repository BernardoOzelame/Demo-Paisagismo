import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, Search, FolderKanban, Filter } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useDebounce } from '@/hooks/useDebounce'
import { formatCurrency, formatDate } from '@/lib/utils'
import api from '@/services/api'
import { STATUS_PROJETO, statusProjeto } from './statusProjeto'

function FilterChip({ active, onClick, children }) {
    return (
        <button
            type="button"
            onClick={onClick}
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
export default function Projetos() {
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()
    const statusInicial = searchParams.get('status') || ''

    const [projetos, setProjetos] = useState([])
    const [total, setTotal] = useState(0)
    const [loading, setLoading] = useState(true)
    const [page, setPage] = useState(1)
    const [busca, setBusca] = useState('')
    const [filtroStatus, setFiltroStatus] = useState(statusInicial)
    const [showFilters, setShowFilters] = useState(Boolean(statusInicial))
    const LIMIT = 30

    const buscaD = useDebounce(busca, 400)

    const carregar = useCallback(async () => {
        setLoading(true)
        try {
            const params = { page, limit: LIMIT }
            if (buscaD) params.busca = buscaD
            if (filtroStatus) params.status = filtroStatus
            const { data } = await api.get('/projetos', { params })
            setProjetos(data.dados ?? [])
            setTotal(data.total ?? 0)
        } catch {
            setProjetos([])
        } finally {
            setLoading(false)
        }
    }, [page, buscaD, filtroStatus])

    useEffect(() => { carregar() }, [carregar])
    useEffect(() => { setPage(1) }, [buscaD, filtroStatus])

    const totalPages = Math.ceil(total / LIMIT)

    return (
        <div className="flex flex-col h-full overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-border" style={{ height: '79px' }}>
                <div>
                    <h1 className="text-lg font-semibold leading-none">Projetos</h1>
                    <p className="text-xs text-muted-foreground mt-1">
                        {total} {total !== 1 ? 'registros' : 'registro'}
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button onClick={() => navigate('/projetos/novo')}>
                        <Plus className="h-4 w-4" />
                        Novo projeto
                    </Button>
                </div>
            </div>

            {/* Filtros */}
            <div className={`flex items-center px-6 py-5 bg-card/50 ${!showFilters ? 'border-b border-border' : ''}`}>
                <div className="relative flex-1 max-w-sm pr-4">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input placeholder="Buscar projeto..." className="pl-9 pr-2 h-8 text-sm" value={busca}
                        onChange={e => setBusca(e.target.value)} />
                </div>

                <button
                    type="button"
                    onClick={() => setShowFilters(v => !v)}
                    className={showFilters
                        ? 'ml-auto flex items-center gap-1.5 rounded-full border border-brand-600 bg-brand-50 px-3 h-8 text-xs text-brand-700 transition-colors'
                        : 'ml-auto flex items-center gap-1.5 rounded-full border border-border bg-background px-3 h-8 text-xs text-muted-foreground hover:border-muted-foreground transition-colors'
                    }
                    title={showFilters ? 'Ocultar filtros' : 'Mostrar filtros'}
                    aria-pressed={showFilters}
                >
                    <Filter className="h-3.5 w-3.5" />
                    Filtros
                </button>
            </div>

            {showFilters && (
                <div className="flex items-center px-6 py-3 pt-2 gap-3 border-b border-border bg-card/50">
                    <span className="text-[12px] text-muted-foreground whitespace-nowrap">Status</span>
                    <FilterChip active={!filtroStatus} onClick={() => setFiltroStatus('')}>Todos</FilterChip>
                    {Object.entries(STATUS_PROJETO).map(([valor, cfg]) => (
                        <FilterChip key={valor} active={filtroStatus === valor} onClick={() => setFiltroStatus(valor)}>
                            {cfg.label}
                        </FilterChip>
                    ))}
                </div>
            )}

            {/* Tabela */}
            <div className="flex-1 min-h-0 overflow-auto px-6 pb-4 mt-4">
                <table className="listing-table w-full table-fixed text-sm border-collapse" style={{ minWidth: '760px' }}>
                    <colgroup>
                        <col style={{ width: '30%' }} />
                        <col style={{ width: '22%' }} />
                        <col style={{ width: '13%' }} />
                        <col style={{ width: '11%' }} />
                        <col style={{ width: '11%' }} />
                        <col style={{ width: '13%' }} />
                    </colgroup>
                    <thead>
                        <tr className="bg-background sticky top-0 z-10" style={{ boxShadow: '0 3px 0 0 hsl(var(--border))' }}>
                            {['Projeto', 'Cliente', 'Status', 'Início', 'Previsão', 'Orçamento'].map((h, i) => (
                                <th key={`${h}-${i}`} className="px-3 py-2.5 text-left text-xs font-medium text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                                    {h}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {loading
                            ? Array(6).fill(0).map((_, i) => (
                                <tr key={i} className="border-b border-border">
                                    {Array(6).fill(0).map((_, j) => (
                                        <td key={j} className="px-3 py-3">
                                            <div className="h-4 rounded bg-muted animate-pulse" />
                                        </td>
                                    ))}
                                </tr>
                            ))
                            : projetos.length === 0
                                ? (
                                    <tr>
                                        <td colSpan={6} className="text-center text-muted-foreground" style={{ paddingTop: '4rem' }}>
                                            <FolderKanban className="h-8 w-8 mx-auto mb-3 opacity-25" />
                                            <p className="text-sm">Nenhum projeto encontrado</p>
                                            {(busca || filtroStatus) && (
                                                <p className="text-xs mt-1">Tente ajustar os filtros</p>
                                            )}
                                        </td>
                                    </tr>
                                )
                                : projetos.map(p => {
                                    const cfg = statusProjeto(p.status)
                                    const outrosClientes = Math.max(0, (p.totalClientes ?? 0) - 1)
                                    const local = [p.cidade, p.uf].filter(Boolean).join('/')

                                    return (
                                        <tr
                                            key={p.id}
                                            onClick={() => navigate(`/projetos/${p.id}`)}
                                            className="border-b border-border hover:bg-accent/40 transition-colors cursor-pointer"
                                        >
                                            <td className="px-3 py-3 overflow-hidden">
                                                <p className="font-medium truncate">{p.nome}</p>
                                                {local && (
                                                    <p className="text-xs text-muted-foreground truncate">{local}</p>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 overflow-hidden">
                                                <p className="text-sm text-muted-foreground truncate">
                                                    {p.clienteNome ?? '—'}
                                                    {outrosClientes > 0 && (
                                                        <span className="ml-1 text-xs text-muted-foreground/80">+{outrosClientes}</span>
                                                    )}
                                                </p>
                                            </td>
                                            <td className="px-3 py-3 overflow-hidden">
                                                <Badge variant={cfg.variant}>{cfg.label}</Badge>
                                            </td>
                                            <td className="px-3 py-3 whitespace-nowrap overflow-hidden text-ellipsis text-muted-foreground">
                                                {formatDate(p.dataInicio)}
                                            </td>
                                            <td className="px-3 py-3 whitespace-nowrap overflow-hidden text-ellipsis text-muted-foreground">
                                                {p.status === 'concluido' && p.dataFim
                                                    ? <span title="Concluído em">{formatDate(p.dataFim)}</span>
                                                    : formatDate(p.dataPrevistaFim)}
                                            </td>
                                            <td className="px-3 py-3 tabular-nums font-medium overflow-hidden text-ellipsis">
                                                {p.orcamento != null ? formatCurrency(p.orcamento) : <span className="text-muted-foreground font-normal">—</span>}
                                            </td>
                                        </tr>
                                    )
                                })
                        }
                    </tbody>
                </table>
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
