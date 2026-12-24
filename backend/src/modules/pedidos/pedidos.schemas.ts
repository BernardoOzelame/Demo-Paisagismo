import { z } from 'zod'
import { dataIso, dataIsoOpcional, idOpcional, textoOpcional } from '../../utils/validacao'
import { FORMAS_RECEBIMENTO } from '../contasReceber/contasReceber.schemas'

export const FORMAS_PAGAMENTO = FORMAS_RECEBIMENTO

// Sem preço: o preço unitário sai do cadastro do produto, no servidor.
export const itemSchema = z.object({
  idProduto: z.coerce.number({ error: 'Produto é obrigatório.' }).int().positive('Produto inválido.'),
  quantidade: z.coerce.number({ error: 'Quantidade é obrigatória.' })
    .positive('A quantidade deve ser maior que zero.')
    .max(999_999.999, 'Quantidade muito alta.')
    .transform(v => Math.round(v * 1000) / 1000)
    .refine(v => v > 0, 'A quantidade deve ser maior que zero.'),
  observacao: textoOpcional(500),
})

export const itensSchema = z.array(itemSchema, { error: 'Informe os itens.' })
  .min(1, 'Informe ao menos um item.')
  .max(200, 'No máximo 200 itens.')

export const descontoCampos = {
  descontoTipo: z.enum(['valor', 'percentual'], { error: 'Tipo de desconto inválido.' }).default('valor'),
  descontoValor: z.preprocess(
    v => (v === '' || v == null ? 0 : v),
    z.coerce.number({ error: 'Desconto inválido.' }).min(0, 'O desconto não pode ser negativo.').max(99_999_999.99),
  ),
}

export const formaSchema = z.enum(FORMAS_PAGAMENTO, { error: `Forma inválida. Use: ${FORMAS_PAGAMENTO.join(', ')}.` })

export const pagamentoSchema = z.object({
  forma: formaSchema,
  // Uma data = à vista; mais de uma = parcelado. O servidor divide o total.
  vencimentos: z.array(dataIso('Vencimento'), { error: 'Informe os vencimentos.' })
    .min(1, 'Informe ao menos um vencimento.')
    .max(60, 'No máximo 60 parcelas.'),
  // Só para à vista: registra o recebimento junto com o pedido
  receberAgora: z.boolean().default(false),
  observacao: textoOpcional(500),
}, { error: 'Informe a condição de pagamento.' })

export const pedidoCriarSchema = z.object({
  idCliente: z.coerce.number({ error: 'Cliente é obrigatório.' }).int().positive('Cliente é obrigatório.'),
  data: dataIsoOpcional('Data'),
  ...descontoCampos,
  observacao: textoOpcional(5000),
  itens: itensSchema,
  pagamento: pagamentoSchema,
})

export const STATUS_PEDIDO = ['emAberto', 'aguardandoPagamento', 'atendido', 'cancelado'] as const
export const STATUS_PAGAMENTO = ['pendente', 'parcial', 'pago', 'atrasado', 'cancelado'] as const

// Cancelar tem rota própria (devolve estoque e cancela as parcelas)
export const pedidoStatusSchema = z.object({
  status: z.enum(['emAberto', 'aguardandoPagamento', 'atendido'], {
    error: 'Status inválido. Use emAberto, aguardandoPagamento ou atendido (para cancelar, use a ação Cancelar).',
  }),
})

export const pedidoListarSchema = z.object({
  status: z.enum(STATUS_PEDIDO).optional().catch(undefined),
  statusPagamento: z.enum(STATUS_PAGAMENTO).optional().catch(undefined),
  idCliente: idOpcional,
  busca: z.string().optional(),
  dataInicio: dataIsoOpcional('Data inicial'),
  dataFim: dataIsoOpcional('Data final'),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
})

export type ItemEntrada = z.infer<typeof itemSchema>
export type Pagamento = z.infer<typeof pagamentoSchema>
export type PedidoCriar = z.infer<typeof pedidoCriarSchema>
export type PedidoListar = z.infer<typeof pedidoListarSchema>
