import { Router } from 'express'
import { idParam, validar } from '../../utils/validacao'
import { anexosDoProjetoRoutes } from '../anexos/anexos.routes'
import {
  projetoAtualizarSchema,
  projetoCriarSchema,
  projetoListarSchema,
  projetoStatusSchema,
} from './projetos.schemas'
import * as ProjetoService from './projetos.service'

export const projetosRoutes = Router()

projetosRoutes.get('/', async (req, res) => {
  res.json(await ProjetoService.listar(validar(projetoListarSchema, req.query)))
})

projetosRoutes.get('/:id', async (req, res) => {
  res.json(await ProjetoService.buscarPorId(idParam(req.params.id)))
})

projetosRoutes.post('/', async (req, res) => {
  res.status(201).json(await ProjetoService.criar(validar(projetoCriarSchema, req.body ?? {})))
})

projetosRoutes.put('/:id', async (req, res) => {
  const id = idParam(req.params.id)
  res.json(await ProjetoService.atualizar(id, validar(projetoAtualizarSchema, req.body ?? {})))
})

projetosRoutes.patch('/:id/status', async (req, res) => {
  const id = idParam(req.params.id)
  const { status } = validar(projetoStatusSchema, req.body ?? {})
  res.json(await ProjetoService.alterarStatus(id, status))
})

projetosRoutes.delete('/:id', async (req, res) => {
  await ProjetoService.excluir(idParam(req.params.id))
  res.status(204).send()
})

projetosRoutes.use('/:id/anexos', anexosDoProjetoRoutes)
