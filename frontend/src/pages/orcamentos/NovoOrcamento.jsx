import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Loader2, Package, User, CreditCard, FileText, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NumberInput } from '@/components/ui/number-input'
import { DatePicker } from '@/components/ui/date-picker'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import ClienteSearch from '@/components/ui/cliente-search'
import ProdutoSearch from '@/components/ui/produto-search'
import { ItensEditaveis } from '@/components/ui/itens-editaveis'
import { useToast } from '@/components/ui/toast'
import { formatCurrency } from '@/lib/utils'
import {
  FORMAS, hojeIso, calcularTotais, itemDeProduto, itemDeItemSalvo, itensParaPayload, mensagemErro,
} from '@/lib/pedidoStatus'
import api from '@/services/api'

const VALIDADE_PADRAO_DIAS = 15
const SEM_FORMA = 'nenhuma'

function somarDias(iso, dias) {
  const [a, m, d] = iso.split('-').map(Number)
  const data = new Date(a, m - 1, d + dias)
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
}

function Alternador({ value, onChange, opcoes }) {
  return (
    <div className="inline-flex rounded-lg border border-input p-0.5 bg-secondary/40">
      {opcoes.map(o => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`h-7 px-3 rounded-md text-xs transition-colors ${value === o.value
            ? 'bg-card shadow-sm font-medium text-foreground'
            : 'text-muted-foreground hover:text-foreground'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export default function NovoOrcamento() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const isEdit = Boolean(id)

  const [loading, setLoading] = useState(isEdit)
  const [salvando, setSalvando] = useState(false)
  const [errors, setErrors] = useState({})
  const [bloqueado, setBloqueado] = useState(null) // orçamento convertido: { idPedido }

  const hoje = hojeIso()
  const [cliente, setCliente] = useState(null)
  const [data, setData] = useState(hoje)
  const [validade, setValidade] = useState(somarDias(hoje, VALIDADE_PADRAO_DIAS))
  const [status, setStatus] = useState('rascunho')
  const [formaPagamento, setFormaPagamento] = useState(SEM_FORMA)
  const [numeroParcelas, setNumeroParcelas] = useState('1')
  const [descontoTipo, setDescontoTipo] = useState('valor')
  const [descontoValor, setDescontoValor] = useState('')
  const [observacao, setObservacao] = useState('')
  const [itens, setItens] = useState([])

  useEffect(() => {
    if (!isEdit) return
    api.get(`/orcamentos/${id}`)
      .then(({ data: o }) => {
        if (o.status === 'convertido') {
          setBloqueado({ idPedido: o.pedido?.id ?? null })
          return
        }
        setCliente({ id: o.idCliente, nome: o.clienteNome })
        setData(o.data ? String(o.data).slice(0, 10) : hoje)
        setValidade(o.validade ? String(o.validade).slice(0, 10) : '')
        setStatus(o.status)
        setFormaPagamento(o.formaPagamento || SEM_FORMA)
        setNumeroParcelas(String(o.numeroParcelas ?? 1))
        setDescontoTipo(o.descontoTipo === 'percentual' ? 'percentual' : 'valor')
        setDescontoValor(Number(o.descontoValor) > 0 ? String(o.descontoValor) : '')
        setObservacao(o.observacao ?? '')
        setItens((o.itens ?? []).map(itemDeItemSalvo))
      })
      .catch(() => {
        toast({ title: 'Orçamento não encontrado.', variant: 'destructive' })
        navigate('/orcamentos')
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const totais = calcularTotais(itens, descontoTipo, descontoValor)

  function adicionarProduto(produto) {
    setErrors(e => ({ ...e, itens: null }))
    setItens(prev => {
      const existente = prev.find(i => i.idProduto === produto.id)
      if (existente) {
        return prev.map(i => i.idProduto === produto.id
          ? { ...i, quantidade: String((Number(i.quantidade) || 0) + 1) }
          : i)
      }
      return [...prev, itemDeProduto(produto)]
    })
  }

  function atualizarItem(idProduto, campo, valor) {
    setItens(prev => prev.map(i => i.idProduto === idProduto ? { ...i, [campo]: valor } : i))
  }

  function removerItem(idProduto) {
    setItens(prev => prev.filter(i => i.idProduto !== idProduto))
  }

  function validar() {
    const e = {}
    if (!cliente) e.cliente = 'Selecione o cliente.'
    if (!itens.length) e.itens = 'Adicione pelo menos um produto.'
    else if (itens.length > 200) e.itens = 'O orçamento aceita no máximo 200 itens.'
    else if (itens.some(i => !(Number(i.quantidade) > 0))) e.itens = 'Todas as quantidades devem ser maiores que zero.'
    if (validade && data && validade < data) e.validade = 'A validade não pode ser anterior à data.'
    const dv = Number(descontoValor) || 0
    if (dv < 0) e.desconto = 'O desconto não pode ser negativo.'
    else if (descontoTipo === 'percentual' && dv > 100) e.desconto = 'O percentual não pode passar de 100%.'
    else if (itens.length && totais.desconto > totais.subtotal) e.desconto = 'O desconto não pode ser maior que o subtotal.'
    else if (itens.length && !e.itens && totais.total <= 0) e.desconto = 'O total precisa ser maior que zero.'
    const np = Number(numeroParcelas)
    if (formaPagamento !== SEM_FORMA && !(Number.isInteger(np) && np >= 1 && np <= 60)) {
      e.numeroParcelas = 'De 1 a 60 parcelas.'
    }
    setErrors(e)
    return !Object.keys(e).length
  }

  async function handleSalvar() {
    if (!validar()) return
    setSalvando(true)
    try {
      const temForma = formaPagamento !== SEM_FORMA
      const payload = {
        idCliente: cliente.id,
        data: data || undefined,
        validade: validade || null,
        descontoTipo,
        descontoValor: Number(descontoValor) || 0,
        formaPagamento: temForma ? formaPagamento : null,
        numeroParcelas: temForma ? Number(numeroParcelas) : null,
        observacao: observacao.trim() || null,
        itens: itensParaPayload(itens),
      }
      if (isEdit) {
        await api.put(`/orcamentos/${id}`, payload)
        toast({ title: 'Orçamento atualizado!' })
        navigate(`/orcamentos/${id}`)
      } else {
        const { data: criado } = await api.post('/orcamentos', { ...payload, status })
        toast({ title: 'Orçamento criado!' })
        navigate(`/orcamentos/${criado.id}`)
      }
    } catch (err) {
      toast({ title: 'Erro ao salvar', description: mensagemErro(err), variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const voltar = () => navigate(isEdit ? `/orcamentos/${id}` : '/orcamentos')

  if (bloqueado) {
    return (
      <div className="max-w-xl mx-auto px-6 py-16">
        <Card>
          <CardContent className="pt-6 text-center space-y-3">
            <Lock className="h-8 w-8 mx-auto text-muted-foreground/50" />
            <p className="text-sm font-medium">Este orçamento já foi convertido em pedido e não pode mais ser editado.</p>
            <div className="flex justify-center gap-2 pt-2">
              <Button variant="outline" onClick={voltar}>Voltar ao orçamento</Button>
              {bloqueado.idPedido && (
                <Button onClick={() => navigate(`/pedidos/${bloqueado.idPedido}`)}>Ver pedido #{bloqueado.idPedido}</Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={voltar}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h1 className="text-sm font-semibold">
              {isEdit ? <>Editando orçamento <span className="font-mono text-muted-foreground">#{id}</span></> : 'Novo orçamento'}
            </h1>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={voltar}>Cancelar</Button>
            <Button onClick={handleSalvar} disabled={salvando}>
              {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 grid grid-cols-3 gap-5 items-start">
        <div className="col-span-2 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-4 w-4 text-brand-600" />
                Dados do orçamento
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Cliente *</Label>
                <ClienteSearch value={cliente} onChange={c => { setCliente(c); setErrors(e => ({ ...e, cliente: null })) }} />
                {errors.cliente && <p className="text-xs text-destructive">{errors.cliente}</p>}
              </div>

              <div className={`grid gap-4 ${isEdit ? 'grid-cols-2' : 'grid-cols-3'}`}>
                <div className="space-y-1.5">
                  <Label>Data</Label>
                  <DatePicker value={data} onChange={setData} />
                </div>
                <div className="space-y-1.5">
                  <Label>Validade</Label>
                  <DatePicker
                    value={validade}
                    onChange={v => { setValidade(v); setErrors(e => ({ ...e, validade: null })) }}
                    minDate={data ? new Date(data + 'T00:00:00') : undefined}
                  />
                  {errors.validade && <p className="text-xs text-destructive">{errors.validade}</p>}
                </div>
                {!isEdit && (
                  <div className="space-y-1.5">
                    <Label>Status inicial</Label>
                    <Select value={status} onValueChange={setStatus}>
                      <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="rascunho">Rascunho</SelectItem>
                        <SelectItem value="enviado">Enviado</SelectItem>
                        <SelectItem value="aprovado">Aprovado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-4 w-4 text-brand-600" />
                Itens
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ProdutoSearch onAdd={adicionarProduto} />
              <ItensEditaveis itens={itens} onAtualizar={atualizarItem} onRemover={removerItem} />
              {errors.itens && <p className="text-xs text-destructive">{errors.itens}</p>}
              {isEdit && itens.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Ao salvar, os preços são atualizados conforme o catálogo atual.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-brand-600" />
                Observação
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                value={observacao}
                onChange={e => setObservacao(e.target.value)}
                placeholder="Condições, prazo de execução, detalhes para o cliente..."
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5 sticky top-24">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-brand-600" />
                Pagamento previsto
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label>Forma</Label>
                <Select value={formaPagamento} onValueChange={setFormaPagamento}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SEM_FORMA}>A definir</SelectItem>
                    {FORMAS.map(f => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {formaPagamento !== SEM_FORMA && (
                <div className="space-y-1.5">
                  <Label>Parcelas</Label>
                  <NumberInput
                    value={numeroParcelas}
                    onValueChange={v => { setNumeroParcelas(v); setErrors(e => ({ ...e, numeroParcelas: null })) }}
                    decimals={0}
                    className={errors.numeroParcelas ? 'border-destructive' : ''}
                  />
                  {errors.numeroParcelas && <p className="text-xs text-destructive">{errors.numeroParcelas}</p>}
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                É apenas a intenção. Os vencimentos são definidos ao converter em pedido.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Totais</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="tabular-nums">{formatCurrency(totais.subtotal)}</span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Desconto</Label>
                  <Alternador
                    value={descontoTipo}
                    onChange={v => { setDescontoTipo(v); setErrors(e => ({ ...e, desconto: null })) }}
                    opcoes={[{ value: 'valor', label: 'R$' }, { value: 'percentual', label: '%' }]}
                  />
                </div>
                <NumberInput
                  prefix={descontoTipo === 'valor' ? 'R$' : '%'}
                  placeholder="0,00"
                  value={descontoValor}
                  onValueChange={v => { setDescontoValor(v); setErrors(e => ({ ...e, desconto: null })) }}
                  decimals={2}
                  fixedDecimals={descontoTipo === 'valor'}
                  className={errors.desconto ? 'border-destructive' : ''}
                />
                {errors.desconto && <p className="text-xs text-destructive">{errors.desconto}</p>}
                {descontoTipo === 'percentual' && totais.desconto > 0 && (
                  <p className="text-xs text-muted-foreground">= {formatCurrency(totais.desconto)}</p>
                )}
              </div>

              <div className="flex justify-between pt-2 border-t border-border">
                <span className="font-semibold">Total</span>
                <span className="font-semibold text-brand-600 tabular-nums">{formatCurrency(totais.total)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Prévia com os preços do catálogo. O valor final é calculado ao salvar.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
