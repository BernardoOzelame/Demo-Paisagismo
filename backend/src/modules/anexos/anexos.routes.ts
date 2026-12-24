import { Router } from 'express'
import { uploadArquivo } from '../../middlewares/upload'
import { AppError } from '../../utils/AppError'
import { idParam } from '../../utils/validacao'
import * as AnexoService from './anexos.service'

/** Rotas de anexos de um dono, montadas em /<recurso>/:id/anexos. */
export function criarRotasDeAnexos(dono: AnexoService.DonoAnexo) {
  const rotas = Router({ mergeParams: true })
  const idDono = (req: { params: unknown }) => idParam((req.params as { id?: string }).id)

  rotas.get('/', async (req, res) => {
    res.json(await AnexoService.listar(dono, idDono(req)))
  })

  rotas.post('/', uploadArquivo, async (req, res) => {
    if (!req.file) throw new AppError('Nenhum arquivo enviado (campo "arquivo").', 400)
    res.status(201).json(await AnexoService.criar(dono, idDono(req), req.file))
  })

  rotas.delete('/:anexoId', async (req, res) => {
    await AnexoService.excluir(dono, idDono(req), idParam(req.params.anexoId))
    res.status(204).send()
  })
  return rotas
}

export const anexosDaContaRoutes = criarRotasDeAnexos(AnexoService.DONOS.contaPagar)
export const anexosDoProdutoRoutes = criarRotasDeAnexos(AnexoService.DONOS.produto)
export const anexosDoProjetoRoutes = criarRotasDeAnexos(AnexoService.DONOS.projeto)

// Só imagens e PDF abrem no navegador; o resto é sempre baixado.
const EXIBIVEIS_INLINE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])

/** Montado em /anexos (rota mantida por compatibilidade com o front-end). */
export const anexosRoutes = Router()

anexosRoutes.get('/:id/imagem', async (req, res) => {
  const anexo = await AnexoService.buscarDados(idParam(req.params.id))
  const tipo = EXIBIVEIS_INLINE.has(anexo.mimeType) ? 'inline' : 'attachment'
  res.set({
    'Content-Type': anexo.mimeType,
    'Content-Disposition': AnexoService.contentDisposition(tipo, anexo.nomeOriginal),
    'Cache-Control': 'private, max-age=86400',
  })
  res.send(anexo.dados)
})
