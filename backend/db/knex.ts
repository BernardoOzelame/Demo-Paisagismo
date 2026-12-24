import path from 'node:path'
import knex, { type Knex } from 'knex'
import { dbEnv, opcoesSegurancaDb } from '../src/config/env'

// Em desenvolvimento (tsx) os arquivos são .ts; depois do build, .js.
const extensao = path.extname(__filename)

export function criarKnex(): Knex {
  const cfg = dbEnv()
  return knex({
    client: 'mysql2',
    connection: {
      host: cfg.DB_HOST,
      port: cfg.DB_PORT,
      user: cfg.DB_USER,
      password: cfg.DB_PASSWORD,
      database: cfg.DB_NAME,
      charset: 'utf8mb4',
      dateStrings: true,
      ...opcoesSegurancaDb(cfg),
    },
    migrations: {
      directory: path.join(__dirname, 'migrations'),
      tableName: 'knex_migrations',
      loadExtensions: [extensao],
    },
    seeds: {
      directory: path.join(__dirname, 'seeds'),
      loadExtensions: [extensao],
    },
  })
}
