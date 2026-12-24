import { Router } from 'express'
import { idParam, validar } from '../../utils/validacao'
import { categoriaAtualizarSchema, categoriaCriarSchema, categoriaListarSchema } from './categorias.schemas'
import * as CategoriaService from './categorias.service'

export const categoriasRoutes = Router()

categoriasRoutes.get('/', async (req, res) => {
  res.json(await CategoriaService.listar(validar(categoriaListarSchema, req.query)))
})

categoriasRoutes.get('/:id', async (req, res) => {
  res.json(await CategoriaService.buscarPorId(idParam(req.params.id)))
})

categoriasRoutes.post('/', async (req, res) => {
  res.status(201).json(await CategoriaService.criar(validar(categoriaCriarSchema, req.body)))
})

categoriasRoutes.put('/:id', async (req, res) => {
  const id = idParam(req.params.id)
  res.json(await CategoriaService.atualizar(id, validar(categoriaAtualizarSchema, req.body)))
})

categoriasRoutes.delete('/:id', async (req, res) => {
  await CategoriaService.excluir(idParam(req.params.id))
  res.status(204).send()
})
