import { describe, expect, it } from 'vitest'
import {
  primeiroVencimento,
  proximoVencimento,
  parseData,
  formatarData,
  validarRegra,
  vencimentosDevidos,
  type RegraRecorrencia,
} from '../../src/modules/recorrencias/calendario'
import { hojeNoFuso } from '../../src/utils/datas'

function regra(parcial: Partial<RegraRecorrencia>): RegraRecorrencia {
  return {
    frequencia: 'mensal',
    diaVencimento: 10,
    mesVencimento: null,
    diasAntecedencia: 0,
    dataInicio: '2026-01-01',
    dataFim: null,
    ...parcial,
  }
}

/** Encadeia n vencimentos a partir do primeiro. */
function sequencia(r: RegraRecorrencia, n: number): string[] {
  const datas: string[] = []
  let atual = primeiroVencimento(r)
  for (let i = 0; i < n; i++) {
    datas.push(formatarData(atual))
    atual = proximoVencimento(atual, r)
  }
  return datas
}

describe('mensal: virada de mês e de ano', () => {
  it('começa no mês seguinte quando o dia já passou no mês de início', () => {
    expect(formatarData(primeiroVencimento(regra({ diaVencimento: 10, dataInicio: '2026-01-15' })))).toBe('2026-02-10')
  })

  it('começa no próprio mês quando o dia ainda não passou (inclusive o próprio dia)', () => {
    expect(formatarData(primeiroVencimento(regra({ diaVencimento: 10, dataInicio: '2026-01-10' })))).toBe('2026-01-10')
  })

  it('vira o ano de dezembro para janeiro', () => {
    const r = regra({ diaVencimento: 10 })
    expect(formatarData(proximoVencimento(parseData('2026-12-10'), r))).toBe('2027-01-10')
  })

  it('gera uma sequência contínua atravessando o ano', () => {
    expect(sequencia(regra({ diaVencimento: 5, dataInicio: '2026-11-01' }), 4)).toEqual([
      '2026-11-05', '2026-12-05', '2027-01-05', '2027-02-05',
    ])
  })
})

describe('mensal: dia 31', () => {
  it('usa o último dia nos meses curtos e volta ao 31 nos meses longos', () => {
    expect(sequencia(regra({ diaVencimento: 31, dataInicio: '2027-01-01' }), 6)).toEqual([
      '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30',
    ])
  })

  it('usa 29 de fevereiro em ano bissexto', () => {
    expect(sequencia(regra({ diaVencimento: 31, dataInicio: '2028-01-31' }), 3)).toEqual([
      '2028-01-31', '2028-02-29', '2028-03-31',
    ])
  })

  it('não "gruda" no dia 28 depois de fevereiro (continua a partir do último gerado)', () => {
    const r = regra({ diaVencimento: 31 })
    expect(formatarData(proximoVencimento(parseData('2027-02-28'), r))).toBe('2027-03-31')
  })

  it('início em 15/02 com dia 31 vence no fim de fevereiro', () => {
    expect(formatarData(primeiroVencimento(regra({ diaVencimento: 31, dataInicio: '2027-02-15' })))).toBe('2027-02-28')
  })

  it('dia 30 em fevereiro também é ajustado', () => {
    expect(sequencia(regra({ diaVencimento: 30, dataInicio: '2027-01-30' }), 3)).toEqual([
      '2027-01-30', '2027-02-28', '2027-03-30',
    ])
  })

  it('virada de ano com dia 31', () => {
    expect(formatarData(proximoVencimento(parseData('2026-12-31'), regra({ diaVencimento: 31 })))).toBe('2027-01-31')
  })
})

describe('anual', () => {
  it('29/02 cai em 28/02 nos anos comuns e volta a 29/02 no bissexto', () => {
    const r = regra({ frequencia: 'anual', diaVencimento: 29, mesVencimento: 2, dataInicio: '2028-01-01' })
    expect(sequencia(r, 5)).toEqual(['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29'])
  })

  it('pula para o ano seguinte quando a data do ano de início já passou', () => {
    const r = regra({ frequencia: 'anual', diaVencimento: 15, mesVencimento: 3, dataInicio: '2026-06-01' })
    expect(formatarData(primeiroVencimento(r))).toBe('2027-03-15')
  })
})

describe('semanal', () => {
  it('primeiro vencimento é o próximo dia da semana configurado', () => {
    // 2026-12-24 é quinta-feira (4); sexta = 5
    expect(formatarData(primeiroVencimento(regra({ frequencia: 'semanal', diaVencimento: 5, dataInicio: '2026-12-24' })))).toBe('2026-12-25')
  })

  it('se o início já é o dia da semana, vence no próprio dia', () => {
    expect(formatarData(primeiroVencimento(regra({ frequencia: 'semanal', diaVencimento: 4, dataInicio: '2026-12-24' })))).toBe('2026-12-24')
  })

  it('soma 7 dias atravessando mês e ano', () => {
    expect(sequencia(regra({ frequencia: 'semanal', diaVencimento: 4, dataInicio: '2026-12-24' }), 3)).toEqual([
      '2026-12-24', '2026-12-31', '2027-01-07',
    ])
  })
})

describe('vencimentosDevidos', () => {
  it('gera os ciclos atrasados de uma vez (servidor ficou parado)', () => {
    const r = regra({ diaVencimento: 10, dataInicio: '2026-09-01' })
    expect(vencimentosDevidos(r, { ultimoVencimento: null, hoje: '2026-12-24' })).toEqual({
      datas: ['2026-09-10', '2026-10-10', '2026-11-10', '2026-12-10'],
      truncado: false,
    })
  })

  it('continua a partir do último vencimento já gerado', () => {
    const r = regra({ diaVencimento: 10, dataInicio: '2026-09-01' })
    expect(vencimentosDevidos(r, { ultimoVencimento: '2026-11-10', hoje: '2026-12-24' }).datas).toEqual(['2026-12-10'])
  })

  it('nada a gerar quando o próximo vencimento ainda não chegou', () => {
    const r = regra({ diaVencimento: 10, dataInicio: '2026-09-01' })
    expect(vencimentosDevidos(r, { ultimoVencimento: '2026-12-10', hoje: '2026-12-24' }).datas).toEqual([])
  })

  it('o vencimento de hoje é devido', () => {
    const r = regra({ diaVencimento: 24, dataInicio: '2026-12-01' })
    expect(vencimentosDevidos(r, { ultimoVencimento: null, hoje: '2026-12-24' }).datas).toEqual(['2026-12-24'])
  })

  it('diasAntecedencia antecipa o lançamento', () => {
    const r = regra({ diaVencimento: 10, dataInicio: '2026-12-01', diasAntecedencia: 5 })
    expect(vencimentosDevidos(r, { ultimoVencimento: '2026-12-10', hoje: '2027-01-04' }).datas).toEqual([])
    expect(vencimentosDevidos(r, { ultimoVencimento: '2026-12-10', hoje: '2027-01-05' }).datas).toEqual(['2027-01-10'])
  })

  it('antecedência atravessando a virada de mês com dia 31', () => {
    // vencimento 28/02/2027, antecedência 3 -> lança em 25/02
    const r = regra({ diaVencimento: 31, dataInicio: '2027-01-01', diasAntecedencia: 3 })
    expect(vencimentosDevidos(r, { ultimoVencimento: '2027-01-31', hoje: '2027-02-24' }).datas).toEqual([])
    expect(vencimentosDevidos(r, { ultimoVencimento: '2027-01-31', hoje: '2027-02-25' }).datas).toEqual(['2027-02-28'])
  })

  it('respeita dataFim (inclusiva)', () => {
    const r = regra({ diaVencimento: 10, dataInicio: '2026-01-01', dataFim: '2026-03-10' })
    expect(vencimentosDevidos(r, { ultimoVencimento: null, hoje: '2026-12-24' }).datas).toEqual([
      '2026-01-10', '2026-02-10', '2026-03-10',
    ])
  })

  it('limita a quantidade por execução e sinaliza truncado', () => {
    const r = regra({ frequencia: 'semanal', diaVencimento: 1, dataInicio: '2026-01-01' })
    const { datas, truncado } = vencimentosDevidos(r, { ultimoVencimento: null, hoje: '2026-12-24', limite: 3 })
    expect(datas).toHaveLength(3)
    expect(truncado).toBe(true)
  })

  it('não sinaliza truncado quando os ciclos devidos cabem exatamente no limite', () => {
    // Regressão: no original a flag ficava true na última volta mesmo sem sobrar nada
    const r = regra({ diaVencimento: 10, dataInicio: '2026-10-01' })
    expect(vencimentosDevidos(r, { ultimoVencimento: null, hoje: '2026-12-24', limite: 3 })).toEqual({
      datas: ['2026-10-10', '2026-11-10', '2026-12-10'],
      truncado: false,
    })
  })
})

describe('validarRegra', () => {
  it.each([
    [{ frequencia: 'semanal', diaVencimento: 7 }, /semana/],
    [{ frequencia: 'mensal', diaVencimento: 0 }, /1 a 31/],
    [{ frequencia: 'mensal', diaVencimento: 32 }, /1 a 31/],
    [{ frequencia: 'anual', diaVencimento: 10, mesVencimento: null }, /Mês/],
    [{ frequencia: 'anual', diaVencimento: 10, mesVencimento: 13 }, /Mês/],
    [{ diasAntecedencia: -1 }, /antecedência/],
    [{ dataInicio: '2026-05-01', dataFim: '2026-04-30' }, /fim/],
  ] as const)('rejeita %o', (parcial, mensagem) => {
    expect(validarRegra(regra(parcial as Partial<RegraRecorrencia>))).toMatch(mensagem)
  })

  it('aceita regras válidas', () => {
    expect(validarRegra(regra({}))).toBeNull()
    expect(validarRegra(regra({ frequencia: 'semanal', diaVencimento: 0 }))).toBeNull()
    expect(validarRegra(regra({ frequencia: 'anual', diaVencimento: 31, mesVencimento: 12 }))).toBeNull()
  })
})

describe('hojeNoFuso', () => {
  it('usa o fuso da aplicação, não o do servidor', () => {
    // 02:00 UTC de 1º de janeiro ainda é 31/12 em São Paulo (UTC-3)
    const instante = new Date('2027-01-01T02:00:00Z')
    expect(hojeNoFuso('America/Sao_Paulo', instante)).toBe('2026-12-31')
    expect(hojeNoFuso('UTC', instante)).toBe('2027-01-01')
  })
})
