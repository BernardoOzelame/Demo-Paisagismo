import mysql from 'mysql2/promise'
import { dbEnv, opcoesSegurancaDb } from './env'

const cfg = dbEnv()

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
