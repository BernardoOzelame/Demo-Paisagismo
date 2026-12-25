import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, Search, ShoppingCart, Filter } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { DatePicker } from '@/components/ui/date-picker'
import { useDebounce } from '@/hooks/useDebounce'
import { formatCurrency, formatDate } from '@/lib/utils'
import { STATUS_PEDIDO, STATUS_PAGAMENTO, statusPedidoConfig, statusPagamentoConfig } from '@/lib/pedidoStatus'
import api from '@/services/api'

const LIMIT = 30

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

export default function Pedidos() {
  const navigate = useNavigate()
  // Os cards do dashboard abrem a lista já filtrada (?status=...)
  const [searchParams] = useSearchParams()
  const statusInicial = searchParams.get('status') || ''

  const [pedidos, setPedidos] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState(statusInicial)
  const [filtroPagamento, setFiltroPagamento] = useState('')
  const [dataInicio, setDataInicio] = useState('')
  const [dataFim, setDataFim] = useState('')
  const [showFilters, setShowFilters] = useState(Boolean(statusInicial))

  const buscaD = useDebounce(busca, 400)

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, limit: LIMIT }
      if (buscaD) params.busca = buscaD
      if (filtroStatus) params.status = filtroStatus
      if (filtroPagamento) params.statusPagamento = filtroPagamento
      if (dataInicio) params.dataInicio = dataInicio
      if (dataFim) params.dataFim = dataFim
      const { data } = await api.get('/pedidos', { params })
      setPedidos(data.dados ?? [])
      setTotal(data.total ?? 0)
    } catch {
      setPedidos([])
    } finally {
      setLoading(false)
    }
  }, [page, buscaD, filtroStatus, filtroPagamento, dataInicio, dataFim])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => { setPage(1) }, [buscaD, filtroStatus, filtroPagamento, dataInicio, dataFim])

  const totalPages = Math.ceil(total / LIMIT)
  const temFiltro = busca || filtroStatus || filtroPagamento || dataInicio || dataFim
  const colunas = ['Pedido', 'Cliente', 'Data', 'Total', 'Recebido', 'Situação', 'Pagamento']

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-border" style={{ height: '79px' }}>
        <div>
          <h1 className="text-lg font-semibold leading-none">Pedidos</h1>
          <p className="text-xs text-muted-foreground mt-1">
            {total} {total !== 1 ? 'registros' : 'registro'}
          </p>
        </div>
        <Button onClick={() => navigate('/pedidos/novo')}>
          <Plus className="h-4 w-4" />
          Novo pedido
        </Button>
      </div>

      {/* Filtros */}
      <div className={`flex items-center px-6 py-5 bg-card/50 ${!showFilters ? 'border-b border-border' : ''}`}>
        <div className="relative flex-1 max-w-sm pr-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input placeholder="Buscar por número ou cliente..." className="pl-9 pr-2 h-8 text-sm" value={busca}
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
          <div className="flex items-center px-6 py-3 pt-2 gap-3 flex-wrap">
            <span className="text-[12px] text-muted-foreground whitespace-nowrap w-20">Situação</span>
            <FilterChip active={!filtroStatus} onClick={() => setFiltroStatus('')}>Todas</FilterChip>
            {Object.entries(STATUS_PEDIDO).map(([valor, cfg]) => (
              <FilterChip key={valor} active={filtroStatus === valor} onClick={() => setFiltroStatus(valor)}>
                {cfg.label}
              </FilterChip>
            ))}
          </div>

          <div className="flex items-center px-6 py-3 pt-0 gap-3 flex-wrap">
            <span className="text-[12px] text-muted-foreground whitespace-nowrap w-20">Pagamento</span>
            <FilterChip active={!filtroPagamento} onClick={() => setFiltroPagamento('')}>Todos</FilterChip>
            {Object.entries(STATUS_PAGAMENTO).map(([valor, cfg]) => (
              <FilterChip key={valor} active={filtroPagamento === valor} onClick={() => setFiltroPagamento(valor)}>
                {cfg.label}
              </FilterChip>
            ))}
          </div>

          <div className="flex items-center px-6 py-3 pt-0 pb-3 gap-2">
            <span className="text-[12px] text-muted-foreground whitespace-nowrap w-20 mr-1">Data</span>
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
                onClick={() => { setDataInicio(''); setDataFim('') }}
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
        <table className="listing-table w-full table-fixed text-sm border-collapse" style={{ minWidth: '820px' }}>
          <colgroup>
            <col style={{ width: '10%' }} />
            <col style={{ width: '26%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '13%' }} />
          </colgroup>
          <thead>
            <tr className="bg-background sticky top-0 z-10" style={{ boxShadow: '0 3px 0 0 hsl(var(--border))' }}>
              {colunas.map(h => (
                <th key={h} className="px-3 py-2.5 text-left text-xs font-medium text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array(6).fill(0).map((_, i) => (
                <tr key={i} className="border-b border-border">
                  {colunas.map((_, j) => (
                    <td key={j} className="px-3 py-3">
                      <div className="h-4 rounded bg-muted animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
              : pedidos.length === 0
                ? (
                  <tr>
                    <td colSpan={colunas.length} className="text-center text-muted-foreground" style={{ paddingTop: '4rem' }}>
                      <ShoppingCart className="h-8 w-8 mx-auto mb-3 opacity-25" />
                      <p className="text-sm">Nenhum pedido encontrado</p>
                      {temFiltro && <p className="text-xs mt-1">Tente ajustar os filtros</p>}
                    </td>
                  </tr>
                )
                : pedidos.map(p => {
                  const sts = statusPedidoConfig(p.status)
                  const pgto = statusPagamentoConfig(p.statusPagamento)
                  return (
                    <tr
                      key={p.id}
                      onClick={() => navigate(`/pedidos/${p.id}`)}
                      className="border-b border-border hover:bg-accent/40 transition-colors cursor-pointer"
                    >
                      <td className="px-3 py-3 overflow-hidden">
                        <p className="font-medium">#{p.id}</p>
                        {p.idOrcamento && (
                          <p className="text-xs text-muted-foreground truncate">Orç. #{p.idOrcamento}</p>
                        )}
                      </td>
                      <td className="px-3 py-3 overflow-hidden">
                        <p className="truncate">{p.clienteNome ?? '—'}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {p.totalItens} {Number(p.totalItens) === 1 ? 'item' : 'itens'}
                        </p>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{formatDate(p.data)}</td>
                      <td className="px-3 py-3 tabular-nums font-medium overflow-hidden text-ellipsis">{formatCurrency(p.total)}</td>
                      <td className="px-3 py-3 overflow-hidden">
                        <p className="tabular-nums">{formatCurrency(p.totalRecebido)}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.parcelasPagas ?? 0}/{p.parcelasTotal ?? 0} {Number(p.parcelasTotal) === 1 ? 'parcela' : 'parcelas'}
                        </p>
                      </td>
                      <td className="px-3 py-3 overflow-hidden">
                        <Badge variant={sts.variant}>{sts.label}</Badge>
                      </td>
                      <td className="px-3 py-3 overflow-hidden">
                        <Badge variant={pgto.variant}>{pgto.label}</Badge>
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
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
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
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
              Próxima
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
