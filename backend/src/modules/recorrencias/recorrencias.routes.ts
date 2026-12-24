import { Router } from 'express'
import { idParam, validar } from '../../utils/validacao'
import { recorrenciaAtualizarSchema, recorrenciaListarSchema, recorrenciaSchema } from './recorrencias.schemas'
import * as RecorrenciaService from './recorrencias.service'

export const recorrenciasRoutes = Router()

recorrenciasRoutes.get('/', async (req, res) => {
  res.json(await RecorrenciaService.listar(validar(recorrenciaListarSchema, req.query)))
})

// Gera as contas devidas de todas as recorrências ativas
recorrenciasRoutes.post('/gerar', async (_req, res) => {
  res.json(await RecorrenciaService.gerarContasPendentes())
})

recorrenciasRoutes.get('/:id', async (req, res) => {
  res.json(await RecorrenciaService.buscarPorId(idParam(req.params.id)))
})

recorrenciasRoutes.post('/', async (req, res) => {
  res.status(201).json(await RecorrenciaService.criar(validar(recorrenciaSchema, req.body)))
})

recorrenciasRoutes.put('/:id', async (req, res) => {
  const id = idParam(req.params.id)
  res.json(await RecorrenciaService.atualizar(id, validar(recorrenciaAtualizarSchema, req.body)))
})

recorrenciasRoutes.delete('/:id', async (req, res) => {
  await RecorrenciaService.excluir(idParam(req.params.id))
  res.status(204).send()
})

// Gera apenas desta recorrência
recorrenciasRoutes.post('/:id/gerar', async (req, res) => {
  res.json(await RecorrenciaService.gerarContasPendentes(idParam(req.params.id)))
})
