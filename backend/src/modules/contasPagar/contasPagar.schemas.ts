import { z } from 'zod'
import { dataIso, dataIsoOpcional, idOpcional, textoObrigatorio, textoOpcional } from '../../utils/validacao'

const valor = z.coerce
  .number({ error: 'Valor é obrigatório.' })
  .positive('Valor deve ser maior que zero.')
  .max(99_999_999.99, 'Valor muito alto.')
  .transform(v => Math.round(v * 100) / 100)

// Note a ausência de `status`, `idRecorrencia` e `dataPagamento`: essas colunas
// só mudam pelos fluxos próprios (quitar, cancelar, motor de recorrência).
const campos = {
  descricao: textoObrigatorio(250, 'Descrição'),
  valor,
  dataVencimento: dataIso('Data de vencimento'),
  idCategoria: idOpcional,
  observacao: textoOpcional(5000),
}

export const contaCriarSchema = z.object(campos)
export const contaAtualizarSchema = z.object(campos).partial()

export const contaQuitarSchema = z.object({
  dataPagamento: dataIsoOpcional('Data de pagamento'),
})

export const STATUS_CONTA = ['pendente', 'atrasado', 'pago', 'cancelado'] as const

// Filtro extra da listagem: 'emAberto' = pendente, vencida ou não (o card do
// dashboard usa com `dataFim` = hoje + 7 dias).
export const FILTROS_STATUS_CONTA = [...STATUS_CONTA, 'emAberto'] as const

export const contaListarSchema = z.object({
  status: z.enum(FILTROS_STATUS_CONTA).optional(),
  busca: z.string().optional(),
  idCategoria: idOpcional,
  dataInicio: dataIsoOpcional('Data inicial'),
  dataFim: dataIsoOpcional('Data final'),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
})

export type ContaCriar = z.infer<typeof contaCriarSchema>
export type ContaAtualizar = z.infer<typeof contaAtualizarSchema>
export type ContaListar = z.infer<typeof contaListarSchema>
