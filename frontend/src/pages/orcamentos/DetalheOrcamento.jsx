import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ChevronLeft, Loader2, Pencil, Printer, ArrowRightLeft, ArrowRight, Package, FileText, User,
  CalendarDays, CreditCard, ShoppingCart, Trash2, Send, CheckCircle2, XCircle, RotateCcw, Mail, Phone, MapPin,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { PagamentoModal } from '@/components/ui/pagamento-modal'
import { TabelaItens } from '@/components/ui/tabela-itens'
import { useToast } from '@/components/ui/toast'
import { formatCurrency, formatDate, formatTelefone, diasAte } from '@/lib/utils'
import {
  statusOrcamentoConfig, statusPedidoConfig, formaLabel, formatCpfCnpj, formatEndereco, mensagemErro,
} from '@/lib/pedidoStatus'
import api from '@/services/api'

// Ações de status disponíveis a partir de cada situação.
const ACOES_STATUS = {
  rascunho: [
    { status: 'enviado', label: 'Marcar como enviado', icon: Send },
    { status: 'aprovado', label: 'Aprovar', icon: CheckCircle2 },
    { status: 'cancelado', label: 'Recusar', icon: XCircle },
  ],
  enviado: [
    { status: 'aprovado', label: 'Aprovar', icon: CheckCircle2 },
    { status: 'cancelado', label: 'Recusar', icon: XCircle },
    { status: 'rascunho', label: 'Voltar a rascunho', icon: RotateCcw },
  ],
  aprovado: [
    { status: 'cancelado', label: 'Recusar', icon: XCircle },
    { status: 'rascunho', label: 'Reabrir como rascunho', icon: RotateCcw },
  ],
  cancelado: [
    { status: 'rascunho', label: 'Reabrir como rascunho', icon: RotateCcw },
  ],
  convertido: [],
}

function plural(n, singular, pluralTxt) {
  return n === 1 ? singular : pluralTxt
}

export default function DetalheOrcamento() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()

  const [orcamento, setOrcamento] = useState(null)
  const [loading, setLoading] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [convertendo, setConvertendo] = useState(false)
  const [modalConversao, setModalConversao] = useState(false)
  const [confirmarExclusao, setConfirmarExclusao] = useState(false)

  useEffect(() => {
    setLoading(true)
    api.get(`/orcamentos/${id}`)
      .then(({ data }) => setOrcamento(data))
      .catch(() => {
        toast({ title: 'Orçamento não encontrado.', variant: 'destructive' })
        navigate('/orcamentos')
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  async function mudarStatus(status) {
    setSalvando(true)
    try {
      const { data } = await api.patch(`/orcamentos/${id}/status`, { status })
      setOrcamento(data)
      toast({ title: 'Status atualizado.' })
    } catch (err) {
      toast({ title: 'Erro ao atualizar status', description: mensagemErro(err), variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function excluir() {
    try {
      await api.delete(`/orcamentos/${id}`)
      toast({ title: 'Orçamento excluído.' })
      navigate('/orcamentos')
    } catch (err) {
      toast({ title: 'Erro ao excluir', description: mensagemErro(err), variant: 'destructive' })
    }
  }

  async function converter(pagamento) {
    setConvertendo(true)
    try {
      const { data } = await api.post(`/orcamentos/${id}/converter`, { pagamento })
      toast({ title: 'Orçamento convertido em pedido!' })
      navigate(`/pedidos/${data.id}`)
    } catch (err) {
      toast({ title: 'Erro ao converter', description: mensagemErro(err), variant: 'destructive' })
      setConvertendo(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!orcamento) return null

  const statusCfg = statusOrcamentoConfig(orcamento.status)
  const convertido = orcamento.status === 'convertido'
  const pedido = orcamento.pedido
  const pedidoCfg = pedido ? statusPedidoConfig(pedido.status) : null
  const podeConverter = !convertido && orcamento.status !== 'cancelado'
  const acoes = ACOES_STATUS[orcamento.status] ?? []

  const qtdItens = orcamento.itens?.length ?? 0
  const diasValidade = orcamento.validade ? diasAte(orcamento.validade) : null
  let detalheValidade = null
  if (diasValidade !== null && !convertido && orcamento.status !== 'cancelado') {
    if (diasValidade === 0) detalheValidade = 'Vence hoje'
    else if (diasValidade > 0) detalheValidade = `Faltam ${diasValidade} ${plural(diasValidade, 'dia', 'dias')}`
    else detalheValidade = `Vencido há ${Math.abs(diasValidade)} ${plural(Math.abs(diasValidade), 'dia', 'dias')}`
  }

  // Itens cujo preço do catálogo mudou desde que o orçamento foi salvo
  const precosMudaram = !convertido && (orcamento.itens ?? []).some(
    i => i.precoAtual != null && Math.round(Number(i.precoAtual) * 100) !== Math.round(Number(i.precoUnitario) * 100),
  )

  const telefone = orcamento.clienteWhatsapp || orcamento.clienteTelefone

  return (
    <div className="min-h-screen bg-background">
      {modalConversao && (
        <PagamentoModal
          total={orcamento.total}
          inicial={{ forma: orcamento.formaPagamento, numeroParcelas: orcamento.numeroParcelas }}
          salvando={convertendo}
          title="Converter em pedido"
          subtitle={`Orçamento #${orcamento.id} · ${orcamento.clienteNome}`}
          descricao={
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800 space-y-1">
              <p>Na conversão, os preços são atualizados para os valores atuais do catálogo e o estoque dos produtos é conferido e baixado.</p>
              <p>O total abaixo é o do orçamento; se algum preço mudou, as parcelas do pedido serão calculadas sobre o novo total.</p>
            </div>
          }
          confirmLabel="Converter em pedido"
          onConfirm={converter}
          onClose={() => setModalConversao(false)}
        />
      )}

      <ConfirmDialog
        open={confirmarExclusao}
        title="Excluir orçamento?"
        description={<>O orçamento <strong>#{orcamento.id}</strong> será excluído permanentemente.</>}
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={excluir}
        onClose={() => setConfirmarExclusao(false)}
      />

      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6" style={{ height: '78px' }}>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/orcamentos')}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-sm font-semibold leading-none">
                Orçamento <span className="font-mono text-muted-foreground">#{orcamento.id}</span>
              </h1>
              <p className="text-xs text-muted-foreground mt-1">{formatDate(orcamento.data)}</p>
            </div>
            <Badge variant={statusCfg.variant}>{statusCfg.label}</Badge>
            {orcamento.vencido && <Badge variant="destructive">Vencido</Badge>}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate(`/orcamentos/${id}/imprimir`)}>
              <Printer className="h-4 w-4 mr-1.5" />
              Imprimir
            </Button>
            {!convertido && (
              <>
                <Button variant="outline" onClick={() => navigate(`/orcamentos/${id}/editar`)}>
                  <Pencil className="h-4 w-4 mr-1.5" />
                  Editar
                </Button>
                <Button
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setConfirmarExclusao(true)}
                  title="Excluir orçamento"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </>
            )}
            {pedido ? (
              <Button onClick={() => navigate(`/pedidos/${pedido.id}`)}>
                <ShoppingCart className="h-4 w-4 mr-1.5" />
                Ver pedido #{pedido.id}
              </Button>
            ) : podeConverter && (
              <Button onClick={() => setModalConversao(true)} disabled={convertendo || salvando}>
                <ArrowRightLeft className="h-4 w-4 mr-1.5" />
                Converter em pedido
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 grid grid-cols-3 gap-5 items-start">
        <div className="col-span-2 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-4 w-4 text-brand-600" />
                Itens
                <span className="text-xs font-normal text-muted-foreground">
                  ({qtdItens} {plural(qtdItens, 'item', 'itens')})
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <TabelaItens
                itens={orcamento.itens}
                subtotal={orcamento.subtotal}
                desconto={orcamento.desconto}
                total={orcamento.total}
              />
              {orcamento.desconto > 0 && orcamento.descontoTipo === 'percentual' && (
                <p className="text-xs text-muted-foreground text-right mt-1">
                  Desconto de {Number(orcamento.descontoValor).toLocaleString('pt-BR')}% sobre o subtotal
                </p>
              )}
              {precosMudaram && (
                <p className="text-xs text-amber-600 mt-3">
                  Alguns preços do catálogo mudaram desde que este orçamento foi salvo. Ao converter (ou editar), os valores serão atualizados.
                </p>
              )}
            </CardContent>
          </Card>

          {orcamento.observacao && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-brand-600" />
                  Observações
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{orcamento.observacao}</p>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-4 w-4 text-brand-600" />
                Cliente
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <button
                type="button"
                onClick={() => navigate(`/clientes/${orcamento.idCliente}`)}
                className="flex w-full items-center gap-2 rounded-lg -mx-2 px-2 py-1.5 text-left hover:bg-accent transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate">{orcamento.clienteNome}</p>
                  {orcamento.clienteCpfCnpj && (
                    <p className="text-xs text-muted-foreground mt-0.5">{formatCpfCnpj(orcamento.clienteCpfCnpj)}</p>
                  )}
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
              </button>
              {telefone && (
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                  {formatTelefone(telefone)}
                </div>
              )}
              {orcamento.clienteEmail && (
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate">{orcamento.clienteEmail}</span>
                </div>
              )}
              {orcamento.clienteEndereco && (
                <div className="flex items-start gap-2">
                  <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                  <span className="text-xs text-muted-foreground">{formatEndereco(orcamento.clienteEndereco)}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {pedido && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4 text-brand-600" />
                  Pedido gerado
                </CardTitle>
              </CardHeader>
              <CardContent>
                <button
                  type="button"
                  onClick={() => navigate(`/pedidos/${pedido.id}`)}
                  className="flex w-full items-center gap-2 rounded-lg -mx-2 px-2 py-1.5 text-left hover:bg-accent transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      Pedido <span className="font-mono text-muted-foreground">#{pedido.id}</span>
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatDate(pedido.data)} · {formatCurrency(pedido.total)}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                </button>
                <div className="pt-2">
                  <Badge variant={pedidoCfg.variant}>{pedidoCfg.label}</Badge>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-brand-600" />
                Situação
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Validade</span>
                <span className={orcamento.vencido ? 'text-destructive font-medium' : 'font-medium'}>
                  {orcamento.validade ? formatDate(orcamento.validade) : 'Indeterminada'}
                </span>
              </div>
              {detalheValidade && (
                <p className={`text-xs ${orcamento.vencido ? 'text-destructive' : diasValidade <= 3 ? 'text-amber-600' : 'text-muted-foreground'}`}>
                  {detalheValidade}
                </p>
              )}
              {acoes.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-border">
                  {acoes.map(a => {
                    const Icon = a.icon
                    return (
                      <Button
                        key={a.status}
                        variant="outline"
                        size="sm"
                        className="w-full justify-start"
                        disabled={salvando}
                        onClick={() => mudarStatus(a.status)}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {a.label}
                      </Button>
                    )
                  })}
                </div>
              )}
              {convertido && !pedido && (
                <p className="text-xs text-muted-foreground">Orçamento convertido em pedido.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-brand-600" />
                Pagamento previsto
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-1">
              {orcamento.formaPagamento ? (
                <p className="font-medium">
                  {formaLabel(orcamento.formaPagamento)}
                  {' · '}
                  {Number(orcamento.numeroParcelas) > 1
                    ? `${orcamento.numeroParcelas}x de ~${formatCurrency(orcamento.total / orcamento.numeroParcelas)}`
                    : 'À vista'}
                </p>
              ) : (
                <p className="text-muted-foreground">A definir</p>
              )}
              {!convertido && (
                <p className="text-xs text-muted-foreground">Os vencimentos são definidos na conversão em pedido.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
