import { Fragment, useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Tag, Plus, Search, FolderTree, ChevronDown, Filter, Trash2, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ContextMenu } from '@/components/ui/context-menu'
import { useDebounce } from '@/hooks/useDebounce'
import { formatNumber, formatDate } from '@/lib/utils'
import api from '@/services/api'
import { useToast } from '@/components/ui/toast'

const STATUS_CFG = {
  ativo: { label: 'Ativa', variant: 'default' },
  inativo: { label: 'Inativa', variant: 'destructive' },
}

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

function CategoriaIcon({ categoriaId }) {
  const colors = getColorForId(categoriaId)
  return (
    <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${colors.bg} ${colors.text}`}>
      <Tag className="h-4 w-4" />
    </div>
  )
}

function RowSkeleton() {
  return (
    <tr className="border-b border-border">
      {[220, 140, 100, 100, 90, 50, 50].map((w, i) => (
        <td key={i} className="px-3 py-3">
          <div className="h-4 rounded bg-muted animate-pulse" style={{ width: w }} />
        </td>
      ))}
    </tr>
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

export default function Categorias() {
  const navigate = useNavigate()
  const toast = useToast()

  const [categorias, setCategorias] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState('ativo')
  const [showFilters, setShowFilters] = useState(false)
  const [expandedParents, setExpandedParents] = useState({})
  const [deleteTarget, setDeleteTarget] = useState(null)
  const LIMIT = 15
  const buscaD = useDebounce(busca, 400)

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, limit: LIMIT }
      if (buscaD) params.busca = buscaD
      params.status = filtroStatus || 'null'
      const { data } = await api.get('/categorias', { params })
      setCategorias(data.dados ?? [])
      setTotal(data.total ?? 0)
    } catch {
      setCategorias([])
    } finally {
      setLoading(false)
    }
  }, [page, buscaD, filtroStatus])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => { setPage(1) }, [buscaD, filtroStatus])

  const hierarquia = useMemo(() => {
    const filhosPorPai = new Map()
    const idsPresentes = new Set(categorias.map(c => Number(c.id)))
    categorias.forEach(cat => {
      if (cat.idPai !== null && cat.idPai !== undefined) {
        const idPai = Number(cat.idPai)
        if (!idsPresentes.has(idPai)) return
        if (!filhosPorPai.has(idPai)) filhosPorPai.set(idPai, [])
        filhosPorPai.get(idPai).push(cat)
      }
    })

    const paisOuIndependentes = categorias
      .filter(cat =>
        cat.idPai === null ||
        cat.idPai === undefined ||
        !idsPresentes.has(Number(cat.idPai))
      )
      .sort((a, b) => String(a.nome ?? '').localeCompare(String(b.nome ?? '')))

    filhosPorPai.forEach(lista => {
      lista.sort((a, b) => String(a.nome ?? '').localeCompare(String(b.nome ?? '')))
    })

    return { paisOuIndependentes, filhosPorPai }
  }, [categorias])

  const totalPages = Math.ceil(total / LIMIT)

  function pedirExclusao(e, categoria) {
    e?.stopPropagation()
    setDeleteTarget({ id: categoria.id, nome: categoria.nome })
  }

  async function confirmarExclusao() {
    if (!deleteTarget) return
    try {
      await api.delete(`/categorias/${deleteTarget.id}`)
      toast({ title: 'Categoria excluída.' })
      setDeleteTarget(null)
      carregar()
    } catch (err) {
      toast({
        title: 'Não foi possível excluir',
        description: err.response?.data?.erro || 'Tente novamente.',
        variant: 'destructive',
      })
      setDeleteTarget(null)
    }
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between px-6 py-5 border-b border-border" style={{ height: '79px' }}>
        <div>
          <h1 className="text-lg font-semibold leading-none">Categorias</h1>
          <p className="text-xs text-muted-foreground mt-1">
            {total > 0 ? `${total} categorias` : 'Nenhuma categoria'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => navigate('/categorias/novo')}>
            <Plus className="h-4 w-4" />
            Nova categoria
          </Button>
        </div>
      </div>

      <div className={`flex items-center px-6 py-5 bg-card/50 ${!showFilters ? 'border-b border-border' : ''}`}>
        <div className="relative flex-1 max-w-sm pr-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Buscar categoria..."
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
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-muted-foreground whitespace-nowrap">Status</span>
            {[
              { value: '', label: 'Todos' },
              { value: 'ativo', label: 'Ativa' },
              { value: 'inativo', label: 'Inativa' },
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

      <div className="flex-1 min-h-0 overflow-auto px-6 pb-4 mt-4">
        <table className="listing-table w-full table-fixed text-sm border-collapse" style={{ minWidth: '760px' }}>
          <colgroup>
            <col style={{ width: '28%' }} />
            <col style={{ width: '20%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '50px' }} />
            <col style={{ width: '50px' }} />
          </colgroup>
          <thead>
            <tr className="bg-background sticky top-0 z-10" style={{ boxShadow: '0 3px 0 0 hsl(var(--border))' }}>
              {['Categoria', 'Pai', 'Subcategorias', 'Produtos', 'Criada em', 'Status', '', ''].map((h, i) => (
                <th key={`${h}-${i}`} className="px-3 py-2.5 text-left text-xs font-medium text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array(8).fill(0).map((_, i) => <RowSkeleton key={i} />)
              : categorias.length === 0
                ? (
                  <tr>
                    <td colSpan={8} className="text-center text-muted-foreground" style={{ paddingTop: '4rem' }}>
                      <FolderTree className="h-8 w-8 mx-auto mb-3 opacity-25" />
                      <p className="text-sm">Nenhuma categoria encontrada</p>
                      {(busca || filtroStatus) && (
                        <p className="text-xs mt-1">Tente ajustar os filtros</p>
                      )}
                    </td>
                  </tr>
                )
                : hierarquia.paisOuIndependentes.map(categoria => {
                  const filhas = hierarquia.filhosPorPai.get(Number(categoria.id)) ?? []
                  const expanded = Boolean(expandedParents[categoria.id])
                  const cfg = STATUS_CFG[categoria.status] ?? STATUS_CFG.inativo

                  return (
                    <Fragment key={categoria.id}>
                      <tr
                        onClick={() => navigate(`/categorias/${categoria.id}`)}
                        className="border-b border-border hover:bg-accent/50 cursor-pointer transition-colors"
                      >
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <CategoriaIcon categoriaId={categoria.id} />
                            <div className="min-w-0">
                              <p className="font-medium truncate">{categoria.nome}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                          {categoria.categoriaPaiNome ?? '—'}
                        </td>
                        <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap">
                          {formatNumber(categoria.subcategoriasCount ?? 0)}
                        </td>
                        <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap">
                          {formatNumber(categoria.produtosCount ?? 0)}
                        </td>
                        <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                          {formatDate(categoria.created_at)}
                        </td>
                        <td className="px-3 py-3 overflow-hidden">
                          <Badge variant={cfg.variant} className="whitespace-nowrap">{cfg.label}</Badge>
                        </td>
                        <td className="px-1 py-3 text-right whitespace-nowrap overflow-hidden">
                          <div className="flex items-center justify-end gap-5 ml-auto" style={{ paddingRight: '0.25rem' }}>
                            {filhas.length > 0 && (
                              <button
                                type="button"
                                className="h-10 w-10 rounded flex items-center justify-center text-muted-foreground hover:bg-accent transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setExpandedParents(prev => ({ ...prev, [categoria.id]: !prev[categoria.id] }))
                                }}
                                aria-label={expanded ? 'Recolher subcategorias' : 'Ver subcategorias'}
                              >
                                <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-1 py-3 text-right whitespace-nowrap overflow-hidden">
                          <ContextMenu
                            sections={[
                              {
                                title: 'Ações',
                                items: [
                                  { label: 'Editar', icon: Pencil, onSelect: () => navigate(`/categorias/${categoria.id}/editar`) },
                                  { label: 'Excluir', icon: Trash2, variant: 'destructive', onSelect: () => pedirExclusao(null, categoria) },
                                ],
                              },
                            ]}
                          />
                        </td>
                      </tr>

                      {expanded && filhas.map(filha => {
                        const cfgFilha = STATUS_CFG[filha.status] ?? STATUS_CFG.inativo

                        return (
                          <tr
                            key={filha.id}
                            onClick={() => navigate(`/categorias/${filha.id}`)}
                            className="border-b border-border bg-brand-50/80 hover:bg-brand-100/70 cursor-pointer transition-colors"
                          >
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <CategoriaIcon categoriaId={filha.idPai} />
                                <div className="min-w-0 pl-6">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-muted-foreground text-sm shrink-0">↳</span>
                                    <p className="font-medium truncate">{filha.nome}</p>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                              {categoria.nome}
                            </td>
                            <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap">
                              {formatNumber(filha.subcategoriasCount ?? 0)}
                            </td>
                            <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap">
                              {formatNumber(filha.produtosCount ?? 0)}
                            </td>
                            <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                              {formatDate(filha.created_at)}
                            </td>
                            <td className="px-3 py-3 overflow-hidden">
                              <Badge variant={cfgFilha.variant} className="whitespace-nowrap">{cfgFilha.label}</Badge>
                            </td>
                            <td className="px-1 py-3 text-right whitespace-nowrap overflow-hidden" />
                            <td className="px-1 py-3 text-right whitespace-nowrap overflow-hidden">
                              <ContextMenu
                                sections={[
                                  {
                                    title: 'Ações',
                                    items: [
                                      { label: 'Editar', icon: Pencil, onSelect: () => navigate(`/categorias/${filha.id}/editar`) },
                                      { label: 'Excluir', icon: Trash2, variant: 'destructive', onSelect: () => pedirExclusao(null, filha) },
                                    ],
                                  },
                                ]}
                                triggerClassName="hover:bg-brand-200/50 hover:text-brand-600"
                              />
                            </td>
                          </tr>
                        )
                      })}
                    </Fragment>
                  )
                })}
          </tbody>
        </table>
      </div>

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

      <ConfirmDialog
        open={!!deleteTarget}
        title="Excluir categoria?"
        description={
          <>
            A categoria <strong>{deleteTarget?.nome}</strong> será marcada como excluída e não aparecerá mais nas listagens.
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