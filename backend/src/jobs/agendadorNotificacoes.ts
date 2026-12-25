import cron from 'node-cron'
import { env } from '../config/env'
import { reavaliar } from '../modules/notificacoes/scanner'

export const NOTIFICACOES_CRON = '*/10 * * * *'

async function executar(origem: string) {
  try {
    const { criadas, atualizadas, resolvidas } = await reavaliar()
    if (criadas || atualizadas || resolvidas) {
      console.log(`[notificacoes] ${origem}: ${criadas} criada(s), ${atualizadas} atualizada(s), ${resolvidas} resolvida(s).`)
    }
  } catch (err) {
    console.error(`[notificacoes] ${origem}: falha na reavaliação.`, err)
  }
}

export function iniciarAgendadorNotificacoes() {
  const { APP_TIMEZONE, CRON_ENABLED } = env()
  if (!CRON_ENABLED) {
    console.log('[notificacoes] agendador desligado (CRON_ENABLED=false).')
    return
  }
  cron.schedule(NOTIFICACOES_CRON, () => executar('agendamento'), {
    name: 'reavaliar-notificacoes',
    timezone: APP_TIMEZONE,
    noOverlap: true,
  })
  void executar('inicialização')
}
