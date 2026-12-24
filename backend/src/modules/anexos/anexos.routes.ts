import { Router } from 'express'
import { uploadArquivo } from '../../middlewares/upload'
import { AppError } from '../../utils/AppError'
import { idParam } from '../../utils/validacao'
import * as AnexoService from './anexos.service'

/** Montado em /contas-pagar/:id/anexos */
export const anexosDaContaRoutes = Router({ mergeParams: true })

anexosDaContaRoutes.get('/', async (req, res) => {
  res.json(await AnexoService.listar(idParam((req.params as { id?: string }).id)))
})

anexosDaContaRoutes.post('/', uploadArquivo, async (req, res) => {
  const idConta = idParam((req.params as { id?: string }).id)
  if (!req.file) throw new AppError('Nenhum arquivo enviado (campo "arquivo").', 400)
  res.status(201).json(await AnexoService.criar(idConta, req.file))
})

anexosDaContaRoutes.delete('/:anexoId', async (req, res) => {
  const idConta = idParam((req.params as { id?: string }).id)
  await AnexoService.excluir(idConta, idParam(req.params.anexoId))
  res.status(204).send()
})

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
