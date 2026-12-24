import type { NextFunction, Request, Response } from 'express'
import { MulterError } from 'multer'
import { env } from '../config/env'
import { AppError } from '../utils/AppError'

interface ErroMysql extends Error {
  code?: string
}

// Express identifica o handler de erro pela aridade (4 argumentos).
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ erro: err.message })
  }

  if (err instanceof MulterError) {
    const mensagem =
      err.code === 'LIMIT_FILE_SIZE'
        ? `Arquivo muito grande. Máximo: ${env().MAX_FILE_SIZE_MB} MB.`
        : 'Falha no envio do arquivo.'
    return res.status(400).json({ erro: mensagem })
  }

  // JSON malformado no corpo da requisição
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ erro: 'JSON inválido.' })
  }

  const codigo = (err as ErroMysql)?.code
  if (codigo === 'ER_DUP_ENTRY') return res.status(409).json({ erro: 'Registro duplicado.' })
  if (codigo === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ erro: 'Registro relacionado não existe.' })
  if (codigo === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(409).json({ erro: 'Registro está vinculado a outros dados.' })
  }

  console.error('[erro interno]', err)
  return res.status(500).json({ erro: 'Erro interno do servidor.' })
}
