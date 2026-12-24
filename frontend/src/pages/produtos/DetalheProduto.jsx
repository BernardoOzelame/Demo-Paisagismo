import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ChevronLeft, Pencil, TrendingUp, Loader2, AlertTriangle, Undo2,
  ArrowRight, ClipboardList, ArrowLeftRight, CircleDollarSign,
  ArrowUpCircle, ArrowDownCircle, SlidersHorizontal, Warehouse, FolderTree,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AnexosCard } from '@/components/ui/anexos-card'
import { Pagination } from '@/components/ui/pagination'
import AjusteEstoqueModal from '@/components/ui/ajuste-estoque-modal'
import { useToast } from '@/components/ui/toast'
import { formatCurrency, formatQuantity } from '@/lib/utils'
import api from '@/services/api'

const TIPO_CFG = {
  entrada: { label: 'Entrada', color: 'text-brand-600', icon: ArrowUpCircle },
  saida: { label: 'Saída', color: 'text-red-500', icon: ArrowDownCircle },
  ajuste: { label: 'Balanço', color: 'text-amber-500', icon: SlidersHorizontal },
}

const SITUACAO_CFG = {
  zerado: { label: 'Zerado', variant: 'destructive' },
  critico: { label: 'Abaixo do mínimo', variant: 'warning' },
  ok: { label: 'OK', variant: 'default' },
}

const LIMIT_MOV = 15

/** 'AAAA-MM-DD HH:mm:ss' (horário local do servidor) → 'DD/MM/AAAA HH:mm', sem conversão de fuso. */
function formatDataHora(valor) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(valor ?? ''))
  if (!m) return '—'
  return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}`
}

function Campo({ label, children, className = '' }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-1">{label}</p>
      <p className={className}>{children}</p>
    </div>
  )
}

export default function DetalheProduto() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()

  const [produto, setProduto] = useState(null)
  const [loadingP, setLoadingP] = useState(true)
  const [movs, setMovs] = useState([])
  const [loadingM, setLoadingM] = useState(true)
  const [pageMov, setPageMov] = useState(1)
  const [totalMovs, setTotalMovs] = useState(0)
  const [modalAjuste, setModalAjuste] = useState(false)
  const [undoTarget, setUndoTarget] = useState(null)

  const carregarProduto = useCallback(async () => {
    try {
      const { data } = await api.get(`/produtos/${id}`)
      setProduto(data)
    } catch {
      toast({ title: 'Produto não encontrado.', variant: 'destructive' })
      navigate('/produtos')
    } finally {
      setLoadingP(false)
    }
  }, [id, navigate, toast])

  const carregarMovs = useCallback(async (p) => {
    setLoadingM(true)
    try {
      const { data } = await api.get(`/produtos/${id}/estoque/movimentacoes`, { params: { page: p, limit: LIMIT_MOV } })
      setMovs(data.dados ?? [])
      setTotalMovs(data.total ?? 0)
    } catch {
      setMovs([])
      setTotalMovs(0)
    } finally {
      setLoadingM(false)
    }
  }, [id])

  useEffect(() => {
    setLoadingP(true)
    setPageMov(1)
    carregarProduto()
  }, [carregarProduto])

  useEffect(() => { carregarMovs(pageMov) }, [carregarMovs, pageMov])

  // POST e DELETE de movimentação devolvem o produto atualizado.
  function aplicarProdutoAtualizado(data) {
    if (data && typeof data === 'object') setProduto(prev => ({ ...prev, ...data }))
    else carregarProduto()
    if (pageMov === 1) carregarMovs(1)
    else setPageMov(1)
  }

  async function handleAjustar(dados) {
    try {
      const { data } = await api.post(`/produtos/${id}/estoque/movimentacoes`, dados)
      toast({ title: 'Estoque atualizado!' })
      setModalAjuste(false)
      aplicarProdutoAtualizado(data)
    } catch (err) {
      toast({ title: 'Não foi possível movimentar', description: err.response?.data?.erro, variant: 'destructive' })
    }
  }

  async function desfazerUltima() {
    if (!undoTarget) return
    try {
      const { data } = await api.delete(`/produtos/${id}/estoque/movimentacoes/${undoTarget.id}`)
      toast({ title: 'Última movimentação desfeita!' })
      aplicarProdutoAtualizado(data)
    } catch (err) {
      toast({
        title: 'Não foi possível desfazer',
        description: err.response?.data?.erro || 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setUndoTarget(null)
    }
  }

  if (loadingP) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!produto) return null

  const isPai = produto.filhosCount > 0
  const variacoes = Array.isArray(produto.variacoes) ? produto.variacoes : []
  const controla = Boolean(produto.controlaEstoque)
  const totalPagesMovs = Math.ceil(totalMovs / LIMIT_MOV)

  const margem = !isPai && produto.precoCusto > 0 && produto.precoVenda > 0
    ? (((produto.precoVenda - produto.precoCusto) / produto.precoVenda) * 100).toFixed(1)
    : null

  const sitCfg = controla && !isPai ? SITUACAO_CFG[produto.situacaoEstoque] ?? null : null
  const corMargem = margem === null ? null : Number(margem) >= 30 ? 'brand' : Number(margem) >= 10 ? 'amber' : 'red'
  const CORES_MARGEM = {
    brand: { fundo: 'bg-brand-50', rotulo: 'text-brand-700', valor: 'text-brand-600' },
    amber: { fundo: 'bg-amber-50', rotulo: 'text-amber-700', valor: 'text-amber-600' },
    red: { fundo: 'bg-red-50', rotulo: 'text-red-700', valor: 'text-red-600' },
  }

  // Barra: referência é o máximo; sem máximo, 3x o mínimo.
  const referenciaBarra = Number(produto.quantidadeMax ?? 0) || Number(produto.quantidadeMin ?? 0) * 3 || 1
  const larguraBarra = Math.max(0, Math.min(100, (Number(produto.quantidade ?? 0) / referenciaBarra) * 100))

  return (
    <div className="min-h-screen bg-background">
      {modalAjuste && (
        <AjusteEstoqueModal produto={produto} onSalvar={handleAjustar} onClose={() => setModalAjuste(false)} />
      )}

      <ConfirmDialog
        open={Boolean(undoTarget)}
        title="Desfazer movimentação?"
        description="A última movimentação será removida e o estoque voltará ao saldo anterior."
        confirmLabel="Desfazer"
        variant="destructive"
        onClose={() => setUndoTarget(null)}
        onConfirm={desfazerUltima}
      />

      {/* Header */}
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6" style={{ height: '78px' }}>
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold leading-none truncate">{produto.nome}</h1>
              <p className="text-xs text-muted-foreground mt-1">
                {produto.codigo ? `${produto.codigo} · ` : ''}{produto.unidadeMedida}
              </p>
            </div>
            <Badge variant={produto.status === 'ativo' ? 'default' : 'destructive'}>
              {produto.status === 'ativo' ? 'Ativo' : 'Inativo'}
            </Badge>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate(`/produtos/${id}/editar`)}>
              <Pencil className="h-4 w-4" />
              Editar
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 grid grid-cols-3 gap-5">

        {/* Coluna principal */}
        <div className={`space-y-5 ${isPai ? 'col-span-3' : 'col-span-2'}`}>

          {isPai && (
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
              Este produto possui variações. Estoque, preços e movimentações ficam em cada variação.
            </div>
          )}

          {produto.idProdutoMaster && (
            <button
              type="button"
              onClick={() => navigate(`/produtos/${produto.idProdutoMaster}`)}
              className="w-full flex items-center gap-2 p-3 rounded-lg border border-border bg-card text-sm hover:bg-accent/40 transition-colors text-left"
            >
              <FolderTree className="h-4 w-4 text-brand-600 shrink-0" />
              <span className="text-muted-foreground">Variação de</span>
              <span className="font-medium truncate">{produto.produtoMasterNome ?? `Produto #${produto.idProdutoMaster}`}</span>
              <ArrowRight className="h-4 w-4 text-muted-foreground ml-auto shrink-0" />
            </button>
          )}

          {/* Identificação */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-brand-600" />
                Identificação
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Campo label="Nome">{produto.nome ?? '—'}</Campo>
                <Campo label="Nome científico" className="italic text-foreground/90">{produto.nomeCientifico || '—'}</Campo>
                <Campo label="Código" className="font-mono">{produto.codigo ?? '—'}</Campo>
                <Campo label="Categoria">{produto.categoriaNome ?? '—'}</Campo>
                <Campo label="Controla estoque">{controla ? 'Sim' : 'Não'}</Campo>
                <Campo label="Unidade de medida">{produto.unidadeMedida}</Campo>
              </div>
              {produto.descricao && (
                <div className="pt-3 mt-3 border-t border-border">
                  <p className="text-xs text-muted-foreground mb-1">Descrição</p>
                  <p className="text-sm whitespace-pre-wrap text-muted-foreground">{produto.descricao}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <AnexosCard endpoint={`/produtos/${id}/anexos`} readOnly />

          {/* Estoque */}
          {!isPai && controla && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <Warehouse className="h-4 w-4 text-brand-600" />
                    Estoque
                  </CardTitle>
                  {sitCfg && <Badge variant={sitCfg.variant}>{sitCfg.label}</Badge>}
                </div>
              </CardHeader>
              <CardContent>
                {(produto.situacaoEstoque === 'critico' || produto.situacaoEstoque === 'zerado') && (
                  <div className={`flex items-center gap-2 p-3 rounded-lg mb-4 text-sm ${produto.situacaoEstoque === 'zerado'
                    ? 'bg-red-50 text-red-700 border border-red-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}>
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {produto.situacaoEstoque === 'zerado'
                      ? 'Estoque zerado. Produto indisponível para venda.'
                      : 'Estoque abaixo do mínimo.'}
                  </div>
                )}
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div className="text-center p-4 bg-secondary/50 rounded-xl">
                    <p className="text-xs text-muted-foreground mb-1">Atual</p>
                    <p className="text-2xl font-semibold">{formatQuantity(produto.quantidade ?? 0)}</p>
                    <p className="text-xs text-muted-foreground">{produto.unidadeMedida}</p>
                  </div>
                  <div className="text-center p-4 bg-secondary/50 rounded-xl">
                    <p className="text-xs text-muted-foreground mb-1">Mínimo</p>
                    <p className="text-2xl font-semibold">{formatQuantity(produto.quantidadeMin ?? 0)}</p>
                    <p className="text-xs text-muted-foreground">{produto.unidadeMedida}</p>
                  </div>
                  <div className="text-center p-4 bg-secondary/50 rounded-xl">
                    <p className="text-xs text-muted-foreground mb-1">Máximo</p>
                    <p className="text-2xl font-semibold">
                      {produto.quantidadeMax != null ? formatQuantity(produto.quantidadeMax) : '—'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {produto.quantidadeMax != null ? produto.unidadeMedida : 'sem limite'}
                    </p>
                  </div>
                </div>

                {(produto.quantidadeMin > 0 || produto.quantidadeMax > 0) && (
                  <div className="mt-4 h-2 bg-secondary rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${produto.situacaoEstoque === 'zerado' ? 'bg-red-400'
                        : produto.situacaoEstoque === 'critico' ? 'bg-amber-400' : 'bg-brand-500'
                        }`}
                      style={{ width: `${larguraBarra}%` }}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Movimentações */}
          {!isPai && controla && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <ArrowLeftRight className="h-4 w-4 text-brand-600" />
                    Histórico de movimentações
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">{totalMovs} {totalMovs === 1 ? 'registro' : 'registros'}</p>
                </div>
              </CardHeader>
              <CardContent>
                {loadingM
                  ? <p className="text-sm text-muted-foreground text-center py-8">Carregando...</p>
                  : movs.length === 0
                    ? <p className="text-sm text-muted-foreground text-center py-8">Sem movimentações</p>
                    : (
                      <>
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b-2 border-border">
                              <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground">Data</th>
                              <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground">Tipo</th>
                              <th className="text-right py-2 px-3 text-xs font-medium text-muted-foreground">Qtd.</th>
                              <th className="text-right py-2 px-3 text-xs font-medium text-muted-foreground">Saldo</th>
                              <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground">Motivo</th>
                              <th className="w-10" />
                            </tr>
                          </thead>
                          <tbody>
                            {movs.map((m, index) => {
                              const cfg = TIPO_CFG[m.tipo] ?? TIPO_CFG.ajuste
                              const Icon = cfg.icon
                              const delta = Number(m.quantidade ?? 0)
                              // quantidade é o delta com sinal (saída e balanço para baixo são negativos)
                              const corDelta = delta > 0 ? 'text-brand-600' : delta < 0 ? 'text-red-500' : 'text-muted-foreground'
                              const ehUltima = pageMov === 1 && index === 0
                              return (
                                <tr key={m.id} className="border-b border-border last:border-0">
                                  <td className="py-2.5 px-3 text-xs text-muted-foreground whitespace-nowrap">
                                    {formatDataHora(m.created_at)}
                                    {m.usuarioNome && <p className="text-[11px] text-muted-foreground/80">{m.usuarioNome}</p>}
                                  </td>
                                  <td className="py-2.5 px-3 whitespace-nowrap">
                                    <span className={`flex items-center gap-1.5 text-xs ${cfg.color}`}>
                                      <Icon className="h-3.5 w-3.5" />
                                      {cfg.label}
                                    </span>
                                  </td>
                                  <td className={`py-2.5 px-3 text-right tabular-nums font-medium whitespace-nowrap ${corDelta}`}>
                                    {delta > 0 ? '+' : delta < 0 ? '−' : ''}{formatQuantity(Math.abs(delta))}
                                  </td>
                                  <td className="py-2.5 px-3 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                                    {formatQuantity(m.saldoApos)}
                                  </td>
                                  <td className="py-2.5 px-3 text-xs text-muted-foreground max-w-[220px]">
                                    <p className="truncate">
                                      {m.idPedido ? `Pedido #${m.idPedido}` : null}
                                      {m.idPedido && m.motivo ? ' · ' : null}
                                      {m.motivo ?? (m.idPedido ? null : '—')}
                                    </p>
                                  </td>
                                  <td className="py-2.5 px-1 text-right whitespace-nowrap">
                                    {ehUltima && !m.idPedido && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7"
                                        onClick={() => setUndoTarget(m)}
                                        title="Desfazer última movimentação"
                                        aria-label="Desfazer última movimentação"
                                      >
                                        <Undo2 className="h-4 w-4" />
                                      </Button>
                                    )}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                        {totalPagesMovs > 1 && (
                          <div className="-mx-5 -mb-5 mt-3">
                            <Pagination page={pageMov} totalPages={totalPagesMovs} total={totalMovs} onChange={setPageMov} />
                          </div>
                        )}
                      </>
                    )
                }
              </CardContent>
            </Card>
          )}

          {/* Variações (só para pais) */}
          {isPai && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <FolderTree className="h-4 w-4 text-brand-600" />
                    Variações
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {variacoes.length} {variacoes.length === 1 ? 'variação' : 'variações'}
                    {controla && <> · {formatQuantity(produto.quantidade ?? 0)} {produto.unidadeMedida} no total</>}
                  </p>
                </div>
              </CardHeader>
              <CardContent>
                {variacoes.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">Nenhuma variação encontrada.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b-2 border-border">
                        <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground">Nome</th>
                        <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground">Código</th>
                        <th className="text-right py-2 px-3 text-xs font-medium text-muted-foreground">Estoque</th>
                        <th className="text-right py-2 px-3 text-xs font-medium text-muted-foreground">Preço venda</th>
                        <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground">Status</th>
                        <th className="w-8" />
                      </tr>
                    </thead>
                    <tbody>
                      {variacoes.map(filho => {
                        const sit = filho.controlaEstoque ? SITUACAO_CFG[filho.situacaoEstoque] : null
                        return (
                          <tr
                            key={filho.id}
                            className="border-b border-border last:border-0 hover:bg-accent/50 cursor-pointer"
                            onClick={() => navigate(`/produtos/${filho.id}`)}
                          >
                            <td className="py-2.5 px-3 font-medium">{filho.nome}</td>
                            <td className="py-2.5 px-3 font-mono text-xs text-muted-foreground">{filho.codigo ?? '—'}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                              {filho.controlaEstoque
                                ? <>
                                  {formatQuantity(filho.quantidade ?? 0)} <span className="text-xs text-muted-foreground">{filho.unidadeMedida}</span>
                                  {sit && filho.situacaoEstoque !== 'ok' && (
                                    <Badge variant={sit.variant} className="ml-2">{sit.label}</Badge>
                                  )}
                                </>
                                : <span className="text-xs text-muted-foreground">—</span>}
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">{formatCurrency(filho.precoVenda)}</td>
                            <td className="py-2.5 px-3">
                              <Badge variant={filho.status === 'ativo' ? 'default' : 'destructive'}>
                                {filho.status === 'ativo' ? 'Ativo' : 'Inativo'}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-2 text-right">
                              <ArrowRight className="h-4 w-4 text-muted-foreground inline" />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Lateral */}
        {!isPai && (
          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CircleDollarSign className="h-4 w-4 text-brand-600" />
                  Preços
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Custo</p>
                  <p className="text-lg font-medium text-muted-foreground">{formatCurrency(produto.precoCusto)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Venda</p>
                  <p className="text-2xl font-semibold text-foreground">{formatCurrency(produto.precoVenda)}</p>
                </div>
                {corMargem && (
                  <div className={`p-3 rounded-lg text-center ${CORES_MARGEM[corMargem].fundo}`}>
                    <p className={`text-xs font-medium ${CORES_MARGEM[corMargem].rotulo}`}>Margem de lucro</p>
                    <p className={`text-2xl font-semibold mt-1 flex items-center justify-center gap-1 ${CORES_MARGEM[corMargem].valor}`}>
                      <TrendingUp className="h-5 w-5" />{margem}%
                    </p>
                  </div>
                )}
                {controla && produto.quantidade > 0 && (
                  <div className="pt-3 border-t border-border">
                    <p className="text-xs text-muted-foreground mb-1">Valor em estoque (custo)</p>
                    <p className="text-base font-medium text-brand-600">
                      {formatCurrency(produto.quantidade * produto.precoCusto)}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
            {controla && (
              <Button className="w-full" onClick={() => setModalAjuste(true)}>
                <SlidersHorizontal className="h-4 w-4" />
                Ajustar estoque
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
