/**
 * Cálculo de vencimentos de contas recorrentes.
 *
 * Funções puras sobre datas de calendário ('YYYY-MM-DD'): não dependem do fuso
 * do processo, do relógio nem do banco. "Hoje" sempre chega por parâmetro, o
 * que torna o comportamento determinístico e testável.
 */

export type Frequencia = 'semanal' | 'mensal' | 'anual'

export interface RegraRecorrencia {
  frequencia: Frequencia
  /** semanal: 0 (domingo) a 6 (sábado); mensal/anual: 1 a 31 */
  diaVencimento: number
  /** só para anual: 1 a 12 */
  mesVencimento: number | null
  /** quantos dias antes do vencimento a conta deve ser lançada */
  diasAntecedencia: number
  dataInicio: string
  dataFim: string | null
}

export interface DataPartes {
  ano: number
  mes: number
  dia: number
}

/** Teto de lançamentos por execução: evita laço gigante numa regra mal cadastrada. */
export const LIMITE_CICLOS_POR_EXECUCAO = 60

export function parseData(iso: string): DataPartes {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) throw new Error(`Data inválida: ${iso}`)
  return { ano: Number(m[1]), mes: Number(m[2]), dia: Number(m[3]) }
}

export function formatarData({ ano, mes, dia }: DataPartes): string {
  return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

function chave({ ano, mes, dia }: DataPartes): number {
  return ano * 10_000 + mes * 100 + dia
}

export function diasNoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate()
}

function diaDaSemana({ ano, mes, dia }: DataPartes): number {
  return new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay()
}

export function somarDias(p: DataPartes, dias: number): DataPartes {
  const d = new Date(Date.UTC(p.ano, p.mes - 1, p.dia + dias))
  return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() }
}

/** Dia `diaVencimento` no mês informado, limitado ao último dia (31 -> 30, 28 ou 29). */
function noMes(ano: number, mes: number, diaVencimento: number): DataPartes {
  return { ano, mes, dia: Math.min(diaVencimento, diasNoMes(ano, mes)) }
}

/**
 * Próximo vencimento depois de `atual`.
 *
 * Mensal/anual partem sempre de `diaVencimento`, não do dia do ciclo anterior:
 * dia 31 -> 28/02 -> 31/03 (e não 28/03, como aconteceria somando um mês ao
 * vencimento anterior).
 */
export function proximoVencimento(atual: DataPartes, regra: RegraRecorrencia): DataPartes {
  switch (regra.frequencia) {
    case 'semanal':
      return somarDias(atual, 7)
    case 'anual':
      return noMes(atual.ano + 1, mesAnual(regra), regra.diaVencimento)
    case 'mensal': {
      const virouAno = atual.mes === 12
      return noMes(virouAno ? atual.ano + 1 : atual.ano, virouAno ? 1 : atual.mes + 1, regra.diaVencimento)
    }
  }
}

function mesAnual(regra: RegraRecorrencia): number {
  if (regra.mesVencimento == null) throw new Error('Recorrência anual sem mês de vencimento.')
  return regra.mesVencimento
}

/** Primeiro vencimento igual ou posterior a `dataInicio`. */
export function primeiroVencimento(regra: RegraRecorrencia): DataPartes {
  const inicio = parseData(regra.dataInicio)

  if (regra.frequencia === 'semanal') {
    const deslocamento = (regra.diaVencimento - diaDaSemana(inicio) + 7) % 7
    return somarDias(inicio, deslocamento)
  }

  const mes = regra.frequencia === 'anual' ? mesAnual(regra) : inicio.mes
  const candidato = noMes(inicio.ano, mes, regra.diaVencimento)
  return chave(candidato) >= chave(inicio) ? candidato : proximoVencimento(candidato, regra)
}

export function validarRegra(regra: RegraRecorrencia): string | null {
  const { frequencia, diaVencimento, mesVencimento, diasAntecedencia, dataInicio, dataFim } = regra
  if (!Number.isInteger(diaVencimento)) return 'Dia de vencimento inválido.'
  if (frequencia === 'semanal' && (diaVencimento < 0 || diaVencimento > 6)) {
    return 'Dia da semana inválido (0 = domingo ... 6 = sábado).'
  }
  if (frequencia !== 'semanal' && (diaVencimento < 1 || diaVencimento > 31)) {
    return 'Dia do vencimento inválido (1 a 31).'
  }
  if (frequencia === 'anual' && (mesVencimento == null || !Number.isInteger(mesVencimento) || mesVencimento < 1 || mesVencimento > 12)) {
    return 'Mês do vencimento inválido (1 a 12) para recorrência anual.'
  }
  if (!Number.isInteger(diasAntecedencia) || diasAntecedencia < 0 || diasAntecedencia > 365) {
    return 'Dias de antecedência deve ser um inteiro entre 0 e 365.'
  }
  if (dataFim && dataFim < dataInicio) return 'Data de fim não pode ser anterior à data de início.'
  return null
}

/**
 * Vencimentos que já devem estar lançados em `hoje`.
 *
 * Continua a partir do último vencimento gerado (ou do primeiro, se nunca
 * gerou). Um ciclo é devido quando `vencimento - diasAntecedencia <= hoje` e o
 * vencimento não passa de `dataFim`.
 *
 * `truncado` indica que o limite foi atingido e ainda há ciclos devidos — a
 * próxima execução continua de onde esta parou. (No original a flag ficava
 * verdadeira na última volta do laço mesmo quando não sobrava nada.)
 */
export function vencimentosDevidos(
  regra: RegraRecorrencia,
  opcoes: { ultimoVencimento: string | null; hoje: string; limite?: number },
): { datas: string[]; truncado: boolean } {
  const limite = opcoes.limite ?? LIMITE_CICLOS_POR_EXECUCAO
  const hoje = chave(parseData(opcoes.hoje))
  const fim = regra.dataFim ? chave(parseData(regra.dataFim)) : Infinity

  const estaDevido = (vencimento: DataPartes) =>
    chave(vencimento) <= fim && chave(somarDias(vencimento, -regra.diasAntecedencia)) <= hoje

  let ciclo = opcoes.ultimoVencimento
    ? proximoVencimento(parseData(opcoes.ultimoVencimento), regra)
    : primeiroVencimento(regra)

  const datas: string[] = []
  while (datas.length < limite && estaDevido(ciclo)) {
    datas.push(formatarData(ciclo))
    ciclo = proximoVencimento(ciclo, regra)
  }
  return { datas, truncado: estaDevido(ciclo) }
}
