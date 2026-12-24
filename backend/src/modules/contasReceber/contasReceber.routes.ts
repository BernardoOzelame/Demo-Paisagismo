import { Router } from 'express'
import { idParam, validar } from '../../utils/validacao'
import {
  contaReceberAtualizarSchema,
  contaReceberCriarSchema,
  contaReceberListarSchema,
  recebimentoSchema,
} from './contasReceber.schemas'
import * as ContasReceberService from './contasReceber.service'

export const contasReceberRoutes = Router()

contasReceberRoutes.get('/', async (req, res) => {
  res.json(await ContasReceberService.listar(validar(contaReceberListarSchema, req.query)))
})

contasReceberRoutes.get('/:id', async (req, res) => {
  res.json(await ContasReceberService.buscarPorId(idParam(req.params.id)))
})

contasReceberRoutes.post('/', async (req, res) => {
  res.status(201).json(await ContasReceberService.criar(validar(contaReceberCriarSchema, req.body)))
})

contasReceberRoutes.put('/:id', async (req, res) => {
  const id = idParam(req.params.id)
  res.json(await ContasReceberService.atualizar(id, validar(contaReceberAtualizarSchema, req.body)))
})

contasReceberRoutes.post('/:id/recebimentos', async (req, res) => {
  const id = idParam(req.params.id)
  const dados = validar(recebimentoSchema, req.body ?? {})
  res.status(201).json(await ContasReceberService.receber(id, dados, req.usuario?.id))
})

contasReceberRoutes.delete('/:id/recebimentos/:idRecebimento', async (req, res) => {
  const id = idParam(req.params.id)
  res.json(await ContasReceberService.estornar(id, idParam(req.params.idRecebimento)))
})

contasReceberRoutes.patch('/:id/cancelar', async (req, res) => {
  res.json(await ContasReceberService.cancelar(idParam(req.params.id)))
})
