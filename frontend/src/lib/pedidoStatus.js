import { Clock, AlertCircle, CheckCircle2, XCircle } from 'lucide-react'

// ─────────────────────────────────────────────────────────────
// Fonte única dos rótulos e badges de orçamentos e pedidos.
// Listagem, detalhe e impressão importam daqui para que o
// vocabulário seja o mesmo em todas as telas.
// ─────────────────────────────────────────────────────────────

// Situação do pedido: definida pelo usuário, exceto "atendido",
// que o backend calcula sozinho quando todas as parcelas são recebidas.
export const STATUS_PEDIDO = {
  emAberto: {
    label: 'Em aberto',
    variant: 'secondary',
    icon: Clock,
    descricao: 'Pedido criado, ainda sem providências.',
  },
  aguardandoPagamento: {
    label: 'Aguardando pgto.',
    variant: 'warning',
    icon: AlertCircle,
    descricao: 'Aguardando o cliente quitar o pedido.',
  },
  atendido: {
    label: 'Atendido',
    variant: 'default',
    icon: CheckCircle2,
    descricao: 'Pedido concluído. Vira "atendido" sozinho quando todas as parcelas são recebidas.',
  },
  cancelado: {
    label: 'Cancelado',
    variant: 'destructive',
    icon: XCircle,
    descricao: 'Pedido cancelado. O estoque foi devolvido e as parcelas canceladas.',
  },
}

// Situações que o usuário pode escolher manualmente.
export const STATUS_PEDIDO_FLUXO = ['emAberto', 'aguardandoPagamento', 'atendido']

// Status de pagamento: calculado pelo backend a partir das parcelas.
export const STATUS_PAGAMENTO = {
  pendente: { label: 'Pendente', variant: 'secondary' },
  parcial: { label: 'Parcial', variant: 'warning' },
  pago: { label: 'Pago', variant: 'default' },
  atrasado: { label: 'Atrasado', variant: 'destructive' },
  cancelado: { label: 'Cancelado', variant: 'destructive' },
}

// Status de cada parcela (conta a receber).
export const STATUS_PARCELA = {
  pendente: { label: 'Pendente', variant: 'secondary' },
  parcial: { label: 'Parcial', variant: 'warning' },
  atrasado: { label: 'Atrasado', variant: 'destructive' },
  recebido: { label: 'Recebido', variant: 'default' },
  cancelado: { label: 'Cancelado', variant: 'destructive' },
}

export const STATUS_ORCAMENTO = {
  rascunho: { label: 'Rascunho', variant: 'secondary' },
  enviado: { label: 'Enviado', variant: 'warning' },
  aprovado: { label: 'Aprovado', variant: 'success' },
  convertido: { label: 'Convertido', variant: 'default' },
  cancelado: { label: 'Recusado', variant: 'destructive' },
}

export const FORMAS = [
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'pix', label: 'Pix' },
  { value: 'cartao', label: 'Cartão' },
  { value: 'boleto', label: 'Boleto' },
  { value: 'transferencia', label: 'Transferência' },
  { value: 'cheque', label: 'Cheque' },
]

export function formaLabel(forma) {
  return FORMAS.find(f => f.value === forma)?.label ?? forma ?? '—'
}

export function statusPedidoConfig(status) {
  return STATUS_PEDIDO[status] ?? { label: status, variant: 'secondary', icon: AlertCircle, descricao: '' }
}

export function statusPagamentoConfig(status) {
  return STATUS_PAGAMENTO[status] ?? { label: status, variant: 'secondary' }
}

export function statusParcelaConfig(status) {
  return STATUS_PARCELA[status] ?? { label: status, variant: 'secondary' }
}

export function statusOrcamentoConfig(status) {
  return STATUS_ORCAMENTO[status] ?? { label: status, variant: 'secondary' }
}

// ─── Utilitários compartilhados pelas telas de venda ─────────

export function hojeIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Prévia dos totais na tela. O valor que vale é sempre o calculado pelo
 * servidor (que relê os preços do catálogo); aqui é só para o usuário ter
 * noção do total enquanto monta o pedido/orçamento.
 */
export function calcularTotais(itens, descontoTipo, descontoValor) {
  const subtotalCent = (itens ?? []).reduce(
    (soma, item) => soma + Math.round((Number(item.precoVenda) || 0) * (Number(item.quantidade) || 0) * 100),
    0,
  )
  const valor = Number(descontoValor) || 0
  const descontoCent = descontoTipo === 'percentual'
    ? Math.round(subtotalCent * valor / 100)
    : Math.round(valor * 100)
  return {
    subtotal: subtotalCent / 100,
    desconto: descontoCent / 100,
    total: (subtotalCent - descontoCent) / 100,
  }
}

/**
 * Mesma regra de divisão do servidor: cada parcela recebe floor(total/N)
 * centavos e o resto fica na ÚLTIMA parcela.
 */
export function dividirEmParcelas(total, quantidade) {
  const n = Math.max(1, Number(quantidade) || 1)
  const totalCent = Math.round((Number(total) || 0) * 100)
  const base = Math.floor(totalCent / n)
  const resto = totalCent - base * n
  return Array.from({ length: n }, (_, i) => (base + (i === n - 1 ? resto : 0)) / 100)
}

export function formatCpfCnpj(valor) {
  if (!valor) return ''
  const d = String(valor).replace(/\D/g, '')
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
  if (d.length === 14) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
  return valor
}

/** Endereço do cliente em uma linha ("Rua X, 10, Apto 2 — Bairro — Cidade/UF · CEP"). */
export function formatEndereco(e) {
  if (!e) return ''
  const rua = [e.logradouro, e.numero, e.complemento].filter(Boolean).join(', ')
  const cidade = [e.cidade, e.uf].filter(Boolean).join('/')
  const partes = [rua, e.bairro, cidade].filter(Boolean).join(' — ')
  return e.cep ? `${partes} · CEP ${e.cep}` : partes
}

/**
 * Converte um produto vindo da busca (ou um item salvo) no formato da lista.
 * `precoVenda` serve apenas de prévia: o servidor sempre relê o preço do catálogo.
 */
export function itemDeProduto(produto, quantidade = 1) {
  return {
    idProduto: produto.id,
    nome: produto.nome,
    codigo: produto.codigo ?? null,
    unidadeMedida: produto.unidadeMedida ?? '',
    precoVenda: Number(produto.precoVenda) || 0,
    controlaEstoque: Boolean(produto.controlaEstoque),
    estoqueDisp: produto.quantidade ?? null,
    quantidade: String(quantidade),
    observacao: '',
  }
}

/** Converte um item salvo de orçamento (GET /orcamentos/:id) no formato da lista editável. */
export function itemDeItemSalvo(item) {
  return {
    idProduto: item.idProduto,
    nome: item.descricao,
    codigo: null,
    unidadeMedida: item.unidade ?? '',
    precoVenda: Number(item.precoAtual ?? item.precoUnitario) || 0,
    controlaEstoque: false,
    estoqueDisp: null,
    quantidade: String(item.quantidade),
    observacao: item.observacao ?? '',
  }
}

/** Monta o payload `itens` aceito pela API (sem preço). */
export function itensParaPayload(itens) {
  return itens.map(i => ({
    idProduto: i.idProduto,
    quantidade: Number(i.quantidade),
    observacao: i.observacao?.trim() || null,
  }))
}

/** Mensagem de erro padrão da API (`{ erro }`). */
export function mensagemErro(err, padrao = 'Tente novamente.') {
  return err?.response?.data?.erro ?? padrao
}
