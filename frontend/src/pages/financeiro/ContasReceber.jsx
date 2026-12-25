import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
    Plus, Search, ArrowDownCircle, Filter,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { DatePicker } from '@/components/ui/date-picker'
import { useDebounce } from '@/hooks/useDebounce'
import { formatCurrency, formatDate, diasAte } from '@/lib/utils'
import api from '@/services/api'

// ─── Config de status ─────────────────────────────────────────
const STS = {
    pendente: { label: 'Pendente', variant: 'secondary' },
    parcial: { label: 'Parcial', variant: 'warning' },
    atrasado: { label: 'Atrasado', variant: 'destructive' },
    recebido: { label: 'Recebido', variant: 'default' },
    cancelado: { label: 'Cancelado', variant: 'destructive' },
}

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
export default function ContasReceber() {
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()
    const statusInicial = searchParams.get('status') || ''
    // Os cards do dashboard abrem a lista com o mesmo filtro que contam
    const dataInicioInicial = searchParams.get('dataInicio') || ''
    const dataFimInicial = searchParams.get('dataFim') || ''

    const [contas, setContas] = useState([])
    const [total, setTotal] = useState(0)
    const [loading, setLoading] = useState(true)
    const [page, setPage] = useState(1)
    const [busca, setBusca] = useState('')
    const [filtroStatus, setFiltroStatus] = useState(statusInicial)
    const [dataInicio, setDataInicio] = useState(dataInicioInicial)
    const [dataFim, setDataFim] = useState(dataFimInicial)
    const [showFilters, setShowFilters] = useState(Boolean(statusInicial || dataInicioInicial || dataFimInicial))
    const [totalEmAberto, setTotalEmAberto] = useState(0)
    const LIMIT = 30

    const buscaD = useDebounce(busca, 400)

    const carregar = useCallback(async () => {
        setLoading(true)
        try {
            const params = { page, limit: LIMIT }
            if (buscaD) params.busca = buscaD
            if (filtroStatus) params.status = filtroStatus
            if (dataInicio) params.dataInicio = dataInicio
            if (dataFim) params.dataFim = dataFim
            const { data } = await api.get('/contas-receber', { params })
            setContas(data.dados ?? [])
            setTotal(data.total ?? 0)
            setTotalEmAberto(data.totalEmAberto ?? 0)
        } catch {
            setContas([])
        } finally {
            setLoading(false)
        }
    }, [page, buscaD, filtroStatus, dataInicio, dataFim])

    useEffect(() => { carregar() }, [carregar])
    useEffect(() => { setPage(1) }, [buscaD, filtroStatus, dataInicio, dataFim])

    function limparFiltroData() {
        setDataInicio('')
        setDataFim('')
    }

    const totalPages = Math.ceil(total / LIMIT)

    return (
        <div className="flex flex-col h-full overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-border" style={{ height: '79px' }}>
                <div>
                    <h1 className="text-lg font-semibold leading-none">Contas a receber</h1>
                    <p className="text-xs text-muted-foreground mt-1">
                        {total} {total !== 1 ? 'registros' : 'registro'}
                        {totalEmAberto > 0 && <> · {formatCurrency(totalEmAberto)} em aberto</>}
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button onClick={() => navigate('/contas-receber/novo')}>
                        <Plus className="h-4 w-4" />
                        Nova conta
                    </Button>
                </div>
            </div>

            {/* Filtros */}
            <div className={`flex items-center px-6 py-5 bg-card/50 ${!showFilters ? 'border-b border-border' : ''}`}>
                <div className="relative flex-1 max-w-sm pr-4">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input placeholder="Buscar por descrição, cliente ou categoria..." className="pl-9 pr-2 h-8 text-sm" value={busca}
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
                <div className="flex flex-col border-b border-border bg-card/50">
                    <div className="flex items-center px-6 py-3 pt-2 gap-3">
                        <span className="text-[12px] text-muted-foreground whitespace-nowrap">Status</span>
                        {[
                            { value: '', label: 'Todos' },
                            { value: 'emAberto', label: 'Em aberto' },
                            { value: 'pendente', label: 'Pendente' },
                            { value: 'parcial', label: 'Parcial' },
                            { value: 'atrasado', label: 'Atrasado' },
                            { value: 'recebido', label: 'Recebido' },
                            { value: 'cancelado', label: 'Cancelado' },
                        ].map(opt => (
                            <FilterChip
                                key={opt.value || ''}
                                active={filtroStatus === opt.value || (!filtroStatus && opt.value === '')}
                                onClick={() => setFiltroStatus(opt.value)}
                            >
                                {opt.label}
                            </FilterChip>
                        ))}
                    </div>

                    <div className="flex items-center px-6 py-3 pt-0 pb-3 gap-2">
                        <span className="text-[12px] text-muted-foreground whitespace-nowrap">Vencimento</span>
                        <DatePicker
                            value={dataInicio}
                            onChange={setDataInicio}
                            placeholder="De"
                            maxDate={dataFim ? new Date(dataFim + 'T00:00:00') : undefined}
                            className="h-7 w-32 pl-8 pr-3 rounded-full border text-xs transition-colors border-brand-600 bg-brand-50 text-brand-700 placeholder:text-brand-700"
                            classNameIcon="text-brand-700"
                        />
                        <span className="text-xs text-brand-600">até</span>
                        <DatePicker
                            value={dataFim}
                            onChange={setDataFim}
                            placeholder="Até"
                            minDate={dataInicio ? new Date(dataInicio + 'T00:00:00') : undefined}
                            className="h-7 w-32 pl-8 pr-3 rounded-full border text-xs transition-colors border-brand-600 bg-brand-50 text-brand-700 placeholder:text-brand-700"
                            classNameIcon="text-brand-700"
                        />
                        {(dataInicio || dataFim) && (
                            <button
                                type="button"
                                onClick={limparFiltroData}
                                className="text-xs text-muted-foreground hover:text-brand-700 hover:underline underline-offset-2"
                            >
                                Limpar
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Tabela */}
            <div className="flex-1 min-h-0 overflow-auto px-6 pb-4 mt-4">
                <table className="listing-table w-full table-fixed text-sm border-collapse" style={{ minWidth: '760px' }}>
                    <colgroup>
                        <col style={{ width: '32%' }} />
                        <col style={{ width: '20%' }} />
                        <col style={{ width: '13%' }} />
                        <col style={{ width: '13%' }} />
                        <col style={{ width: '12%' }} />
                        <col style={{ width: '10%' }} />
                    </colgroup>
                    <thead>
                        <tr className="bg-background sticky top-0 z-10" style={{ boxShadow: '0 3px 0 0 hsl(var(--border))' }}>
                            {['Descrição', 'Cliente', 'Vencimento', 'Valor', 'Saldo', 'Status'].map((h, i) => (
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
                            : contas.length === 0
                                ? (
                                    <tr>
                                        <td colSpan={6} className="text-center text-muted-foreground" style={{ paddingTop: '4rem' }}>
                                            <ArrowDownCircle className="h-8 w-8 mx-auto mb-3 opacity-25" />
                                            <p className="text-sm">Nenhuma conta encontrada</p>
                                            {(busca || filtroStatus || dataInicio || dataFim) && (
                                                <p className="text-xs mt-1">Tente ajustar os filtros</p>
                                            )}
                                        </td>
                                    </tr>
                                )
                                : contas.map(c => {
                                    const cfg = STS[c.status] ?? STS.pendente
                                    const diasVenc = diasAte(c.dataVencimento)

                                    return (
                                        <tr
                                            key={c.id}
                                            onClick={() => navigate(`/contas-receber/${c.id}`)}
                                            className="border-b border-border hover:bg-accent/40 transition-colors cursor-pointer"
                                        >
                                            <td className="px-3 py-3 overflow-hidden">
                                                <p className="font-medium truncate">{c.descricao}</p>
                                                {c.observacao && (
                                                    <p className="text-xs text-muted-foreground truncate">{c.observacao}</p>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 overflow-hidden">
                                                <p className="text-sm text-muted-foreground truncate">{c.clienteNome ?? '—'}</p>
                                                {c.projetoNome && (
                                                    <p className="text-xs text-muted-foreground/80 truncate" title="Projeto">{c.projetoNome}</p>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 whitespace-nowrap overflow-hidden text-ellipsis">
                                                <p className={`text-sm ${c.status === 'atrasado' ? 'text-red-600 font-medium' : 'text-muted-foreground'}`}>
                                                    {formatDate(c.dataVencimento)}
                                                </p>
                                                {(c.status === 'pendente' || c.status === 'parcial') && diasVenc !== null && diasVenc <= 7 && diasVenc > 0 && (
                                                    <p className="text-xs text-amber-600">Vence em {diasVenc}d</p>
                                                )}
                                                {c.status === 'atrasado' && diasVenc !== null && (
                                                    <p className="text-xs text-red-500">{Math.abs(diasVenc)}d em atraso</p>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 tabular-nums font-medium overflow-hidden text-ellipsis">
                                                {formatCurrency(c.valor)}
                                            </td>
                                            <td className="px-3 py-3 tabular-nums overflow-hidden text-ellipsis">
                                                {c.status === 'cancelado'
                                                    ? <span className="text-muted-foreground">—</span>
                                                    : <span className={c.saldo > 0 ? '' : 'text-muted-foreground'}>{formatCurrency(c.saldo)}</span>}
                                            </td>
                                            <td className="px-3 py-3 overflow-hidden">
                                                <Badge variant={cfg.variant} className="gap-1">
                                                    {cfg.label}
                                                </Badge>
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