import 'dotenv/config'
import { z } from 'zod'

const dbSchema = z.object({
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().min(1, 'DB_USER é obrigatório'),
  DB_PASSWORD: z.string().min(1, 'DB_PASSWORD é obrigatório'),
  DB_NAME: z.string().min(1, 'DB_NAME é obrigatório'),
  DB_SSL: z.enum(['true', 'false']).default('false').transform(v => v === 'true'),
  // Inseguro sem TLS (permite MITM na troca de chave): só em rede isolada
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: z.enum(['true', 'false']).default('false').transform(v => v === 'true'),
})

const appSchema = dbSchema.extend({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa ter pelo menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('5h'),
  ALLOWED_ORIGINS: z.string().default('http://localhost:5173'),
  MAX_FILE_SIZE_MB: z.coerce.number().positive().max(50).default(10),
  APP_TIMEZONE: z.string().default('America/Sao_Paulo'),
  RECORRENCIA_CRON: z.string().default('0 6 * * *'),
  AUDITORIA_RETENCAO_DIAS: z.coerce.number().int().min(1).max(3650).default(90),
  // Nº de proxies à frente da API: a mais deixa o cliente forjar o IP; a menos, todos dividem o limite de login
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  CRON_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform(v => v === 'true'),
})

export type DbEnv = z.infer<typeof dbSchema>

export function opcoesSegurancaDb(cfg: DbEnv) {
  return {
    ...(cfg.DB_SSL ? { ssl: { rejectUnauthorized: true } } : {}),
    ...(cfg.DB_ALLOW_PUBLIC_KEY_RETRIEVAL ? { allowPublicKeyRetrieval: true } : {}),
  }
}
export type AppEnv = z.infer<typeof appSchema>

function validar<T extends z.ZodType>(schema: T): z.infer<T> {
  const resultado = schema.safeParse(process.env)
  if (!resultado.success) {
    const detalhes = resultado.error.issues.map(i => `  - ${i.path.join('.')}: ${i.message}`).join('\n')
    throw new Error(`Variáveis de ambiente inválidas:\n${detalhes}`)
  }
  return resultado.data
}

let dbCache: DbEnv | undefined
let appCache: AppEnv | undefined

export function dbEnv(): DbEnv {
  dbCache ??= validar(dbSchema)
  return dbCache
}

export function env(): AppEnv {
  appCache ??= validar(appSchema)
  return appCache
}
