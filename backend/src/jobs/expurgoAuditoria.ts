import cron from 'node-cron'
import { env } from '../config/env'
import { expurgar } from '../modules/auditoria/auditoria.service'

export const EXPURGO_AUDITORIA_CRON = '30 3 * * *'

async function executar(origem: string) {
  const dias = env().AUDITORIA_RETENCAO_DIAS
  try {
    const apagados = await expurgar(dias)
    if (apagados) console.log(`[auditoria] ${origem}: ${apagados} registro(s) com mais de ${dias} dias apagado(s).`)
  } catch (err) {
    console.error(`[auditoria] ${origem}: falha no expurgo.`, err)
  }
}

export function iniciarExpurgoAuditoria() {
  const { APP_TIMEZONE, CRON_ENABLED } = env()
  if (!CRON_ENABLED) {
    console.log('[auditoria] expurgo desligado (CRON_ENABLED=false).')
    return
  }
  cron.schedule(EXPURGO_AUDITORIA_CRON, () => executar('agendamento'), {
    name: 'expurgo-auditoria',
    timezone: APP_TIMEZONE,
    noOverlap: true,
  })
  void executar('inicialização')
}
