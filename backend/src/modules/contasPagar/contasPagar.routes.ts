import { Router } from 'express'
import { idParam, validar } from '../../utils/validacao'
import { anexosDaContaRoutes } from '../anexos/anexos.routes'
import { contaAtualizarSchema, contaCriarSchema, contaListarSchema, contaQuitarSchema } from './contasPagar.schemas'
import * as ContasPagarService from './contasPagar.service'

export const contasPagarRoutes = Router()

contasPagarRoutes.get('/', async (req, res) => {
  res.json(await ContasPagarService.listar(validar(contaListarSchema, req.query)))
})

contasPagarRoutes.get('/:id', async (req, res) => {
  res.json(await ContasPagarService.buscarPorId(idParam(req.params.id)))
})

contasPagarRoutes.post('/', async (req, res) => {
  res.status(201).json(await ContasPagarService.criar(validar(contaCriarSchema, req.body)))
})

contasPagarRoutes.put('/:id', async (req, res) => {
  const id = idParam(req.params.id)
  res.json(await ContasPagarService.atualizar(id, validar(contaAtualizarSchema, req.body)))
})

contasPagarRoutes.patch('/:id/quitar', async (req, res) => {
  const id = idParam(req.params.id)
  const { dataPagamento } = validar(contaQuitarSchema, req.body ?? {})
  res.json(await ContasPagarService.quitar(id, dataPagamento))
})

contasPagarRoutes.patch('/:id/cancelar', async (req, res) => {
  res.json(await ContasPagarService.cancelar(idParam(req.params.id)))
})

contasPagarRoutes.use('/:id/anexos', anexosDaContaRoutes)
