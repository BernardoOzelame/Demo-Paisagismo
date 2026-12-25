import { z } from 'zod'
import { dataIso, dataIsoOpcional, idOpcional, textoObrigatorio, textoOpcional } from '../../utils/validacao'

const dinheiro = (rotulo: string) => z.coerce
  .number({ error: `${rotulo} é obrigatório.` })
  .positive(`${rotulo} deve ser maior que zero.`)
  .max(99_999_999.99, `${rotulo} muito alto.`)
  .transform(v => Math.round(v * 100) / 100)

// Sem `status`, `valorRecebido` e `dataRecebimento`: só mudam pelos fluxos de
// recebimento, estorno e cancelamento.
const campos = {
  descricao: textoObrigatorio(250, 'Descrição'),
  valor: dinheiro('Valor'),
  dataVencimento: dataIso('Data de vencimento'),
  idCliente: idOpcional,
  idCategoria: idOpcional,
  idProjeto: idOpcional,
  observacao: textoOpcional(5000),
}

export const contaReceberCriarSchema = z.object(campos)
export const contaReceberAtualizarSchema = z.object(campos).partial()

export const FORMAS_RECEBIMENTO = ['dinheiro', 'pix', 'cartao', 'boleto', 'transferencia', 'cheque'] as const

export const recebimentoSchema = z.object({
  // Ausente = receber o saldo em aberto inteiro
  valor: dinheiro('Valor recebido').optional(),
  dataRecebimento: dataIsoOpcional('Data de recebimento'),
  forma: z.enum(FORMAS_RECEBIMENTO, { error: `Forma inválida. Use: ${FORMAS_RECEBIMENTO.join(', ')}.` }),
  observacao: textoOpcional(500),
})

export const STATUS_CONTA_RECEBER = ['pendente', 'parcial', 'atrasado', 'recebido', 'cancelado'] as const

// Filtro extra da listagem: 'emAberto' = pendente ou parcial, vencida ou não
// (o card do dashboard usa com `dataFim` = hoje + 7 dias).
export const FILTROS_STATUS_CONTA_RECEBER = [...STATUS_CONTA_RECEBER, 'emAberto'] as const

export const contaReceberListarSchema = z.object({
  status: z.enum(FILTROS_STATUS_CONTA_RECEBER).optional().catch(undefined),
  busca: z.string().optional(),
  idCliente: idOpcional,
  idCategoria: idOpcional,
  idProjeto: idOpcional,
  dataInicio: dataIsoOpcional('Data inicial'),
  dataFim: dataIsoOpcional('Data final'),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
})

export type ContaReceberCriar = z.infer<typeof contaReceberCriarSchema>
export type ContaReceberAtualizar = z.infer<typeof contaReceberAtualizarSchema>
export type Recebimento = z.infer<typeof recebimentoSchema>
export type ContaReceberListar = z.infer<typeof contaReceberListarSchema>
