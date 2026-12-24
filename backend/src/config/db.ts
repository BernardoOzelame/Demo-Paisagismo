import mysql from 'mysql2/promise'
import { dbEnv, opcoesSegurancaDb } from './env'

const cfg = dbEnv()

/**
 * Pool único da aplicação.
 *
 * - dateStrings: DATE/DATETIME chegam como 'YYYY-MM-DD' / 'YYYY-MM-DD HH:mm:ss'.
 *   O original convertia Date -> toISOString(), o que só funcionava porque o
 *   pool estava em -03:00; num fuso positivo as datas voltariam um dia.
 * - decimalNumbers: DECIMAL(10,2) chega como number em vez de string.
 */
export const pool = mysql.createPool({
  host: cfg.DB_HOST,
  port: cfg.DB_PORT,
  user: cfg.DB_USER,
  password: cfg.DB_PASSWORD,
  database: cfg.DB_NAME,
  charset: 'utf8mb4',
  dateStrings: true,
  decimalNumbers: true,
  waitForConnections: true,
  connectionLimit: 10,
  ...opcoesSegurancaDb(cfg),
})

export type Db = Pick<typeof pool, 'query' | 'execute'>
