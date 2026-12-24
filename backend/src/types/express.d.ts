import type { UsuarioToken } from '../modules/auth/auth.service'

declare global {
  namespace Express {
    interface Request {
      usuario?: UsuarioToken
    }
  }
}

export {}
