import { describe, expect, it } from 'vitest'
import { calcularDesfazer, calcularMovimento, situacaoEstoque } from '../../src/modules/produtos/estoque'

describe('calcularMovimento', () => {
  it('entrada soma ao saldo', () => {
    expect(calcularMovimento(10, 'entrada', 5)).toEqual({ tipo: 'entrada', quantidade: 5, saldoAnterior: 10, saldoApos: 15 })
  })

  it('saída subtrai e o delta é negativo', () => {
    expect(calcularMovimento(10, 'saida', 4)).toEqual({ tipo: 'saida', quantidade: -4, saldoAnterior: 10, saldoApos: 6 })
  })

  it('saída de todo o saldo zera', () => {
    expect(calcularMovimento(3.5, 'saida', 3.5).saldoApos).toBe(0)
  })

  it('saída maior que o saldo é recusada', () => {
    expect(() => calcularMovimento(2, 'saida', 2.001)).toThrow(/maior que o saldo/)
  })

  it('balanço define o saldo final e grava o delta', () => {
    expect(calcularMovimento(10, 'ajuste', 7)).toEqual({ tipo: 'ajuste', quantidade: -3, saldoAnterior: 10, saldoApos: 7 })
    expect(calcularMovimento(10, 'ajuste', 12).quantidade).toBe(2)
  })

  it('balanço para zero é válido (inventário não achou nada)', () => {
    expect(calcularMovimento(4, 'ajuste', 0)).toMatchObject({ quantidade: -4, saldoApos: 0 })
  })

  it('balanço igual ao saldo é recusado', () => {
    expect(() => calcularMovimento(4, 'ajuste', 4)).toThrow(/nada a ajustar/)
  })

  it('quantidades fracionadas não acumulam erro de ponto flutuante', () => {
    const a = calcularMovimento(0, 'entrada', 0.1)
    const b = calcularMovimento(a.saldoApos, 'entrada', 0.2)
    expect(b.saldoApos).toBe(0.3)
    expect(calcularMovimento(b.saldoApos, 'saida', 0.3).saldoApos).toBe(0)
  })

  it('recusa zero ou negativo em entrada e saída', () => {
    expect(() => calcularMovimento(5, 'entrada', 0)).toThrow(/maior que zero/)
    expect(() => calcularMovimento(5, 'entrada', -1)).toThrow(/maior que zero/)
    expect(() => calcularMovimento(5, 'saida', 0)).toThrow(/maior que zero/)
    expect(() => calcularMovimento(5, 'ajuste', -1)).toThrow(/negativo/)
  })

  it('arredonda para 3 casas (milésimos)', () => {
    expect(calcularMovimento(0, 'entrada', 1.23456).saldoApos).toBe(1.235)
  })
})

describe('calcularDesfazer', () => {
  it('volta ao saldo anterior da última movimentação', () => {
    const m = calcularMovimento(10, 'saida', 4)
    expect(calcularDesfazer(m.saldoApos, m)).toBe(10)
  })

  it('recusa se o saldo atual divergir do registrado', () => {
    expect(() => calcularDesfazer(5, { saldoAnterior: 10, saldoApos: 6 })).toThrow(/não corresponde/)
  })
})

describe('situacaoEstoque', () => {
  it('classifica zerado, crítico e ok', () => {
    expect(situacaoEstoque({ controlaEstoque: 1, quantidade: 0, quantidadeMin: 5 })).toBe('zerado')
    expect(situacaoEstoque({ controlaEstoque: 1, quantidade: 4.999, quantidadeMin: 5 })).toBe('critico')
    expect(situacaoEstoque({ controlaEstoque: 1, quantidade: 5, quantidadeMin: 5 })).toBe('ok')
    expect(situacaoEstoque({ controlaEstoque: 0, quantidade: 0, quantidadeMin: 5 })).toBeNull()
  })
})
