import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Loader2, ShoppingCart, Package, Receipt } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NumberInput } from '@/components/ui/number-input'
import { DatePicker } from '@/components/ui/date-picker'
import ClienteSearch from '@/components/ui/cliente-search'
import ProdutoSearch from '@/components/ui/produto-search'
import { ItensEditaveis } from '@/components/ui/itens-editaveis'
import { PagamentoModal } from '@/components/ui/pagamento-modal'
import { useToast } from '@/components/ui/toast'
import { formatCurrency } from '@/lib/utils'
import { calcularTotais, hojeIso, itemDeProduto, itensParaPayload, mensagemErro } from '@/lib/pedidoStatus'
import api from '@/services/api'

const MAX_ITENS = 200

export default function NovoPedido() {
  const navigate = useNavigate()
  const toast = useToast()

  const [cliente, setCliente] = useState(null)
  const [data, setData] = useState(hojeIso())
  const [itens, setItens] = useState([])
  const [descontoTipo, setDescontoTipo] = useState('valor')
  const [descontoValor, setDescontoValor] = useState('')
  const [observacao, setObservacao] = useState('')
  const [errors, setErrors] = useState({})
  const [modalPagamento, setModalPagamento] = useState(false)
  const [salvando, setSalvando] = useState(false)

  const totais = calcularTotais(itens, descontoTipo, descontoValor)

  function adicionarProduto(produto) {
    setErrors(e => ({ ...e, itens: null }))
    if (itens.length >= MAX_ITENS && !itens.some(i => i.idProduto === produto.id)) {
      toast({ title: `Limite de ${MAX_ITENS} itens por pedido.`, variant: 'destructive' })
      return
    }
    setItens(prev => {
      const existente = prev.find(i => i.idProduto === produto.id)
      if (existente) {
        // Produto repetido soma na quantidade em vez de abrir outra linha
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
    if (!data) e.data = 'Informe a data.'
    if (!itens.length) e.itens = 'Adicione ao menos um produto.'
    else if (itens.some(i => !(Number(i.quantidade) > 0))) e.itens = 'Todas as quantidades devem ser maiores que zero.'
    const desc = Number(descontoValor) || 0
    if (desc < 0) e.desconto = 'O desconto não pode ser negativo.'
    else if (descontoTipo === 'percentual' && desc > 100) e.desconto = 'O percentual não pode passar de 100%.'
    else if (itens.length && totais.desconto > totais.subtotal) e.desconto = 'O desconto não pode ser maior que o subtotal.'
    if (!e.itens && !e.desconto && totais.total <= 0) e.desconto = 'O total do pedido deve ser maior que zero.'
    setErrors(e)
    return !Object.keys(e).length
  }

  function continuar() {
    if (validar()) setModalPagamento(true)
  }

  async function salvar(pagamento) {
    setSalvando(true)
    try {
      const payload = {
        idCliente: cliente.id,
        data,
        descontoTipo,
        descontoValor: Number(descontoValor) || 0,
        observacao: observacao.trim() || null,
        itens: itensParaPayload(itens),
        pagamento,
      }
      const { data: pedido } = await api.post('/pedidos', payload)
      toast({ title: 'Pedido criado!' })
      navigate(`/pedidos/${pedido.id}`)
    } catch (err) {
      setModalPagamento(false)
      toast({ title: 'Erro ao criar pedido', description: mensagemErro(err), variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      {modalPagamento && (
        <PagamentoModal
          total={totais.total}
          salvando={salvando}
          title="Pagamento do pedido"
          subtitle={cliente?.nome}
          descricao="O valor final é recalculado pelo servidor com os preços atuais do catálogo."
          confirmLabel="Criar pedido"
          onConfirm={salvar}
          onClose={() => setModalPagamento(false)}
        />
      )}

      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/pedidos')}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h1 className="text-sm font-semibold">Novo pedido</h1>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate('/pedidos')}>Cancelar</Button>
            <Button onClick={continuar} disabled={salvando}>
              {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Continuar'}
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 grid grid-cols-3 gap-5">
        <div className="col-span-2 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-brand-600" />
                Dados do pedido
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="col-span-2 space-y-1.5">
                  <Label>Cliente *</Label>
                  <ClienteSearch value={cliente} onChange={c => { setCliente(c); setErrors(e => ({ ...e, cliente: null })) }} />
                  {errors.cliente && <p className="text-xs text-destructive">{errors.cliente}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label>Data *</Label>
                  <DatePicker value={data} onChange={v => { setData(v); setErrors(e => ({ ...e, data: null })) }} />
                  {errors.data && <p className="text-xs text-destructive">{errors.data}</p>}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Observação</Label>
                <Textarea value={observacao} onChange={e => setObservacao(e.target.value)}
                  placeholder="Ex: entrega no período da manhã..." />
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
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="sticky top-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-brand-600" />
                Resumo
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="space-y-1.5">
                <Label>Desconto</Label>
                <div className="flex gap-2">
                  <div className="flex rounded-lg border border-input overflow-hidden shrink-0">
                    {[{ v: 'valor', l: 'R$' }, { v: 'percentual', l: '%' }].map(opt => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() => { setDescontoTipo(opt.v); setErrors(e => ({ ...e, desconto: null })) }}
                        className={`px-3 text-xs h-9 transition-colors ${descontoTipo === opt.v
                          ? 'bg-brand-600 text-white'
                          : 'bg-transparent text-muted-foreground hover:bg-accent'}`}
                      >
                        {opt.l}
                      </button>
                    ))}
                  </div>
                  <NumberInput
                    value={descontoValor}
                    onValueChange={v => { setDescontoValor(v); setErrors(e => ({ ...e, desconto: null })) }}
                    decimals={2}
                    fixedDecimals={descontoTipo === 'valor'}
                    placeholder={descontoTipo === 'valor' ? '0,00' : '0'}
                    wrapperClassName="flex-1"
                    className={errors.desconto ? 'border-destructive' : ''}
                  />
                </div>
                {errors.desconto && <p className="text-xs text-destructive">{errors.desconto}</p>}
              </div>

              <div className="space-y-2 pt-3 border-t border-border">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(totais.subtotal)}</span>
                </div>
                {totais.desconto > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Desconto</span>
                    <span className="tabular-nums text-destructive">− {formatCurrency(totais.desconto)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-border">
                  <span className="font-semibold">Total</span>
                  <span className="font-semibold tabular-nums text-brand-600 text-base">{formatCurrency(totais.total)}</span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Prévia com os preços de venda do catálogo. O estoque é baixado ao criar o pedido.
              </p>
              <Button className="w-full" onClick={continuar} disabled={salvando}>
                Continuar para pagamento
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
