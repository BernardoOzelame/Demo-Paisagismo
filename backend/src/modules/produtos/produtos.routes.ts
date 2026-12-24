import { Router } from 'express'
import { z } from 'zod'
import { uploadArquivo } from '../../middlewares/upload'
import { AppError } from '../../utils/AppError'
import { idParam, validar } from '../../utils/validacao'
import { anexosDoProdutoRoutes } from '../anexos/anexos.routes'
import * as AnexoService from '../anexos/anexos.service'
import * as Importacao from './importacao'
import {
  duplicarSchema,
  movimentacaoSchema,
  produtoAtualizarSchema,
  produtoCriarSchema,
  produtoListarSchema,
} from './produtos.schemas'
import * as ProdutoService from './produtos.service'
import * as Wikipedia from './wikipedia'

export const produtosRoutes = Router()

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

produtosRoutes.get('/', async (req, res) => {
  res.json(await ProdutoService.listar(validar(produtoListarSchema, req.query)))
})

// Rotas fixas antes de /:id
produtosRoutes.get('/importar/modelo', async (_req, res) => {
  res.set({
    'Content-Type': XLSX,
    'Content-Disposition': AnexoService.contentDisposition('attachment', 'modelo-importacao-produtos.xlsx'),
  })
  res.send(await Importacao.gerarModelo())
})

produtosRoutes.post('/importar', uploadArquivo, async (req, res) => {
  if (!req.file) throw new AppError('Nenhum arquivo enviado (campo "arquivo").', 400)
  if (req.file.mimetype !== XLSX || !AnexoService.conteudoConfere(XLSX, req.file.buffer)) {
    throw new AppError('Envie uma planilha .xlsx.', 400)
  }
  const resultado = await Importacao.importar(req.file.buffer, req.usuario?.id)
  res.status(resultado.erros.length ? 422 : 201).json(resultado)
})

const textoBusca = (campo: string) => z.object({ [campo]: z.string().trim().min(1, `${campo} é obrigatório.`).max(200) })

produtosRoutes.get('/wikipedia/nome-cientifico', async (req, res) => {
  const { nomePopular } = validar(textoBusca('nomePopular'), req.query) as { nomePopular: string }
  res.json({ nomeCientifico: await Wikipedia.buscarNomeCientifico(nomePopular) })
})

produtosRoutes.get('/wikipedia/imagem', async (req, res) => {
  const { nomeCientifico } = validar(textoBusca('nomeCientifico'), req.query) as { nomeCientifico: string }
  res.json({ nomeCientifico, imageUrl: await Wikipedia.buscarUrlImagem(nomeCientifico) })
})

produtosRoutes.get('/:id', async (req, res) => {
  res.json(await ProdutoService.buscarPorId(idParam(req.params.id)))
})

produtosRoutes.post('/', async (req, res) => {
  res.status(201).json(await ProdutoService.criar(validar(produtoCriarSchema, req.body), req.usuario?.id))
})

produtosRoutes.put('/:id', async (req, res) => {
  res.json(await ProdutoService.atualizar(idParam(req.params.id), validar(produtoAtualizarSchema, req.body)))
})

produtosRoutes.delete('/:id', async (req, res) => {
  await ProdutoService.excluir(idParam(req.params.id))
  res.status(204).send()
})

produtosRoutes.post('/:id/duplicar', async (req, res) => {
  const { manterEstoque } = validar(duplicarSchema, req.body ?? {})
  res.status(201).json(await ProdutoService.duplicar(idParam(req.params.id), manterEstoque, req.usuario?.id))
})

produtosRoutes.get('/:id/estoque/movimentacoes', async (req, res) => {
  res.json(await ProdutoService.movimentacoes(idParam(req.params.id), req.query))
})

produtosRoutes.post('/:id/estoque/movimentacoes', async (req, res) => {
  const dados = validar(movimentacaoSchema, req.body)
  res.status(201).json(await ProdutoService.movimentar(idParam(req.params.id), dados, req.usuario?.id))
})

produtosRoutes.delete('/:id/estoque/movimentacoes/:idMovimentacao', async (req, res) => {
  res.json(await ProdutoService.desfazerUltima(idParam(req.params.id), idParam(req.params.idMovimentacao)))
})

produtosRoutes.post('/:id/imagem-wikipedia', async (req, res) => {
  const id = idParam(req.params.id)
  const { nomeCientifico, imageUrl } = validar(z.object({
    nomeCientifico: z.string().trim().min(1).max(255),
    imageUrl: z.string().url(),
  }), req.body)
  const imagem = await Wikipedia.baixarImagem(imageUrl)
  const anexo = await AnexoService.criar(AnexoService.DONOS.produto, id, {
    originalname: Wikipedia.nomeArquivo(nomeCientifico, imagem.mimeType),
    mimetype: imagem.mimeType,
    size: imagem.buffer.length,
    buffer: imagem.buffer,
  })
  res.status(201).json(anexo)
})

produtosRoutes.use('/:id/anexos', anexosDoProdutoRoutes)
