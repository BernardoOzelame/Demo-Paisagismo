import cron from 'node-cron'
import { env } from '../config/env'
import { gerarContasPendentes } from '../modules/recorrencias/recorrencias.service'

/**
 * Geração automática das contas recorrentes.
 *
 * - Roda no horário de RECORRENCIA_CRON, no fuso APP_TIMEZONE (o original
 *   dependia do fuso do servidor, normalmente UTC em hospedagens).
 * - Roda uma vez na subida, para cobrir ciclos perdidos com o processo parado.
 * - noOverlap evita sobreposição no mesmo processo; entre processos (várias
 *   réplicas) quem garante a não duplicidade é o UNIQUE no banco.
 */
async function executar(origem: string) {
  try {
    const { totalGeradas, erros } = await gerarContasPendentes()
    if (totalGeradas || erros.length) {
      console.log(`[recorrencias] ${origem}: ${totalGeradas} conta(s) gerada(s), ${erros.length} erro(s).`)
    }
  } catch (err) {
    console.error(`[recorrencias] ${origem}: falha na geração automática.`, err)
  }
}

/** Devolve a promessa da rodada inicial (já trata os próprios erros). */
export function iniciarAgendadorRecorrencias(): Promise<void> {
  const { RECORRENCIA_CRON, APP_TIMEZONE, CRON_ENABLED } = env()
  if (!CRON_ENABLED) {
    console.log('[recorrencias] agendador desligado (CRON_ENABLED=false).')
    return Promise.resolve()
  }
  if (!cron.validate(RECORRENCIA_CRON)) {
    throw new Error(`RECORRENCIA_CRON inválida: "${RECORRENCIA_CRON}"`)
  }
  cron.schedule(RECORRENCIA_CRON, () => executar('agendamento'), {
    name: 'gerar-contas-recorrentes',
    timezone: APP_TIMEZONE,
    noOverlap: true,
  })
  return executar('inicialização')
}
