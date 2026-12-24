import { describe, expect, it } from 'vitest'
import {
  planejarEstorno,
  planejarRecebimento,
  saldoEmAberto,
  statusPorRecebido,
  type SituacaoConta,
} from '../../src/modules/contasReceber/saldo'

const conta = (valor: number, valorRecebido = 0, status: SituacaoConta['status'] = 'pendente'): SituacaoConta =>
  ({ valor, valorRecebido, status })

describe('statusPorRecebido', () => {
  it('pendente sem nada recebido, parcial no meio, recebido ao completar', () => {
    expect(statusPorRecebido(10000, 0)).toBe('pendente')
    expect(statusPorRecebido(10000, 1)).toBe('parcial')
    expect(statusPorRecebido(10000, 9999)).toBe('parcial')
    expect(statusPorRecebido(10000, 10000)).toBe('recebido')
  })
})

describe('planejarRecebimento', () => {
  it('sem valor informado recebe o saldo inteiro', () => {
    expect(planejarRecebimento(conta(1500))).toEqual({
      valorRecebimento: 1500, valorRecebido: 1500, status: 'recebido', quitou: true,
    })
  })

  it('recebimento parcial deixa a conta parcial', () => {
    expect(planejarRecebimento(conta(1500), 500)).toMatchObject({ valorRecebido: 500, status: 'parcial', quitou: false })
  })

  it('segundo recebimento parcial completa a conta', () => {
    expect(planejarRecebimento(conta(1500, 500, 'parcial'), 1000)).toMatchObject({ valorRecebido: 1500, status: 'recebido', quitou: true })
  })

  it('sem valor numa conta parcial recebe só o que falta', () => {
    expect(planejarRecebimento(conta(1500, 499.99, 'parcial')).valorRecebimento).toBe(1000.01)
  })

  it('não erra por ponto flutuante (0,1 + 0,2 = 0,3)', () => {
    const p1 = planejarRecebimento(conta(0.3), 0.1)
    const p2 = planejarRecebimento(conta(0.3, p1.valorRecebido, p1.status), 0.2)
    expect(p2).toMatchObject({ valorRecebido: 0.3, status: 'recebido' })
  })

  it('três terços de 100 deixam 1 centavo em aberto, e o saldo fecha a conta', () => {
    let c = conta(100)
    for (let i = 0; i < 3; i++) {
      const p = planejarRecebimento(c, 33.33)
      c = conta(100, p.valorRecebido, p.status)
    }
    expect(c.status).toBe('parcial')
    expect(saldoEmAberto(c)).toBe(0.01)
    expect(planejarRecebimento(c)).toMatchObject({ valorRecebimento: 0.01, status: 'recebido' })
  })

  it('recusa valor acima do saldo', () => {
    expect(() => planejarRecebimento(conta(1500, 1000, 'parcial'), 500.01)).toThrow(/maior que o saldo/)
  })

  it('recusa zero e negativo', () => {
    expect(() => planejarRecebimento(conta(100), 0)).toThrow(/maior que zero/)
    expect(() => planejarRecebimento(conta(100), -5)).toThrow(/maior que zero/)
    // meio centavo arredonda para zero
    expect(() => planejarRecebimento(conta(100), 0.004)).toThrow(/maior que zero/)
  })

  it('recusa conta recebida ou cancelada', () => {
    expect(() => planejarRecebimento(conta(100, 100, 'recebido'))).toThrow(/totalmente recebida/)
    expect(() => planejarRecebimento(conta(100, 0, 'cancelado'))).toThrow(/cancelada/)
  })
})

describe('planejarEstorno', () => {
  it('estornar parte de uma conta recebida volta para parcial', () => {
    expect(planejarEstorno(conta(1500, 1500, 'recebido'), 1000)).toEqual({ valorRecebido: 500, status: 'parcial' })
  })

  it('estornar o único recebimento volta para pendente', () => {
    expect(planejarEstorno(conta(1500, 500, 'parcial'), 500)).toEqual({ valorRecebido: 0, status: 'pendente' })
  })

  it('recusa estorno maior que o recebido', () => {
    expect(() => planejarEstorno(conta(1500, 500, 'parcial'), 600)).toThrow(/maior que o total/)
  })
})
