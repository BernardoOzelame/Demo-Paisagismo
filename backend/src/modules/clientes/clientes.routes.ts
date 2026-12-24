import { Router } from 'express'
import { idParam, validar } from '../../utils/validacao'
import { clienteAtualizarSchema, clienteCriarSchema, clienteListarSchema } from './clientes.schemas'
import * as ClienteService from './clientes.service'

export const clientesRoutes = Router()

clientesRoutes.get('/', async (req, res) => {
  res.json(await ClienteService.listar(validar(clienteListarSchema, req.query)))
})

clientesRoutes.get('/:id', async (req, res) => {
  res.json(await ClienteService.buscarPorId(idParam(req.params.id)))
})

clientesRoutes.post('/', async (req, res) => {
  res.status(201).json(await ClienteService.criar(validar(clienteCriarSchema, req.body)))
})

clientesRoutes.put('/:id', async (req, res) => {
  const id = idParam(req.params.id)
  res.json(await ClienteService.atualizar(id, validar(clienteAtualizarSchema, req.body)))
})

clientesRoutes.delete('/:id', async (req, res) => {
  await ClienteService.excluir(idParam(req.params.id))
  res.status(204).send()
})
