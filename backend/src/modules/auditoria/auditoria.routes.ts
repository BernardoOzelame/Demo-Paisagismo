import { Router } from 'express'
import { validar } from '../../utils/validacao'
import { auditoriaListarSchema, historicoParamsSchema } from './auditoria.schemas'
import * as AuditoriaService from './auditoria.service'

/** Leitura da trilha (somente GET: a auditoria não é editável pela API). */
export const auditoriaRoutes = Router()

auditoriaRoutes.get('/', async (req, res) => {
  res.json(await AuditoriaService.listar(validar(auditoriaListarSchema, req.query)))
})

auditoriaRoutes.get('/:entidade/:id', async (req, res) => {
  const { entidade, id } = validar(historicoParamsSchema, req.params)
  res.json(await AuditoriaService.historico(entidade, id))
})
