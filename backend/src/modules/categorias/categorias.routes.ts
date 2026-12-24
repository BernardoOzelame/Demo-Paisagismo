import { Router } from 'express'
import { pool } from '../../config/db'

/** Categorias são uma tabela de apoio (preenchida pelo seed), só leitura. */
export const categoriasRoutes = Router()

categoriasRoutes.get('/', async (_req, res) => {
  const [rows] = await pool.query(`SELECT id, nome FROM categorias WHERE status = 'ativo' ORDER BY nome`)
  res.json(rows)
})
