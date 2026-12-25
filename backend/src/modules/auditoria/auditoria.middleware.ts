import type { NextFunction, Request, Response } from 'express'
import { contextoDe, lerInstantaneo, registrar } from './auditoria.service'
import { resolverEvento } from './rotas'

/**
 * Audita as mutações de um recurso. Montado DEPOIS de `autenticar`
 * (`api.use('/clientes', autenticar, auditarMutacoes, rotas)`), então só
 * requisições autenticadas chegam aqui.
 *
 * - GET e rotas não mapeadas passam direto, sem custo;
 * - para mutações sobre um registro, lê a linha antes do handler e de novo
 *   depois da resposta 2xx, e grava só o diff dos campos permitidos;
 * - o body da requisição nunca é gravado; da resposta só se usa o `id`
 *   (registro criado, pedido gerado na conversão etc.);
 * - grava no evento `finish`, depois da resposta enviada: uma falha aqui
 *   nunca muda o status que o usuário recebeu;
 * - respostas 4xx/5xx não geram registro.
 *
 * O "antes" é lido fora da transação do serviço: com duas edições simultâneas
 * do mesmo registro o diff pode incluir a mudança da outra. Para uma trilha
 * de demo é um compromisso aceitável em troca de não acoplar cada serviço.
 */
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
