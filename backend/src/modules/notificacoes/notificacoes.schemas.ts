import { z } from 'zod'

export const STATUS_FILTRO = ['ativa', 'resolvida', 'todas'] as const

export const notificacaoListarSchema = z.object({
  status: z.enum(STATUS_FILTRO, { error: `Status inválido. Use: ${STATUS_FILTRO.join(', ')}.` }).default('ativa'),
  // 'true' = só lidas, 'false' = só não lidas, ausente = todas
  lida: z
    .enum(['true', 'false'], { error: 'lida deve ser true ou false.' })
    .optional()
    .transform(v => (v === undefined ? undefined : v === 'true')),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
})

export type NotificacaoListar = z.infer<typeof notificacaoListarSchema>
