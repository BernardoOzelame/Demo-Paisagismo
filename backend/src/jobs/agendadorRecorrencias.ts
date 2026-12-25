import cron from 'node-cron'
import { env } from '../config/env'
import { gerarContasPendentes } from '../modules/recorrencias/recorrencias.service'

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
