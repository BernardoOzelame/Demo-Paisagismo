import { env } from './config/env'
import { criarApp } from './app'
import { iniciarAgendadorNotificacoes } from './jobs/agendadorNotificacoes'
import { iniciarExpurgoAuditoria } from './jobs/expurgoAuditoria'
import { iniciarAgendadorRecorrencias } from './jobs/agendadorRecorrencias'

const { PORT } = env()

criarApp().listen(PORT, () => {
  console.log(`API do Paisagismo Demo em http://localhost:${PORT}`)
  void iniciarAgendadorRecorrencias().then(iniciarAgendadorNotificacoes)
  iniciarExpurgoAuditoria()
})
