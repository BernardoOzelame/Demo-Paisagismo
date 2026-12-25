import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env'
import { autenticar } from './middlewares/auth'
import { errorHandler } from './middlewares/errorHandler'
import { anexosRoutes } from './modules/anexos/anexos.routes'
import { auditarMutacoes } from './modules/auditoria/auditoria.middleware'
import { auditoriaRoutes } from './modules/auditoria/auditoria.routes'
import { authRoutes } from './modules/auth/auth.routes'
import { categoriasRoutes } from './modules/categorias/categorias.routes'
import { clientesRoutes } from './modules/clientes/clientes.routes'
import { contasPagarRoutes } from './modules/contasPagar/contasPagar.routes'
import { contasReceberRoutes } from './modules/contasReceber/contasReceber.routes'
import { dashboardRoutes } from './modules/dashboard/dashboard.routes'
import { notificacoesRoutes } from './modules/notificacoes/notificacoes.routes'
import { orcamentosRoutes } from './modules/orcamentos/orcamentos.routes'
import { pedidosRoutes } from './modules/pedidos/pedidos.routes'
import { produtosRoutes } from './modules/produtos/produtos.routes'
import { projetosRoutes } from './modules/projetos/projetos.routes'
import { recorrenciasRoutes } from './modules/recorrencias/recorrencias.routes'
import { usuariosRoutes } from './modules/usuarios/usuarios.routes'

export function criarApp() {
  const app = express()
  const origens = env()
    .ALLOWED_ORIGINS.split(',')
    .map(o => o.trim())
    .filter(Boolean)

  app.disable('x-powered-by')
  app.set('trust proxy', env().TRUST_PROXY) // IP real atrás de proxy: rate limit e auditoria
  app.use(helmet())
  app.use(cors({ origin: origens, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }))
  app.use(express.json({ limit: '1mb' }))

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  // Mutações de cada recurso passam pela auditoria depois da autenticação
  const protegida = [autenticar, auditarMutacoes]
  const api = express.Router()
  api.use('/auth', authRoutes)
  api.use('/dashboard', autenticar, dashboardRoutes)
  api.use('/clientes', ...protegida, clientesRoutes)
  api.use('/categorias', ...protegida, categoriasRoutes)
  api.use('/contas-pagar', ...protegida, contasPagarRoutes)
  api.use('/contas-pagar-recorrencias', ...protegida, recorrenciasRoutes)
  api.use('/anexos', autenticar, anexosRoutes)
  api.use('/contas-receber', ...protegida, contasReceberRoutes)
  api.use('/produtos', ...protegida, produtosRoutes)
  api.use('/projetos', ...protegida, projetosRoutes)
  api.use('/orcamentos', ...protegida, orcamentosRoutes)
  api.use('/pedidos', ...protegida, pedidosRoutes)
  api.use('/usuarios', ...protegida, usuariosRoutes)
  api.use('/notificacoes', autenticar, notificacoesRoutes)
  api.use('/auditoria', autenticar, auditoriaRoutes)
  app.use('/api', api)

  app.use((_req, res) => {
    res.status(404).json({ erro: 'Rota não encontrada.' })
  })
  app.use(errorHandler)
  return app
}
