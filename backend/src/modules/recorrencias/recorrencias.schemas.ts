import { z } from 'zod'
import { dataIso, dataIsoOpcional, idOpcional, textoObrigatorio, textoOpcional } from '../../utils/validacao'
import { validarRegra } from './calendario'

const inteiroOpcional = z.preprocess(v => (v === '' ? null : v), z.coerce.number().int().nullish())

const campos = {
  descricao: textoObrigatorio(250, 'Descrição'),
  valor: z.coerce
    .number({ error: 'Valor é obrigatório.' })
    .positive('Valor deve ser maior que zero.')
    .max(99_999_999.99)
    .transform(v => Math.round(v * 100) / 100),
  frequencia: z.enum(['semanal', 'mensal', 'anual'], { error: 'Frequência inválida. Use semanal, mensal ou anual.' }),
  diaVencimento: z.coerce.number({ error: 'Dia de vencimento é obrigatório.' }).int(),
  mesVencimento: inteiroOpcional,
  diasAntecedencia: z.preprocess(v => (v === '' || v == null ? 0 : v), z.coerce.number().int()),
  dataInicio: dataIso('Data de início'),
  dataFim: dataIsoOpcional('Data de fim'),
  idCategoria: idOpcional,
  observacao: textoOpcional(5000),
  status: z.enum(['ativo', 'inativo']),
}

/**
 * Schema completo, com as regras que cruzam campos (dia da semana x dia do
 * mês, mês obrigatório na anual, fim >= início). A atualização mescla o
 * registro atual com o que foi enviado e valida o resultado inteiro, assim
 * trocar a frequência sem reenviar o dia nunca deixa um estado inválido.
 */
export const recorrenciaSchema = z
  .object({
    ...campos,
    frequencia: campos.frequencia.default('mensal'),
    status: campos.status.default('ativo'),
  })
  .transform(d => ({ ...d, mesVencimento: d.frequencia === 'anual' ? (d.mesVencimento ?? null) : null }))
  .superRefine((d, ctx) => {
    const erro = validarRegra({ ...d, dataFim: d.dataFim ?? null })
    if (erro) ctx.addIssue({ code: 'custom', message: erro })
  })

export const recorrenciaAtualizarSchema = z.object(campos).partial()

export const recorrenciaListarSchema = z.object({
  status: z.enum(['ativo', 'inativo']).optional(),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
})

export type RecorrenciaDados = z.infer<typeof recorrenciaSchema>
export type RecorrenciaAtualizar = z.infer<typeof recorrenciaAtualizarSchema>
