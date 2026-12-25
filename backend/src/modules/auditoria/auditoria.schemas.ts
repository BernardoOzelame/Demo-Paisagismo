import { z } from 'zod'
import { dataIsoOpcional, idOpcional } from '../../utils/validacao'
import { ACOES, RECURSOS } from './rotas'

const ENTIDADES = [...Object.values(RECURSOS).map(r => r.entidade)] as [string, ...string[]]

const vazioParaUndefined = (v: unknown) => (v === '' ? undefined : v)

export const auditoriaListarSchema = z
  .object({
    entidade: z.preprocess(vazioParaUndefined, z.enum(ENTIDADES, { error: 'Entidade inválida.' }).optional()),
    idEntidade: idOpcional,
    idUsuario: idOpcional,
    acao: z.preprocess(vazioParaUndefined, z.enum(ACOES, { error: 'Ação inválida.' }).optional()),
    dataInicio: dataIsoOpcional('Data inicial'),
    dataFim: dataIsoOpcional('Data final'),
    page: z.unknown().optional(),
    limit: z.unknown().optional(),
  })
  .refine(f => !f.dataInicio || !f.dataFim || f.dataInicio <= f.dataFim, {
    message: 'Data inicial deve ser anterior ou igual à final.',
    path: ['dataFim'],
  })

export type AuditoriaListar = z.infer<typeof auditoriaListarSchema>

export const historicoParamsSchema = z.object({
  entidade: z.enum(ENTIDADES, { error: 'Entidade inválida.' }),
  id: z.coerce.number().int().positive('ID inválido.'),
})
