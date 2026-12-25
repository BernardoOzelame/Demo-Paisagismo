import 'dotenv/config'
import { z } from 'zod'

/**
 * Variáveis de ambiente validadas na inicialização. Falhar cedo, com uma
 * mensagem clara, é melhor do que descobrir em produção que JWT_SECRET
 * estava vazio.
 */
const dbSchema = z.object({
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().min(1, 'DB_USER é obrigatório'),
  DB_PASSWORD: z.string().min(1, 'DB_PASSWORD é obrigatório'),
  DB_NAME: z.string().min(1, 'DB_NAME é obrigatório'),
  // TLS com verificação de certificado (recomendado para banco gerenciado em produção)
  DB_SSL: z.enum(['true', 'false']).default('false').transform(v => v === 'true'),
  // MySQL 8 (caching_sha2_password) sem TLS exige buscar a chave pública do
  // servidor, o que permite troca da chave por quem estiver no caminho da rede.
  // Só ligue em rede isolada (rede interna do Docker, CI).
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
  // Dias que a trilha de auditoria é mantida antes do expurgo diário
  AUDITORIA_RETENCAO_DIAS: z.coerce.number().int().min(1).max(3650).default(90),
  // Quantos proxies reversos ficam na frente da API (nginx do front = 1;
  // Caddy + nginx = 2). Errar para mais deixa o cliente forjar o IP;
  // para menos faz todos os visitantes dividirem o mesmo limite de login.
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  CRON_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform(v => v === 'true'),
})

export type DbEnv = z.infer<typeof dbSchema>

/** Opções de segurança da conexão, compartilhadas pelo pool da API e pelo Knex. */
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

/** Só o necessário para conectar no banco (usado por migrations e seeds). */
export function dbEnv(): DbEnv {
  dbCache ??= validar(dbSchema)
  return dbCache
}

/** Configuração completa da API. */
export function env(): AppEnv {
  appCache ??= validar(appSchema)
  return appCache
}
