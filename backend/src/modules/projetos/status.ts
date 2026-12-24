/**
 * Regras de status e datas dos projetos, sem banco.
 *
 * O original aceitava qualquer troca de status (inclusive reativar um projeto
 * cancelado como "a fazer") e nunca mexia nas datas.
 */
import { AppError } from '../../utils/AppError'

export const STATUS_PROJETO = ['aFazer', 'emAndamento', 'concluido', 'cancelado'] as const
export type StatusProjeto = (typeof STATUS_PROJETO)[number]

/** Para onde cada status pode ir. Concluído e cancelado só podem ser reabertos. */
export const TRANSICOES: Record<StatusProjeto, readonly StatusProjeto[]> = {
  aFazer: ['emAndamento', 'cancelado'],
  emAndamento: ['aFazer', 'concluido', 'cancelado'],
  concluido: ['emAndamento'],
  cancelado: ['emAndamento'],
}

const ROTULOS: Record<StatusProjeto, string> = {
  aFazer: 'A fazer',
  emAndamento: 'Em andamento',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
}

export interface DatasProjeto {
  dataInicio: string | null
  dataPrevistaFim: string | null
  dataFim: string | null
}

export interface PlanoStatus {
  status: StatusProjeto
  dataInicio: string | null
  dataFim: string | null
}

export function transicoesPermitidas(atual: StatusProjeto): StatusProjeto[] {
  return [...(TRANSICOES[atual] ?? [])]
}

/**
 * Valida a troca de status e calcula as datas resultantes:
 * - em andamento sem data de início: início = hoje;
 * - concluído: fim = hoje (e início = hoje, se ainda vazio);
 * - reabrir (concluído/cancelado -> em andamento) ou voltar: fim é limpo.
 */
export function planejarStatus(
  atual: StatusProjeto,
  novo: StatusProjeto,
  datas: DatasProjeto,
  hoje: string,
): PlanoStatus {
  if (atual === novo) throw new AppError(`O projeto já está "${ROTULOS[novo]}".`)
  if (!TRANSICOES[atual]?.includes(novo)) {
    throw new AppError(`Não é possível passar de "${ROTULOS[atual]}" para "${ROTULOS[novo]}".`)
  }

  let dataInicio = datas.dataInicio
  let dataFim: string | null = null
  if (novo === 'emAndamento' && !dataInicio) dataInicio = hoje
  if (novo === 'concluido') {
    dataFim = hoje
    if (!dataInicio) dataInicio = hoje
    // Concluir antes do início informado (início futuro) deixaria fim < início
    if (dataInicio > hoje) dataInicio = hoje
  }
  if (novo === 'cancelado') dataFim = datas.dataFim
  return { status: novo, dataInicio, dataFim }
}

/** Previsão de término não pode ser anterior ao início. */
export function validarDatas(datas: Pick<DatasProjeto, 'dataInicio' | 'dataPrevistaFim'>) {
  if (datas.dataInicio && datas.dataPrevistaFim && datas.dataPrevistaFim < datas.dataInicio) {
    throw new AppError('A previsão de término não pode ser anterior à data de início.')
  }
}
