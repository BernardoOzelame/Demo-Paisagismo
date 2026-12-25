import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ChevronLeft, Loader2, Printer, Package, Wallet, CalendarClock, User, FileText, XCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { TabelaItens } from '@/components/ui/tabela-itens'
import { useToast } from '@/components/ui/toast'
import { formatCurrency, formatDate, formatTelefone } from '@/lib/utils'
import {
  STATUS_PEDIDO, STATUS_PEDIDO_FLUXO, statusPedidoConfig, statusPagamentoConfig,
  statusParcelaConfig, formaLabel, formatCpfCnpj, formatEndereco, mensagemErro,
} from '@/lib/pedidoStatus'
import api from '@/services/api'

export default function DetalhePedido() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()

  const [pedido, setPedido] = useState(null)
  const [loading, setLoading] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [confirmarCancelamento, setConfirmarCancelamento] = useState(false)

  useEffect(() => {
    setLoading(true)
    api.get(`/pedidos/${id}`)
      .then(({ data }) => setPedido(data))
      .catch(() => {
        toast({ title: 'Pedido não encontrado.', variant: 'destructive' })
        navigate('/pedidos')
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  async function alterarStatus(status) {
    setSalvando(true)
    try {
      const { data } = await api.patch(`/pedidos/${id}/status`, { status })
      setPedido(data)
      toast({ title: 'Situação atualizada!' })
    } catch (err) {
      toast({ title: 'Erro ao alterar a situação', description: mensagemErro(err), variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function cancelar() {
    // O ConfirmDialog fecha sozinho após onConfirm; o erro vai para o toast
    try {
      const { data } = await api.patch(`/pedidos/${id}/cancelar`)
      setPedido(data)
      toast({ title: 'Pedido cancelado.', description: 'O estoque foi devolvido e as parcelas canceladas.' })
    } catch (err) {
      toast({ title: 'Não foi possível cancelar', description: mensagemErro(err), variant: 'destructive' })
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!pedido) return null

  const cancelado = pedido.status === 'cancelado'
  const sts = statusPedidoConfig(pedido.status)
  const pgto = statusPagamentoConfig(pedido.statusPagamento)
  const StatusIcon = sts.icon
  // "atendido" pode vir das parcelas (todas recebidas) sem estar gravado: aí a
  // situação é consequência do pagamento e só muda se um recebimento for estornado.
  const atendidoPeloPagamento = pedido.status === 'atendido' && pedido.statusGravado !== 'atendido'
  const saldo = Math.max(0, Math.round((Number(pedido.total) - Number(pedido.totalRecebido || 0)) * 100) / 100)
  const progresso = pedido.total > 0 ? Math.min(100, (Number(pedido.totalRecebido || 0) / pedido.total) * 100) : 0
  const parcelas = pedido.parcelas ?? []
  const endereco = formatEndereco(pedido.clienteEndereco)

  return (
    <div className="min-h-screen bg-background">
      <ConfirmDialog
        open={confirmarCancelamento}
        title="Cancelar este pedido?"
        description={(
          <>
            O estoque dos itens será devolvido e as parcelas em aberto serão canceladas.
            Se alguma parcela já tiver recebimento, estorne-o antes em Contas a receber.
            Essa ação não pode ser desfeita.
          </>
        )}
        confirmLabel="Cancelar pedido"
        cancelLabel="Voltar"
        variant="destructive"
        onConfirm={cancelar}
        onClose={() => setConfirmarCancelamento(false)}
      />

      {/* Header */}
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/pedidos')}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-sm font-semibold leading-none">Pedido #{pedido.id}</h1>
              <p className="text-xs text-muted-foreground mt-1">{pedido.clienteNome} · {formatDate(pedido.data)}</p>
            </div>
            <Badge variant={sts.variant}>{sts.label}</Badge>
            <Badge variant={pgto.variant}>Pgto. {pgto.label.toLowerCase()}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => navigate(`/pedidos/${id}/imprimir`)}>
              <Printer className="h-4 w-4 mr-1" />
              Imprimir
            </Button>
            {!cancelado && (
              <Button variant="destructive" disabled={salvando} onClick={() => setConfirmarCancelamento(true)}>
                <XCircle className="h-4 w-4 mr-1" />
                Cancelar pedido
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 grid grid-cols-3 gap-5">
        {/* Coluna principal */}
        <div className="col-span-2 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-4 w-4 text-brand-600" />
                Itens
              </CardTitle>
            </CardHeader>
            <CardContent>
              <TabelaItens
                itens={pedido.itens}
                subtotal={pedido.subtotal}
                desconto={pedido.desconto}
                total={pedido.total}
              />
              {pedido.desconto > 0 && pedido.descontoTipo === 'percentual' && (
                <p className="text-xs text-muted-foreground text-right mt-1">
                  Desconto de {Number(pedido.descontoValor).toLocaleString('pt-BR')}% sobre o subtotal
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-brand-600" />
                Parcelas
                <span className="text-xs font-normal text-muted-foreground">· {formaLabel(pedido.formaPagamento)}</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {parcelas.length === 0
                ? <p className="text-sm text-muted-foreground">Nenhuma parcela.</p>
                : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b-2 border-border">
                        {['Parcela', 'Vencimento', 'Valor', 'Recebido', 'Saldo', 'Status'].map((h, i) => (
                          <th key={h} className={`py-2 text-xs font-medium text-muted-foreground ${i >= 2 && i <= 4 ? 'text-right' : 'text-left'} ${i === 5 ? 'pl-4' : ''}`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {parcelas.map((p, i) => {
                        const cfg = statusParcelaConfig(p.status)
                        return (
                          <tr
                            key={p.id}
                            onClick={() => navigate(`/contas-receber/${p.id}`)}
                            className="border-b border-border last:border-0 hover:bg-accent/40 cursor-pointer transition-colors"
                            title="Abrir conta a receber"
                          >
                            <td className="py-2.5">
                              <span className="font-medium text-brand-700 hover:underline">{i + 1}/{parcelas.length}</span>
                            </td>
                            <td className={`py-2.5 ${p.status === 'atrasado' ? 'text-red-600 font-medium' : ''}`}>
                              {formatDate(p.dataVencimento)}
                              {p.dataRecebimento && (
                                <p className="text-xs text-muted-foreground font-normal">Recebida em {formatDate(p.dataRecebimento)}</p>
                              )}
                            </td>
                            <td className="py-2.5 text-right tabular-nums font-medium">{formatCurrency(p.valor)}</td>
                            <td className="py-2.5 text-right tabular-nums text-brand-700">{formatCurrency(p.valorRecebido)}</td>
                            <td className="py-2.5 text-right tabular-nums">
                              {p.status === 'cancelado' ? <span className="text-muted-foreground">—</span> : formatCurrency(p.saldo)}
                            </td>
                            <td className="py-2.5 pl-4"><Badge variant={cfg.variant}>{cfg.label}</Badge></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              {!cancelado && parcelas.some(p => p.status !== 'recebido' && p.status !== 'cancelado') && (
                <p className="text-xs text-muted-foreground mt-3">
                  Os recebimentos são registrados em cada parcela (Contas a receber). Quando todas forem recebidas, o pedido vira “Atendido”.
                </p>
              )}
            </CardContent>
          </Card>

          {pedido.observacao && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-brand-600" />
                  Observação
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{pedido.observacao}</p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Lateral */}
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <StatusIcon className="h-4 w-4 text-brand-600" />
                Situação
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {cancelado ? (
                <>
                  <Badge variant="destructive">Cancelado</Badge>
                  {pedido.dataCancelamento && (
                    <p className="text-xs text-muted-foreground">Cancelado em {formatDate(pedido.dataCancelamento)}</p>
                  )}
                </>
              ) : (
                <Select value={pedido.status} onValueChange={alterarStatus} disabled={salvando || atendidoPeloPagamento}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUS_PEDIDO_FLUXO.map(s => (
                      <SelectItem key={s} value={s}>{STATUS_PEDIDO[s].label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <p className="text-xs text-muted-foreground">
                {atendidoPeloPagamento
                  ? 'Todas as parcelas foram recebidas. Para mudar a situação, estorne um recebimento.'
                  : sts.descricao}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-brand-600" />
                Pagamento
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total</span>
                <span className="font-medium tabular-nums">{formatCurrency(pedido.total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Recebido</span>
                <span className="font-medium tabular-nums text-brand-700">{formatCurrency(pedido.totalRecebido)}</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden" aria-hidden>
                <div className="h-full bg-brand-600 transition-all" style={{ width: `${progresso}%` }} />
              </div>
              <div className="flex justify-between pt-1 border-t border-border">
                <span className="text-muted-foreground">Em aberto</span>
                <span className="font-semibold tabular-nums">{cancelado ? '—' : formatCurrency(saldo)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status</span>
                <Badge variant={pgto.variant}>{pgto.label}</Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-4 w-4 text-brand-600" />
                Cliente
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              <button type="button" className="font-medium text-brand-700 hover:underline text-left"
                onClick={() => navigate(`/clientes/${pedido.idCliente}`)}>
                {pedido.clienteNome}
              </button>
              {pedido.clienteCpfCnpj && <p className="text-xs text-muted-foreground">{formatCpfCnpj(pedido.clienteCpfCnpj)}</p>}
              {(pedido.clienteTelefone || pedido.clienteWhatsapp) && (
                <p className="text-xs text-muted-foreground">{formatTelefone(pedido.clienteTelefone || pedido.clienteWhatsapp)}</p>
              )}
              {pedido.clienteEmail && <p className="text-xs text-muted-foreground">{pedido.clienteEmail}</p>}
              {endereco && <p className="text-xs text-muted-foreground">{endereco}</p>}
            </CardContent>
          </Card>

          {pedido.idOrcamento && (
            <Card>
              <CardContent className="pt-5 text-sm">
                <p className="text-xs text-muted-foreground">Origem</p>
                <button type="button" className="font-medium text-brand-700 hover:underline"
                  onClick={() => navigate(`/orcamentos/${pedido.idOrcamento}`)}>
                  Orçamento #{pedido.idOrcamento}
                </button>
              </CardContent>
            </Card>
          )}

          <p className="text-xs text-muted-foreground px-1">Criado em {formatDate(pedido.created_at)}</p>
        </div>
      </div>
    </div>
  )
}
