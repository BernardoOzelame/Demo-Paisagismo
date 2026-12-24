import { Router } from 'express'
import { idParam, validar } from '../../utils/validacao'
import { usuarioAtualizarSchema, usuarioCriarSchema, usuarioListarSchema } from './usuarios.schemas'
import * as UsuarioService from './usuarios.service'

export const usuariosRoutes = Router()

usuariosRoutes.get('/', async (req, res) => {
  res.json(await UsuarioService.listar(validar(usuarioListarSchema, req.query)))
})

usuariosRoutes.get('/:id', async (req, res) => {
  res.json(await UsuarioService.buscarPorId(idParam(req.params.id)))
})

usuariosRoutes.post('/', async (req, res) => {
  res.status(201).json(await UsuarioService.criar(validar(usuarioCriarSchema, req.body)))
})

usuariosRoutes.put('/:id', async (req, res) => {
  const id = idParam(req.params.id)
  res.json(await UsuarioService.atualizar(id, validar(usuarioAtualizarSchema, req.body), req.usuario!.id))
})
