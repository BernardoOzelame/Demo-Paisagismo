import { z } from 'zod'
import { dataIsoOpcional, idOpcional, textoOpcional } from '../../utils/validacao'
import { descontoCampos, formaSchema, itensSchema, pagamentoSchema } from '../pedidos/pedidos.schemas'

export const STATUS_ORCAMENTO = ['rascunho', 'enviado', 'aprovado', 'convertido', 'cancelado'] as const
/** Status que o usuário pode escolher; 'convertido' só pela conversão. */
export const STATUS_EDITAVEIS = ['rascunho', 'enviado', 'aprovado', 'cancelado'] as const

const base = {
  idCliente: z.coerce.number({ error: 'Cliente é obrigatório.' }).int().positive('Cliente é obrigatório.'),
  data: dataIsoOpcional('Data'),
  validade: dataIsoOpcional('Validade'),
  ...descontoCampos,
  formaPagamento: z.preprocess(v => (v === '' ? null : v), formaSchema.nullish()),
  numeroParcelas: z.preprocess(
    v => (v === '' ? null : v),
    z.coerce.number().int().min(1, 'Parcelas: mínimo 1.').max(60, 'Parcelas: máximo 60.').nullish(),
  ),
  observacao: textoOpcional(5000),
  itens: itensSchema,
}

const validadeDepoisDaData = (d: { data?: string | null; validade?: string | null }) =>
  !d.data || !d.validade || d.validade >= d.data

export const orcamentoCriarSchema = z.object({
  ...base,
  status: z.enum(['rascunho', 'enviado', 'aprovado'], { error: 'Status inicial inválido.' }).default('rascunho'),
}).refine(validadeDepoisDaData, { message: 'A validade não pode ser anterior à data.', path: ['validade'] })

// Sem status: muda pela rota própria
export const orcamentoAtualizarSchema = z.object(base)
  .refine(validadeDepoisDaData, { message: 'A validade não pode ser anterior à data.', path: ['validade'] })

export const orcamentoStatusSchema = z.object({
  status: z.enum(STATUS_EDITAVEIS, {
    error: `Status inválido. Use: ${STATUS_EDITAVEIS.join(', ')} (convertido só pela conversão em pedido).`,
  }),
})

export const converterSchema = z.object({
  pagamento: pagamentoSchema,
  observacao: textoOpcional(5000),
})

export const orcamentoListarSchema = z.object({
  status: z.enum([...STATUS_ORCAMENTO, 'vencido']).optional().catch(undefined),
  idCliente: idOpcional,
  busca: z.string().optional(),
  dataInicio: dataIsoOpcional('Data inicial'),
  dataFim: dataIsoOpcional('Data final'),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
})

export type OrcamentoCriar = z.infer<typeof orcamentoCriarSchema>
export type OrcamentoAtualizar = z.infer<typeof orcamentoAtualizarSchema>
export type OrcamentoListar = z.infer<typeof orcamentoListarSchema>
export type Converter = z.infer<typeof converterSchema>
