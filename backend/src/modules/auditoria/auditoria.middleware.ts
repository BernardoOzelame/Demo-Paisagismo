import type { NextFunction, Request, Response } from 'express'
import { contextoDe, lerInstantaneo, registrar } from './auditoria.service'
import { resolverEvento } from './rotas'

export async function auditarMutacoes(req: Request, res: Response, next: NextFunction) {
  const recurso = req.baseUrl.split('/').pop() ?? ''
  const evento = resolverEvento(req.method, recurso, req.path)
  if (!evento) return next()

  const antes = evento.comInstantaneo && evento.idEntidade
    ? await lerInstantaneo(evento.tabela, evento.idEntidade)
    : null

  let corpo: unknown
  const jsonOriginal = res.json.bind(res)
  res.json = (body: unknown) => {
    corpo = body
    return jsonOriginal(body)
  }

  res.once('finish', () => {
    if (res.statusCode < 200 || res.statusCode >= 300) return
    void (async () => {
      const idResposta = (corpo as { id?: unknown } | null)?.id
      const idGerado = typeof idResposta === 'number' && idResposta > 0 ? idResposta : null
      const idEntidade = evento.idEntidade ?? (evento.acao === 'CRIAR' ? idGerado : null)

      const depois = evento.comInstantaneo && idEntidade ? await lerInstantaneo(evento.tabela, idEntidade) : null
      const extras: Record<string, unknown> = {}
      if (evento.idSubRegistro) extras.idSubRegistro = evento.idSubRegistro
      if (idGerado && idGerado !== idEntidade) extras.idGerado = idGerado
      if (evento.acao === 'IMPORTAR') {
        const importados = (corpo as { importados?: unknown } | null)?.importados
        if (typeof importados === 'number') extras.importados = importados
      }

      await registrar({
        ...contextoDe(req),
        acao: evento.acao,
        entidade: evento.entidade,
        idEntidade,
        antes,
        depois,
        extras,
      })
    })().catch(err => console.error('[auditoria] erro inesperado:', err))
  })
  next()
}
