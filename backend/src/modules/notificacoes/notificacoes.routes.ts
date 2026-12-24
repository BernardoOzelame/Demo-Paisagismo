import { Router } from 'express'
import { AppError } from '../../utils/AppError'
import { idParam, validar } from '../../utils/validacao'
import { notificacaoListarSchema } from './notificacoes.schemas'
import * as NotificacoesService from './notificacoes.service'
import { reavaliar } from './scanner'

export const notificacoesRoutes = Router()

const usuarioId = (req: { usuario?: { id: number } }) => {
  if (!req.usuario) throw new AppError('Não autenticado.', 401)
  return req.usuario.id
}

// GETs só leem: o scanner é o único que grava notificações.
notificacoesRoutes.get('/', async (req, res) => {
  res.json(await NotificacoesService.listar(usuarioId(req), validar(notificacaoListarSchema, req.query)))
})

notificacoesRoutes.get('/resumo', async (req, res) => {
  res.json(await NotificacoesService.resumo(usuarioId(req)))
})

notificacoesRoutes.patch('/lidas', async (req, res) => {
  res.json(await NotificacoesService.marcarTodasComoLidas(usuarioId(req)))
})

notificacoesRoutes.patch('/:id/lida', async (req, res) => {
  res.json(await NotificacoesService.marcarComoLida(idParam(req.params.id), usuarioId(req)))
})

// Reavaliação sob demanda (ex.: logo depois de pagar uma conta ou repor estoque)
notificacoesRoutes.post('/reavaliar', async (_req, res) => {
  res.json(await reavaliar())
})
