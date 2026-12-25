import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { autenticar } from '../../middlewares/auth'
import { AppError } from '../../utils/AppError'
import { validar } from '../../utils/validacao'
import { contextoDe, registrar } from '../auditoria/auditoria.service'
import { truncar } from '../auditoria/sanitizacao'
import * as AuthService from './auth.service'

const loginSchema = z.object({
  email: z.string({ error: 'E-mail é obrigatório.' }).trim().toLowerCase().min(1, 'E-mail é obrigatório.').max(255),
  senha: z.string({ error: 'Senha é obrigatória.' }).min(1, 'Senha é obrigatória.').max(200),
})

// Proteção contra força bruta: 10 tentativas por IP a cada 15 minutos.
const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { erro: 'Muitas tentativas de login. Tente novamente em alguns minutos.' },
})

export const authRoutes = Router()

authRoutes.post('/login', limiteLogin, async (req, res) => {
  const { email, senha } = validar(loginSchema, req.body)
  let resultado: Awaited<ReturnType<typeof AuthService.login>>
  try {
    resultado = await AuthService.login(email, senha)
  } catch (err) {
    // Só o e-mail informado (truncado); a senha nunca. O rate limit acima
    // limita quantos registros de falha um mesmo IP consegue gerar.
    if (err instanceof AppError && err.statusCode === 401) {
      await registrar({ ...contextoDe(req), acao: 'LOGIN_FALHA', entidade: 'usuario', resumo: null, extras: { email: truncar(email, 100) } })
    }
    throw err
  }
  const { usuario } = resultado
  await registrar({ ...contextoDe(req), idUsuario: usuario.id, acao: 'LOGIN', entidade: 'usuario', idEntidade: usuario.id, resumo: usuario.nome })
  res.json(resultado)
})

authRoutes.get('/me', autenticar, (req, res) => {
  res.json(req.usuario)
})
