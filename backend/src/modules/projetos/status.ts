import { AppError } from '../../utils/AppError'

export const STATUS_PROJETO = ['aFazer', 'emAndamento', 'concluido', 'cancelado'] as const
export type StatusProjeto = (typeof STATUS_PROJETO)[number]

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
    if (dataInicio > hoje) dataInicio = hoje
  }
  if (novo === 'cancelado') dataFim = datas.dataFim
  return { status: novo, dataInicio, dataFim }
}

export function validarDatas(datas: Pick<DatasProjeto, 'dataInicio' | 'dataPrevistaFim'>) {
  if (datas.dataInicio && datas.dataPrevistaFim && datas.dataPrevistaFim < datas.dataInicio) {
    throw new AppError('A previsão de término não pode ser anterior à data de início.')
  }
}
