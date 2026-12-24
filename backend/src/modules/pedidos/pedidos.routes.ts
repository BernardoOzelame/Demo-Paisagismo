import { Router } from 'express'
import { idParam, validar } from '../../utils/validacao'
import { pedidoCriarSchema, pedidoListarSchema, pedidoStatusSchema } from './pedidos.schemas'
import * as PedidoService from './pedidos.service'

export const pedidosRoutes = Router()

pedidosRoutes.get('/', async (req, res) => {
  res.json(await PedidoService.listar(validar(pedidoListarSchema, req.query)))
})

pedidosRoutes.get('/:id', async (req, res) => {
  res.json(await PedidoService.buscarPorId(idParam(req.params.id)))
})

pedidosRoutes.post('/', async (req, res) => {
  res.status(201).json(await PedidoService.criar(validar(pedidoCriarSchema, req.body), req.usuario?.id))
})

pedidosRoutes.patch('/:id/status', async (req, res) => {
  const id = idParam(req.params.id)
  const { status } = validar(pedidoStatusSchema, req.body ?? {})
  res.json(await PedidoService.atualizarStatus(id, status))
})

pedidosRoutes.patch('/:id/cancelar', async (req, res) => {
  res.json(await PedidoService.cancelar(idParam(req.params.id), req.usuario?.id))
})
