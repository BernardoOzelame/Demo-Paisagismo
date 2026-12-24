import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Loader2, FileText, Pencil, HandCoins, Undo2, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Modal } from '@/components/ui/modal'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { NumberInput } from '@/components/ui/number-input'
import { DatePicker } from '@/components/ui/date-picker'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { formatCurrency, formatDate } from '@/lib/utils'
import api from '@/services/api'

const STATUS_CONFIG = {
  pendente: { label: 'Pendente', variant: 'secondary' },
  parcial: { label: 'Parcial', variant: 'warning' },
  atrasado: { label: 'Atrasado', variant: 'destructive' },
  recebido: { label: 'Recebido', variant: 'default' },
  cancelado: { label: 'Cancelado', variant: 'destructive' },
}

const FORMAS = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  cartao: 'Cartão',
  boleto: 'Boleto',
  transferencia: 'Transferência',
  cheque: 'Cheque',
}

function hojeIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function RecebimentoModal({ saldo, salvando, onConfirmar, onClose }) {
  const [valor, setValor] = useState(saldo)
  const [dataRecebimento, setDataRecebimento] = useState(hojeIso())
  const [forma, setForma] = useState('pix')
  const [observacao, setObservacao] = useState('')
  const [erro, setErro] = useState(null)

  const valorNum = Number(valor)
  const parcial = valorNum > 0 && valorNum < saldo

  function confirmar() {
    if (!valorNum || valorNum <= 0) return setErro('Informe um valor maior que zero.')
    if (Math.round(valorNum * 100) > Math.round(saldo * 100)) {
      return setErro(`O valor não pode passar do saldo em aberto (${formatCurrency(saldo)}).`)
    }
    onConfirmar({ valor: valorNum, dataRecebimento, forma, observacao: observacao || null })
  }

  return (
    <Modal title="Registrar recebimento" subtitle={`Saldo em aberto: ${formatCurrency(saldo)}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Valor recebido *</Label>
            <NumberInput
              prefix="R$"
              value={valor}
              onValueChange={v => { setValor(v); setErro(null) }}
              decimals={2}
              fixedDecimals
              className={erro ? 'border-destructive' : ''}
            />
            {parcial && !erro && (
              <p className="text-xs text-amber-600">
                Recebimento parcial: ficam {formatCurrency((Math.round(saldo * 100) - Math.round(valorNum * 100)) / 100)} em aberto.
              </p>
            )}
            {erro && <p className="text-xs text-destructive">{erro}</p>}
          </div>
          <div className="space-y-1.5">
            <Label>Data *</Label>
            <DatePicker value={dataRecebimento} onChange={setDataRecebimento} maxDate={new Date()} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Forma *</Label>
          <Select value={forma} onValueChange={setForma}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(FORMAS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Observação</Label>
          <Textarea value={observacao} onChange={e => setObservacao(e.target.value)}
            placeholder="Ex: primeira de duas transferências" />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={confirmar} disabled={salvando}>
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Registrar'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default function DetalheContaReceber() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()

  const [conta, setConta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [modalRecebimento, setModalRecebimento] = useState(false)
  const [estornando, setEstornando] = useState(null)
  const [confirmarCancelamento, setConfirmarCancelamento] = useState(false)

  async function carregar() {
    setLoading(true)
    try {
      const { data } = await api.get(`/contas-receber/${id}`)
      setConta(data)
    } catch {
      toast({ title: 'Erro', description: 'Conta não encontrada.', variant: 'destructive' })
      navigate('/contas-receber')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  async function executar(acao, mensagem) {
    setSalvando(true)
    try {
      const { data } = await acao()
      setConta(data)
      toast({ title: mensagem })
      return true
    } catch (err) {
      toast({ title: 'Erro', description: err.response?.data?.erro, variant: 'destructive' })
      return false
    } finally {
      setSalvando(false)
    }
  }

  async function registrarRecebimento(corpo) {
    if (await executar(() => api.post(`/contas-receber/${id}/recebimentos`, corpo), 'Recebimento registrado!')) {
      setModalRecebimento(false)
    }
  }

  async function estornar() {
    await executar(() => api.delete(`/contas-receber/${id}/recebimentos/${estornando.id}`), 'Recebimento estornado.')
    setEstornando(null)
  }

  async function cancelar() {
    await executar(() => api.patch(`/contas-receber/${id}/cancelar`), 'Conta cancelada.')
    setConfirmarCancelamento(false)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!conta) return null

  const cfg = STATUS_CONFIG[conta.status] ?? STATUS_CONFIG.pendente
  const aberta = conta.statusGravado === 'pendente' || conta.statusGravado === 'parcial'
  const progresso = conta.valor > 0 ? Math.min(100, (conta.valorRecebido / conta.valor) * 100) : 0

  return (
    <div className="min-h-screen bg-background">
      {modalRecebimento && (
        <RecebimentoModal
          saldo={conta.saldo}
          salvando={salvando}
          onConfirmar={registrarRecebimento}
          onClose={() => setModalRecebimento(false)}
        />
      )}

      <ConfirmDialog
        open={!!estornando}
        title="Estornar recebimento?"
        description={estornando && (
          <>O recebimento de <strong>{formatCurrency(estornando.valor)}</strong> em {formatDate(estornando.dataRecebimento)} será apagado e o valor volta para o saldo em aberto.</>
        )}
        confirmLabel="Estornar"
        variant="destructive"
        onConfirm={estornar}
        onClose={() => setEstornando(null)}
      />

      <ConfirmDialog
        open={confirmarCancelamento}
        title="Cancelar esta conta?"
        description="A conta será marcada como cancelada e sai do total em aberto."
        confirmLabel="Cancelar conta"
        variant="destructive"
        onConfirm={cancelar}
        onClose={() => setConfirmarCancelamento(false)}
      />

      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/contas-receber')}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-sm font-semibold leading-none">Conta a receber</h1>
              <p className="text-xs text-muted-foreground mt-1">#{conta.id}</p>
            </div>
            <Badge variant={cfg.variant}>{cfg.label}</Badge>
          </div>
          <div className="flex items-center gap-2">
            {aberta && (
              <Button variant="outline" onClick={() => navigate(`/contas-receber/${id}/editar`)}>
                <Pencil className="h-4 w-4 mr-1" />
                Editar
              </Button>
            )}
            {aberta && (
              <Button disabled={salvando} onClick={() => setModalRecebimento(true)}>
                <HandCoins className="h-4 w-4 mr-1" />
                Receber
              </Button>
            )}
            {conta.statusGravado === 'pendente' && (
              <Button variant="destructive" disabled={salvando} onClick={() => setConfirmarCancelamento(true)}>
                Cancelar
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 space-y-5">
        <div className="grid grid-cols-3 gap-5">
          <Card className="col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-brand-600" />
                Dados da conta
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground text-xs">Descrição</p>
                  <p className="font-medium">{conta.descricao}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Cliente</p>
                  {conta.idCliente
                    ? <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => navigate(`/clientes/${conta.idCliente}`)}>{conta.clienteNome}</button>
                    : <p className="font-medium">—</p>}
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Vencimento</p>
                  <p className="font-medium">{formatDate(conta.dataVencimento)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Categoria</p>
                  <p className="font-medium">{conta.categoriaNome ?? '—'}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Projeto</p>
                  {conta.idProjeto
                    ? <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => navigate(`/projetos/${conta.idProjeto}`)}>{conta.projetoNome ?? `Projeto #${conta.idProjeto}`}</button>
                    : <p className="font-medium">—</p>}
                </div>
                {conta.idPedido && (
                  <div>
                    <p className="text-muted-foreground text-xs">Origem</p>
                    <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => navigate(`/pedidos/${conta.idPedido}`)}>
                      Pedido #{conta.idPedido}
                    </button>
                  </div>
                )}
              </div>
              {conta.observacao && (
                <div className="pt-2 border-t border-border">
                  <p className="text-xs text-muted-foreground mb-1">Observação</p>
                  <p className="text-sm whitespace-pre-wrap">{conta.observacao}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-brand-600" />
                Saldo
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Valor</span>
                <span className="font-medium tabular-nums">{formatCurrency(conta.valor)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Recebido</span>
                <span className="font-medium tabular-nums text-brand-700">{formatCurrency(conta.valorRecebido)}</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden" aria-hidden>
                <div className="h-full bg-brand-600 transition-all" style={{ width: `${progresso}%` }} />
              </div>
              <div className="flex justify-between pt-1 border-t border-border">
                <span className="text-muted-foreground">Em aberto</span>
                <span className="font-semibold tabular-nums">
                  {conta.statusGravado === 'cancelado' ? '—' : formatCurrency(conta.saldo)}
                </span>
              </div>
              {conta.dataRecebimento && (
                <p className="text-xs text-muted-foreground">Quitada em {formatDate(conta.dataRecebimento)}</p>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HandCoins className="h-4 w-4 text-brand-600" />
              Recebimentos
            </CardTitle>
          </CardHeader>
          <CardContent>
            {conta.recebimentos.length === 0
              ? <p className="text-sm text-muted-foreground">Nenhum recebimento registrado.</p>
              : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b-2 border-border">
                      {['Data', 'Forma', 'Valor', 'Observação', 'Registrado por', ''].map((h, i) => (
                        <th key={i} className="text-left py-2 text-xs font-medium text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {conta.recebimentos.map(r => (
                      <tr key={r.id} className="border-b border-border last:border-0">
                        <td className="py-2.5">{formatDate(r.dataRecebimento)}</td>
                        <td className="py-2.5">{FORMAS[r.forma] ?? r.forma}</td>
                        <td className="py-2.5 tabular-nums font-medium">{formatCurrency(r.valor)}</td>
                        <td className="py-2.5 text-muted-foreground">{r.observacao ?? '—'}</td>
                        <td className="py-2.5 text-muted-foreground">{r.usuarioNome ?? '—'}</td>
                        <td className="py-2.5 text-right">
                          {conta.statusGravado !== 'cancelado' && (
                            <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={salvando}
                              onClick={() => setEstornando(r)}>
                              <Undo2 className="h-3 w-3 mr-1" />
                              Estornar
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
