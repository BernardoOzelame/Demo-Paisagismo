import { Router } from 'express'
import { idParam, validar } from '../../utils/validacao'
import {
  converterSchema,
  orcamentoAtualizarSchema,
  orcamentoCriarSchema,
  orcamentoListarSchema,
  orcamentoStatusSchema,
} from './orcamentos.schemas'
import * as OrcamentoService from './orcamentos.service'

export const orcamentosRoutes = Router()

orcamentosRoutes.get('/', async (req, res) => {
  res.json(await OrcamentoService.listar(validar(orcamentoListarSchema, req.query)))
})

orcamentosRoutes.get('/:id', async (req, res) => {
  res.json(await OrcamentoService.buscarPorId(idParam(req.params.id)))
})

orcamentosRoutes.post('/', async (req, res) => {
  res.status(201).json(await OrcamentoService.criar(validar(orcamentoCriarSchema, req.body), req.usuario?.id))
})

orcamentosRoutes.put('/:id', async (req, res) => {
  const id = idParam(req.params.id)
  res.json(await OrcamentoService.atualizar(id, validar(orcamentoAtualizarSchema, req.body)))
})

orcamentosRoutes.patch('/:id/status', async (req, res) => {
  const id = idParam(req.params.id)
  const { status } = validar(orcamentoStatusSchema, req.body ?? {})
  res.json(await OrcamentoService.atualizarStatus(id, status))
})

orcamentosRoutes.delete('/:id', async (req, res) => {
  await OrcamentoService.excluir(idParam(req.params.id))
  res.status(204).send()
})

orcamentosRoutes.post('/:id/converter', async (req, res) => {
  const id = idParam(req.params.id)
  const dados = validar(converterSchema, req.body ?? {})
  res.status(201).json(await OrcamentoService.converter(id, dados, req.usuario?.id))
})
