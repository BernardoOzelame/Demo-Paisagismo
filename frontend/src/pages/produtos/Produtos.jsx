import { Fragment, useState, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Plus, Search, Package, Tag, TrendingUp, ChevronDown, Trash2, Filter,
  Copy, Pencil, Upload, Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ContextMenu } from '@/components/ui/context-menu'
import { useToast } from '@/components/ui/toast'
import { ProdutoCellImagem } from '@/components/ui/produto-cell-image-list'
import { Pagination } from '@/components/ui/pagination'
import ImportarProdutosModal from '@/components/ui/importar-produtos-modal'
import { useDebounce } from '@/hooks/useDebounce'
import { formatCurrency, formatNumber, formatQuantity } from '@/lib/utils'
import api from '@/services/api'

// ─── Helpers ──────────────────────────────────────────────────────────────────
const STATUS_BADGE = {
  ativo: { label: 'Ativo', variant: 'default' },
  inativo: { label: 'Inativo', variant: 'destructive' },
}

const SITUACAO_COR = {
  zerado: 'text-red-600',
  critico: 'text-amber-600',
}

/** Margem sobre o preço de venda, em %. Null quando não dá para calcular. */
function calcularMargem(p) {
  if (!(p.precoCusto > 0) || !(p.precoVenda > 0)) return null
  return ((p.precoVenda - p.precoCusto) / p.precoVenda) * 100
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

// ─── Colunas ──────────────────────────────────────────────────────────────────
const COL_WIDTHS = [50, 265, 150, 120, 120, 100, 120, 110, 56, 50]
const COL_HEADERS = ['', 'Produto', 'Código', 'Custo', 'Venda', 'Margem', 'Estoque', 'Status', '', '']

function RowSkeleton() {
  return (
    <tr className="border-b border-border">
      {COL_WIDTHS.map((w, i) => (
        <td key={i} className="px-3 py-3">
          <div className="h-4 rounded bg-muted animate-pulse" style={{ maxWidth: w }} />
        </td>
      ))}
    </tr>
  )
}

// Células comuns a produto e variação (código até status).
function CelulasValores({ p }) {
  const margem = calcularMargem(p)
  const status = STATUS_BADGE[p.status] ?? { label: p.status ?? '—', variant: 'secondary' }

  return (
    <>
      <td className="px-3 py-3 font-mono text-xs text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
        {p.codigo ?? '—'}
      </td>
      <td className="px-3 py-3 tabular-nums text-muted-foreground whitespace-nowrap overflow-hidden">
        {formatCurrency(p.precoCusto)}
      </td>
      <td className="px-3 py-3 tabular-nums font-medium whitespace-nowrap overflow-hidden">
        {formatCurrency(p.precoVenda)}
      </td>
      <td className="px-3 py-3 whitespace-nowrap overflow-hidden">
        {margem !== null ? (
          <span className={`text-xs font-medium flex items-center gap-1 ${margem >= 30 ? 'text-brand-600' : margem >= 10 ? 'text-amber-600' : 'text-red-500'}`}>
            <TrendingUp className="h-3 w-3 shrink-0" />{margem.toFixed(0)}%
          </span>
        ) : '—'}
      </td>
      <td className="px-3 py-3 whitespace-nowrap overflow-hidden">
        {p.controlaEstoque
          ? (
            <span className={`tabular-nums text-sm ${SITUACAO_COR[p.situacaoEstoque] ?? ''}`}>
              {formatQuantity(p.quantidade ?? 0)}{' '}
              <span className="text-xs text-muted-foreground">{p.unidadeMedida}</span>
            </span>
          )
          : <span className="text-xs text-muted-foreground">—</span>}
      </td>
      <td className="px-3 py-3 whitespace-nowrap overflow-hidden">
        <Badge variant={status.variant}>{status.label}</Badge>
      </td>
    </>
  )
}

// ─── Página ───────────────────────────────────────────────────────────────────
export default function Produtos() {
  const navigate = useNavigate()
  const toast = useToast()
  const [produtos, setProdutos] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [busca, setBusca] = useState('')
  // O card de estoque do dashboard abre ?status=ativo&vendaveis=1&situacaoEstoque=zerado,critico
  const [searchParams] = useSearchParams()
  const situacaoInicial = searchParams.get('situacaoEstoque') || ''
  const vendaveisInicial = searchParams.get('vendaveis') === '1'
  const [filtroStatus, setFiltroStatus] = useState(searchParams.has('status') ? searchParams.get('status') : 'ativo')
  const [filtroSituacao, setFiltroSituacao] = useState(situacaoInicial)
  // Variações como linhas próprias (sem o produto pai, que só agrupa)
  const [filtroVendaveis, setFiltroVendaveis] = useState(vendaveisInicial)
  const [showFilters, setShowFilters] = useState(Boolean(situacaoInicial || vendaveisInicial || searchParams.has('status')))
  // Variações carregadas sob demanda ao expandir um produto pai: { [idPai]: [] | 'carregando' }
  const [variacoes, setVariacoes] = useState({})
  const [expandidos, setExpandidos] = useState({})
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [duplicateTarget, setDuplicateTarget] = useState(null)
  const [duplicarComEstoque, setDuplicarComEstoque] = useState(false)
  const [showImportar, setShowImportar] = useState(false)

  const LIMIT = 20
  const buscaD = useDebounce(busca, 400)

  // A listagem padrão traz só produtos simples e pais; as variações vêm à parte.
  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, limit: LIMIT }
      if (buscaD) params.busca = buscaD
      if (filtroStatus) params.status = filtroStatus
      if (filtroSituacao) params.situacaoEstoque = filtroSituacao
      if (filtroVendaveis) params.vendaveis = 1
      const { data } = await api.get('/produtos', { params })
      setProdutos(data.dados ?? [])
      setTotal(data.total ?? 0)
    } catch {
      setProdutos([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
    setVariacoes({})
    setExpandidos({})
  }, [page, buscaD, filtroStatus, filtroSituacao, filtroVendaveis])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => { setPage(1) }, [buscaD, filtroStatus, filtroSituacao, filtroVendaveis])

  const totalPages = Math.ceil(total / LIMIT)

  async function alternarVariacoes(e, pai) {
    e.stopPropagation()
    const abrir = !expandidos[pai.id]
    setExpandidos(prev => ({ ...prev, [pai.id]: abrir }))
    if (!abrir || variacoes[pai.id]) return

    setVariacoes(prev => ({ ...prev, [pai.id]: 'carregando' }))
    try {
      const params = { idProdutoMaster: pai.id, page: 1, limit: 200 }
      if (filtroStatus) params.status = filtroStatus
      const { data } = await api.get('/produtos', { params })
      setVariacoes(prev => ({ ...prev, [pai.id]: data.dados ?? [] }))
    } catch {
      setVariacoes(prev => {
        const { [pai.id]: _removido, ...resto } = prev
        return resto
      })
      setExpandidos(prev => ({ ...prev, [pai.id]: false }))
      toast({ title: 'Não foi possível carregar as variações.', variant: 'destructive' })
    }
  }

  async function confirmarExclusao() {
    if (!deleteTarget) return
    try {
      await api.delete(`/produtos/${deleteTarget.id}`)
      toast({ title: 'Produto excluído.' })
      carregar()
    } catch (err) {
      toast({
        title: 'Não foi possível excluir',
        description: err.response?.data?.erro || 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setDeleteTarget(null)
    }
  }

  async function confirmarDuplicacao() {
    if (!duplicateTarget) return
    try {
      const { data } = await api.post(`/produtos/${duplicateTarget.id}/duplicar`, {
        manterEstoque: duplicarComEstoque,
      })
      toast({ title: 'Produto duplicado!', description: 'A cópia foi criada sem código; revise os dados.' })
      navigate(`/produtos/${data.id}/editar`)
    } catch (err) {
      toast({
        title: 'Erro ao duplicar',
        description: err.response?.data?.erro || 'Não foi possível duplicar o produto.',
        variant: 'destructive',
      })
    } finally {
      setDuplicateTarget(null)
      setDuplicarComEstoque(false)
    }
  }

  function acoes(p) {
    const ehPai = p.filhosCount > 0
    return [{
      title: 'Ações',
      items: [
        { label: 'Editar', icon: Pencil, onSelect: () => navigate(`/produtos/${p.id}/editar`) },
        // Pais são só agrupadores: o backend recusa duplicá-los.
        ...(!ehPai ? [{ label: 'Duplicar', icon: Copy, onSelect: () => { setDuplicarComEstoque(false); setDuplicateTarget(p) } }] : []),
        { label: 'Excluir', icon: Trash2, variant: 'destructive', onSelect: () => setDeleteTarget(p) },
      ],
    }]
  }

  const filtrosAtivos = Boolean(busca || filtroStatus || filtroSituacao || filtroVendaveis)

  return (
    <div className="flex flex-col h-full overflow-hidden">

      {/* Header */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-border" style={{ height: '79px' }}>
        <div>
          <h1 className="text-lg font-semibold leading-none">Produtos</h1>
          <p className="text-xs text-muted-foreground mt-1">
            {total} produto{total !== 1 ? 's' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setShowImportar(true)}>
            <Upload className="h-4 w-4" />
            Importar planilha
          </Button>
          <Button onClick={() => navigate('/produtos/novo')}>
            <Plus className="h-4 w-4" />
            Novo produto
          </Button>
        </div>
      </div>

      {/* Filtros */}
      <div className={`flex items-center px-6 py-5 bg-card/50 ${!showFilters ? 'border-b border-border' : ''}`}>
        <div className="relative flex-1 max-w-sm pr-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, código ou nome científico..."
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
        <div className="flex items-center px-6 py-3 pt-2 border-b border-border bg-card/50 gap-4 flex-wrap">
          <div className="flex items-center gap-2 pr-4 border-r border-border">
            <span className="text-[12px] text-muted-foreground whitespace-nowrap">Status</span>
            {[
              { value: '', label: 'Todos' },
              { value: 'ativo', label: 'Ativos' },
              { value: 'inativo', label: 'Inativos' },
            ].map(opt => (
              <FilterChip
                key={opt.value || 'todos'}
                active={filtroStatus === opt.value}
                onClick={() => setFiltroStatus(opt.value)}
              >
                {opt.label}
              </FilterChip>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[12px] text-muted-foreground whitespace-nowrap">Estoque</span>
            {[
              { value: '', label: 'Todos' },
              { value: 'zerado', label: 'Zerado' },
              { value: 'critico', label: 'Abaixo do mínimo' },
              { value: 'ok', label: 'OK' },
              { value: 'zerado,critico', label: 'Atenção' },
            ].map(opt => (
              <FilterChip
                key={opt.value || 'todos'}
                active={filtroSituacao === opt.value}
                onClick={() => setFiltroSituacao(opt.value)}
              >
                {opt.label}
              </FilterChip>
            ))}
          </div>

          <div className="flex items-center gap-2 pl-4 border-l border-border">
            <FilterChip active={filtroVendaveis} onClick={() => setFiltroVendaveis(v => !v)}>
              Variações separadas
            </FilterChip>
          </div>
        </div>
      )}

      {/* Tabela */}
      <div className="flex-1 min-h-0 overflow-auto px-6 pb-4 mt-4">
        <table className="listing-table text-sm border-collapse" style={{ minWidth: COL_WIDTHS.reduce((a, b) => a + b, 0) + 'px', width: '100%', tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: '50px' }} />
            <col style={{ width: '28%' }} />
            <col style={{ width: '15%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '50px' }} />
            <col style={{ width: '50px' }} />
          </colgroup>
          <thead>
            <tr className="bg-background sticky top-0 z-10" style={{ boxShadow: '0 3px 0 0 hsl(var(--border))' }}>
              {COL_HEADERS.map((h, i) => (
                <th key={i} className={`py-2.5 text-left text-xs font-medium text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis ${h === '' ? 'px-1 text-right' : 'px-3'}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array(8).fill(0).map((_, i) => <RowSkeleton key={i} />)
              : produtos.length === 0
                ? (
                  <tr>
                    <td colSpan={COL_HEADERS.length} className="text-center text-muted-foreground" style={{ paddingTop: '4rem' }}>
                      <Package className="h-8 w-8 mx-auto mb-3 opacity-25" />
                      <p className="text-sm">Nenhum produto encontrado</p>
                      {filtrosAtivos && (
                        <p className="text-xs mt-1">Tente ajustar os filtros</p>
                      )}
                    </td>
                  </tr>
                )
                : produtos.map(p => {
                  const ehPai = p.filhosCount > 0
                  const expandido = Boolean(expandidos[p.id])
                  const filhos = variacoes[p.id]

                  return (
                    <Fragment key={p.id}>
                      <tr
                        onClick={() => navigate(`/produtos/${p.id}`)}
                        className="border-b border-border hover:bg-accent/50 cursor-pointer transition-colors"
                      >
                        <ProdutoCellImagem idAnexoImagem={p.idAnexoImagem} />

                        <td className="px-3 py-3 overflow-hidden">
                          <p className="font-medium leading-none truncate">{p.nome}</p>
                          {p.produtoMasterNome && (
                            <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                              Variação de {p.produtoMasterNome}
                            </p>
                          )}
                          {p.nomeCientifico && (
                            <p className="text-xs italic text-muted-foreground mt-0.5 truncate">
                              {p.nomeCientifico}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                            <Tag className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">{p.categoriaNome ?? '—'}</span>
                          </p>
                          {ehPai && (
                            <p className="text-[10px] text-muted-foreground mt-0.5">
                              {formatNumber(p.filhosCount)} {p.filhosCount === 1 ? 'variação' : 'variações'}
                            </p>
                          )}
                        </td>

                        <CelulasValores p={p} />

                        <td className="px-1 py-3 text-right whitespace-nowrap overflow-hidden">
                          {ehPai && (
                            <button
                              type="button"
                              className="h-10 w-10 rounded flex items-center justify-center text-muted-foreground hover:bg-accent ml-auto"
                              onClick={e => alternarVariacoes(e, p)}
                              aria-label={expandido ? 'Recolher variações' : 'Ver variações'}
                              title={expandido ? 'Recolher variações' : 'Ver variações'}
                            >
                              {filhos === 'carregando'
                                ? <Loader2 className="h-4 w-4 animate-spin" />
                                : <ChevronDown className={`h-4 w-4 transition-transform ${expandido ? 'rotate-180' : ''}`} />}
                            </button>
                          )}
                        </td>

                        <td className="px-1 py-3 text-right whitespace-nowrap overflow-hidden">
                          <ContextMenu sections={acoes(p)} triggerLabel="Ações" />
                        </td>
                      </tr>

                      {expandido && Array.isArray(filhos) && filhos.length === 0 && (
                        <tr className="border-b border-border bg-brand-50/80">
                          <td />
                          <td colSpan={COL_HEADERS.length - 1} className="px-3 py-3 pl-6 text-xs text-muted-foreground">
                            Nenhuma variação {filtroStatus === 'ativo' ? 'ativa' : filtroStatus === 'inativo' ? 'inativa' : ''} encontrada.
                          </td>
                        </tr>
                      )}

                      {expandido && Array.isArray(filhos) && filhos.map(filho => (
                        <tr
                          key={filho.id}
                          onClick={() => navigate(`/produtos/${filho.id}`)}
                          className="border-b border-border bg-brand-50/80 hover:bg-brand-100/70 cursor-pointer transition-colors"
                        >
                          <ProdutoCellImagem idAnexoImagem={filho.idAnexoImagem} />

                          <td className="px-3 py-3 pl-6 overflow-hidden">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-muted-foreground text-sm shrink-0">↳</span>
                              <div className="min-w-0">
                                <p className="font-medium leading-none truncate">{filho.nome}</p>
                                <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                                  <Tag className="h-2.5 w-2.5 shrink-0" />
                                  <span className="truncate">{filho.categoriaNome ?? '—'}</span>
                                </p>
                              </div>
                            </div>
                          </td>

                          <CelulasValores p={filho} />

                          <td className="px-1 py-3" />
                          <td className="px-1 py-3 text-right whitespace-nowrap overflow-hidden">
                            <ContextMenu
                              sections={acoes(filho)}
                              triggerLabel="Ações"
                              triggerClassName="hover:bg-brand-200/50 hover:text-brand-600"
                            />
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  )
                })
            }
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <Pagination page={page} totalPages={totalPages} total={total} onChange={setPage} />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Excluir produto?"
        description={
          deleteTarget?.filhosCount > 0
            ? <>O produto <strong>{deleteTarget?.nome}</strong> tem variações. Exclua as variações antes de excluir o produto pai.</>
            : <>O produto <strong>{deleteTarget?.nome}</strong> será excluído e não aparecerá mais nas listagens.</>
        }
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={confirmarExclusao}
        onClose={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={!!duplicateTarget}
        title="Duplicar produto?"
        description={
          <div className="space-y-3">
            <p>
              Será criada uma cópia de <strong>{duplicateTarget?.nome}</strong>, com o nome
              terminado em &quot;(cópia)&quot; e sem código. Você poderá ajustar os dados em seguida.
            </p>
            {duplicateTarget?.controlaEstoque ? (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={duplicarComEstoque}
                  onChange={(e) => setDuplicarComEstoque(e.target.checked)}
                  className="h-4 w-4 accent-brand-600"
                />
                Manter a mesma quantidade em estoque
              </label>
            ) : null}
          </div>
        }
        confirmLabel="Duplicar"
        variant="default"
        onConfirm={confirmarDuplicacao}
        onClose={() => {
          setDuplicateTarget(null)
          setDuplicarComEstoque(false)
        }}
      />

      {showImportar && (
        <ImportarProdutosModal
          onClose={() => setShowImportar(false)}
          onImportado={() => {
            setShowImportar(false)
            if (page === 1) carregar()
            else setPage(1)
          }}
        />
      )}
    </div>
  )
}
