import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    Plus, Search, Users, Filter,
    Phone, Mail, Pencil, Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ContextMenu } from '@/components/ui/context-menu'
import { useDebounce } from '@/hooks/useDebounce'
import api from '@/services/api'
import { formatTelefone } from '@/lib/utils'

const AVATAR_COLORS = [
    { bg: 'bg-brand-100', text: 'text-brand-700' },
    { bg: 'bg-purple-100', text: 'text-purple-700' },
    { bg: 'bg-rose-100', text: 'text-rose-700' },
    { bg: 'bg-blue-100', text: 'text-blue-700' },
    { bg: 'bg-amber-100', text: 'text-amber-700' },
    { bg: 'bg-green-100', text: 'text-green-700' },
    { bg: 'bg-cyan-100', text: 'text-cyan-700' },
    { bg: 'bg-indigo-100', text: 'text-indigo-700' },
]

function getColorForId(id) {
    const hash = Number(id) || 0
    return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

function AvatarLetra({ nome, clienteId }) {
    const letra = nome?.charAt(0).toUpperCase() ?? '?'
    const colors = getColorForId(clienteId)
    return (
        <div className={`h-9 w-9 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 ${colors.bg} ${colors.text}`}>
            {letra}
        </div>
    )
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

function RowSkeleton() {
    return (
        <tr className="border-b border-border">
            {[220, 180, 120, 90, 90, 60, 50].map((w, i) => (
                <td key={i} className="px-3 py-3">
                    <div className="h-4 rounded bg-muted animate-pulse" style={{ width: w }} />
                </td>
            ))}
        </tr>
    )
}

export default function Clientes() {
    const navigate = useNavigate()

    const [clientes, setClientes] = useState([])
    const [total, setTotal] = useState(0)
    const [loading, setLoading] = useState(true)
    const [page, setPage] = useState(1)
    const [busca, setBusca] = useState('')
    const [filtroTipo, setFiltroTipo] = useState('')
    const [filtroStatus, setFiltroStatus] = useState('ativo')
    const [showFilters, setShowFilters] = useState(false)
    const [deleteTarget, setDeleteTarget] = useState(null)
    const LIMIT = 15

    const buscaD = useDebounce(busca, 400)

    const carregar = useCallback(async () => {
        setLoading(true)
        try {
            const params = { page, limit: LIMIT }
            if (buscaD) params.busca = buscaD
            if (filtroTipo) params.tipo = filtroTipo
            if (filtroStatus) params.status = filtroStatus

            const { data } = await api.get('/clientes', { params })
            setClientes(data.dados ?? [])
            setTotal(data.total ?? 0)
        } catch {
            setClientes([])
        } finally {
            setLoading(false)
        }
    }, [page, buscaD, filtroTipo, filtroStatus])

    useEffect(() => { carregar() }, [carregar])
    useEffect(() => { setPage(1) }, [buscaD, filtroTipo, filtroStatus])

    const totalPages = Math.ceil(total / LIMIT)

    function pedirExclusao(e, cliente) {
        e?.stopPropagation()
        setDeleteTarget({ id: cliente.id, nome: cliente.nome })
    }

    async function confirmarExclusao() {
        if (!deleteTarget) return
        await api.delete(`/clientes/${deleteTarget.id}`)
        setDeleteTarget(null)
        carregar()
    }

    return (
        <div className="flex flex-col h-full overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-border" style={{ height: '79px' }}>
                <div>
                    <h1 className="text-lg font-semibold leading-none">Clientes</h1>
                    <p className="text-xs text-muted-foreground mt-1">
                        {total > 0 ? `${total} clientes` : 'Nenhum cliente'}
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button onClick={() => navigate('/clientes/novo')}>
                        <Plus className="h-4 w-4" />
                        Novo cliente
                    </Button>
                </div>
            </div>

            {/* Filtros */}
            <div className={`flex items-center px-6 py-5 bg-card/50 ${!showFilters ? 'border-b border-border' : ''}`}>
                <div className="relative flex-1 max-w-sm pr-4">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                        placeholder="Buscar por nome, CPF ou telefone..."
                        className="pl-9 pr-2 h-8 text-sm"
                        value={busca}
                        onChange={e => setBusca(e.target.value)}
                    />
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
                <div className="flex items-center px-6 py-3 pt-2 border-b border-border bg-card/50 gap-3">
                    <div className="flex items-center gap-2 pr-4 border-r border-border">
                        <span className="text-[12px] text-muted-foreground whitespace-nowrap">Tipo</span>
                        {[
                            { value: '', label: 'Todos' },
                            { value: 'fisica', label: 'Pessoa física' },
                            { value: 'juridica', label: 'Pessoa jurídica' },
                        ].map(opt => (
                            <FilterChip
                                key={opt.value || ''}
                                active={filtroTipo === opt.value || (!filtroTipo && opt.value === '')}
                                onClick={() => setFiltroTipo(opt.value)}
                            >
                                {opt.label}
                            </FilterChip>
                        ))}
                    </div>

                    <div className="flex items-center gap-2">
                        <span className="text-[12px] text-muted-foreground whitespace-nowrap">Status</span>
                        {[
                            { value: '', label: 'Todos' },
                            { value: 'ativo', label: 'Ativo' },
                            { value: 'inativo', label: 'Inativo' },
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
                </div>
            )}

            {/* Tabela */}
            <div className="flex-1 min-h-0 overflow-auto px-6 pb-4 mt-4">
                <table className="listing-table w-full table-fixed text-sm border-collapse" style={{ minWidth: '760px' }}>
                    <colgroup>
                        <col style={{ width: '32%' }} />
                        <col style={{ width: '30%' }} />
                        <col style={{ width: '19%' }} />
                        <col style={{ width: '9%' }} />
                        <col style={{ width: '10%' }} />
                        <col style={{ width: '50px' }} />
                    </colgroup>
                    <thead>
                        <tr className="bg-background sticky top-0 z-10" style={{ boxShadow: '0 3px 0 0 hsl(var(--border))' }}>
                            {['Cliente', 'Contato', 'Cidade', 'Tipo', 'Status', ''].map((h, i) => (
                                <th key={`${h}-${i}`} className="px-3 py-2.5 text-left text-xs font-medium text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                                    {h}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {loading
                            ? Array(8).fill(0).map((_, i) => <RowSkeleton key={i} />)
                            : clientes.length === 0
                                ? (
                                    <tr>
                                        <td colSpan={6} className="text-center text-muted-foreground" style={{ paddingTop: '4rem' }}>
                                            <Users className="h-8 w-8 mx-auto mb-3 opacity-25" />
                                            <p className="text-sm">Nenhum cliente encontrado</p>
                                            {(busca || filtroStatus || filtroTipo) && (
                                                <p className="text-xs mt-1">Tente ajustar os filtros</p>
                                            )}
                                        </td>
                                    </tr>
                                )
                                : clientes.map(c => (
                                    <tr
                                        key={c.id}
                                        onClick={() => navigate(`/clientes/${c.id}`)}
                                        className="border-b border-border hover:bg-accent/50 cursor-pointer transition-colors"
                                    >
                                        <td className="px-3 py-3 overflow-hidden">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <AvatarLetra nome={c.nome} clienteId={c.id} />
                                                <div className="min-w-0">
                                                    <p className="font-medium truncate">{c.nome}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-3 py-3 text-xs text-muted-foreground overflow-hidden">
                                            <div className="space-y-0.5">
                                                {c.telefone && (
                                                    <p className="flex items-center gap-1 truncate">
                                                        <Phone className="h-3 w-3" />{formatTelefone(c.telefone)}
                                                    </p>
                                                )}
                                                {c.email && (
                                                    <p className="flex items-center gap-1 truncate">
                                                        <Mail className="h-3 w-3" />{c.email}
                                                    </p>
                                                )}
                                                {!c.telefone && !c.email && '—'}
                                            </div>
                                        </td>
                                        <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                                            {c.cidade ? `${c.cidade}/${c.uf ?? ''}` : '—'}
                                        </td>
                                        <td className="px-3 py-3 overflow-hidden whitespace-nowrap">
                                            <Badge variant={c.tipo === 'juridica' ? 'secondary' : 'default'} className="whitespace-nowrap">
                                                {c.tipo === 'juridica' ? 'PJ' : 'PF'}
                                            </Badge>
                                        </td>
                                        <td className="px-3 py-3 overflow-hidden whitespace-nowrap">
                                            <Badge variant={c.status === 'ativo' ? 'default' : 'secondary'} className="whitespace-nowrap">
                                                {c.status === 'ativo' ? 'Ativo' : 'Inativo'}
                                            </Badge>
                                        </td>
                                        <td className="px-1 py-3 text-right whitespace-nowrap overflow-hidden">
                                            <ContextMenu
                                                sections={[
                                                    {
                                                        title: 'Ações',
                                                        items: [
                                                            { label: 'Editar', icon: Pencil, onSelect: () => navigate(`/clientes/${c.id}/editar`) },
                                                            { label: 'Excluir', icon: Trash2, variant: 'destructive', onSelect: () => pedirExclusao(null, c) },
                                                        ],
                                                    },
                                                ]}
                                            />
                                        </td>
                                    </tr>
                                ))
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

            {/* Dialog de exclusão */}
            <ConfirmDialog
                open={!!deleteTarget}
                title="Excluir cliente?"
                description={
                    <>
                        O cliente <strong>{deleteTarget?.nome}</strong> será marcado como excluído
                        e não aparecerá mais nas listagens.
                    </>
                }
                confirmLabel="Excluir"
                variant="destructive"
                onConfirm={confirmarExclusao}
                onClose={() => setDeleteTarget(null)}
            />
        </div>
    )
}