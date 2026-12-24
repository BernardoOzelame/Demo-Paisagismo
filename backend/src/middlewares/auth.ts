import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../config/env'
import { AppError } from '../utils/AppError'
import { usuarioAtivo, type UsuarioToken } from '../modules/auth/auth.service'

export async function autenticar(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) throw new AppError('Token não fornecido.', 401)

  let payload: UsuarioToken
  try {
    payload = jwt.verify(header.slice(7), env().JWT_SECRET) as UsuarioToken
  } catch {
    throw new AppError('Token inválido ou expirado.', 401)
  }

  // Desativar um usuário revoga o acesso mesmo com token ainda válido.
  if (!(await usuarioAtivo(payload.id))) throw new AppError('Usuário inativo ou removido.', 401)

  req.usuario = { id: payload.id, nome: payload.nome, email: payload.email }
  next()
}
