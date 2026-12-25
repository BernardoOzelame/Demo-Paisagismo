import { describe, expect, it } from 'vitest'
import { centavos, DIAS_ALERTA, filtrosDashboard } from '../../src/modules/dashboard/dashboard.filtros'

describe('filtrosDashboard', () => {
  it('janela de alerta vai até hoje + 7 dias (inclusive), sem data inicial', () => {
    const f = filtrosDashboard('2026-12-10')
    expect(DIAS_ALERTA).toBe(7)
    expect(f.limiteAlerta).toBe('2026-12-17')
    expect(f.contasReceberAlerta).toEqual({ status: 'emAberto', dataFim: '2026-12-17' })
    expect(f.contasPagarAlerta).toEqual({ status: 'emAberto', dataFim: '2026-12-17' })
    // sem dataInicio: as vencidas entram
    expect(f.contasReceberAlerta).not.toHaveProperty('dataInicio')
  })

  it('atravessa fim de mês, de ano e fevereiro de ano bissexto', () => {
    expect(filtrosDashboard('2026-12-28').limiteAlerta).toBe('2027-01-04')
    expect(filtrosDashboard('2028-02-25').limiteAlerta).toBe('2028-03-03')
    expect(filtrosDashboard('2027-02-25').limiteAlerta).toBe('2027-03-04')
  })

  it('não depende do fuso do processo: só aritmética de calendário', () => {
    // 2026-03-08 é início do horário de verão nos EUA; o resultado não muda
    expect(filtrosDashboard('2026-03-05').limiteAlerta).toBe('2026-03-12')
    expect(filtrosDashboard('2026-11-01').limiteAlerta).toBe('2026-11-08')
  })

  it('estoque conta só vendáveis ativos zerados ou críticos', () => {
    expect(filtrosDashboard('2026-12-10').estoqueAtencao).toEqual({
      status: 'ativo', vendaveis: '1', situacaoEstoque: 'zerado,critico',
    })
  })
})

describe('centavos', () => {
  it('converte somas do banco (DECIMAL, string, null) em inteiro', () => {
    expect(centavos(12345)).toBe(12345)
    expect(centavos('27976')).toBe(27976)
    expect(centavos(null)).toBe(0)
    expect(centavos(undefined)).toBe(0)
    expect(centavos('abc')).toBe(0)
    expect(centavos(1.0000001)).toBe(1)
  })
})
