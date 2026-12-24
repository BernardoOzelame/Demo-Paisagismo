import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { autenticar } from '../../middlewares/auth'
import { validar } from '../../utils/validacao'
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
  res.json(await AuthService.login(email, senha))
})

authRoutes.get('/me', autenticar, (req, res) => {
  res.json(req.usuario)
})
