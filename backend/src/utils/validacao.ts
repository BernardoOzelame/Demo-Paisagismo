import { z } from 'zod'
import { AppError } from './AppError'

export function validar<T extends z.ZodType>(schema: T, dados: unknown): z.infer<T> {
  const resultado = schema.safeParse(dados)
  if (!resultado.success) {
    const mensagem = resultado.error.issues
      .map(i => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message))
      .join('; ')
    throw new AppError(mensagem, 400)
  }
  return resultado.data
}

export function idParam(valor: unknown): number {
  const id = Number(valor)
  if (!Number.isInteger(id) || id <= 0) throw new AppError('ID inválido.', 400)
  return id
}

export const textoOpcional = (max: number) =>
  z.preprocess(
    v => (typeof v === 'string' ? (v.trim() === '' ? null : v.trim()) : v),
    z.string().max(max).nullish(),
  )

export const textoObrigatorio = (max: number, rotulo: string) =>
  z.string({ error: `${rotulo} é obrigatório(a).` }).trim().min(1, `${rotulo} é obrigatório(a).`).max(max)

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/

export const dataIso = (rotulo = 'Data') =>
  z
    .string({ error: `${rotulo} é obrigatória.` })
    .regex(DATA_ISO, `${rotulo} deve estar no formato AAAA-MM-DD.`)
    .refine(s => {
      const [a, m, d] = s.split('-').map(Number) as [number, number, number]
      const dt = new Date(Date.UTC(a, m - 1, d))
      return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
    }, `${rotulo} inválida.`)

export const dataIsoOpcional = (rotulo = 'Data') =>
  z.preprocess(v => (v === '' ? null : v), dataIso(rotulo).nullish())

export const idOpcional = z.preprocess(
  v => (v === '' ? null : v),
  z.coerce.number().int().positive().nullish(),
)
