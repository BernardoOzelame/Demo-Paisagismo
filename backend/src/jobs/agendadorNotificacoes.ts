import cron from 'node-cron'
import { env } from '../config/env'
import { reavaliar } from '../modules/notificacoes/scanner'

/**
 * Reavaliação periódica das notificações (vencimentos e estoque).
 *
 * - A cada 10 minutos, no fuso APP_TIMEZONE. O horário é constante de código
 *   (não há variável de ambiente própria); o original lia NOTIF_CRON.
 * - Roda uma vez na subida, para o sino já abrir atualizado.
 * - noOverlap evita sobreposição no mesmo processo; entre processos quem
 *   garante a não duplicidade é o UNIQUE em notificacoes.chaveAtiva.
 */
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
