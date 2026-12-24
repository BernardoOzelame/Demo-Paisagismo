import { describe, expect, it } from 'vitest'
import {
  agruparPorProduto,
  calcularTotais,
  dividirEmParcelas,
  paraCentavos,
  planejarParcelas,
  subtotalItemCentavos,
} from '../../src/modules/pedidos/calculos'

describe('subtotal do item', () => {
  it('multiplica em inteiros, sem erro de ponto flutuante', () => {
    expect(subtotalItemCentavos({ quantidade: 3, precoUnitario: 0.1 })).toBe(30)
    expect(subtotalItemCentavos({ quantidade: 2.5, precoUnitario: 16.5 })).toBe(4125)
  })

  it('arredonda quantidades fracionadas para o centavo mais próximo', () => {
    // 0,333 kg × R$ 13,90 = 4,6287 → 4,63
    expect(subtotalItemCentavos({ quantidade: 0.333, precoUnitario: 13.9 })).toBe(463)
  })
})

describe('calcularTotais', () => {
  const itens = [{ quantidade: 2, precoUnitario: 79.9 }, { quantidade: 1.5, precoUnitario: 16.5 }]

  it('sem desconto', () => {
    expect(calcularTotais(itens)).toEqual({ subtotal: 184.55, desconto: 0, total: 184.55 })
  })

  it('desconto em valor', () => {
    expect(calcularTotais(itens, 'valor', 4.55)).toEqual({ subtotal: 184.55, desconto: 4.55, total: 180 })
  })

  it('desconto percentual arredonda para o centavo', () => {
    // 10% de 184,55 = 18,455 → 18,46
    expect(calcularTotais(itens, 'percentual', 10)).toEqual({ subtotal: 184.55, desconto: 18.46, total: 166.09 })
  })

  it('recusa desconto maior que o subtotal, negativo ou percentual acima de 100', () => {
    expect(() => calcularTotais(itens, 'valor', 200)).toThrow(/maior que o subtotal/)
    expect(() => calcularTotais(itens, 'valor', -1)).toThrow(/negativo/)
    expect(() => calcularTotais(itens, 'percentual', 101)).toThrow(/entre 0 e 100/)
  })

  it('recusa total zero quando exigido', () => {
    expect(() => calcularTotais(itens, 'percentual', 100)).toThrow(/maior que zero/)
    expect(calcularTotais(itens, 'percentual', 100, { exigirTotalPositivo: false }).total).toBe(0)
  })
})

describe('dividirEmParcelas', () => {
  const soma = (v: number[]) => v.reduce((s, x) => s + paraCentavos(x), 0)

  it('o resto vai para a última parcela e a soma bate exatamente', () => {
    expect(dividirEmParcelas(100, 3)).toEqual([33.33, 33.33, 33.34])
    expect(dividirEmParcelas(0.05, 2)).toEqual([0.02, 0.03])
  })

  it('soma exata para vários totais e quantidades', () => {
    for (const total of [0.99, 1, 10.01, 184.55, 1234.57, 99999.99]) {
      for (let n = 1; n <= 12; n++) {
        if (paraCentavos(total) < n) continue
        const parcelas = dividirEmParcelas(total, n)
        expect(parcelas).toHaveLength(n)
        expect(soma(parcelas)).toBe(paraCentavos(total))
        expect(new Set(parcelas.slice(0, -1)).size).toBeLessThanOrEqual(1)
      }
    }
  })

  it('recusa quantidade inválida e parcelas menores que 1 centavo', () => {
    expect(() => dividirEmParcelas(100, 0)).toThrow(/inválida/)
    expect(() => dividirEmParcelas(0.02, 3)).toThrow(/Parcelas demais/)
    expect(() => dividirEmParcelas(0, 1)).toThrow(/maior que zero/)
  })
})

describe('planejarParcelas', () => {
  it('à vista: uma parcela com o total', () => {
    expect(planejarParcelas(7, 50, ['2027-01-10'])).toEqual([
      { numero: 1, descricao: 'Pedido #7 - Pagamento à vista', valor: 50, dataVencimento: '2027-01-10' },
    ])
  })

  it('parcelado: descrições numeradas e vencimentos na ordem', () => {
    const p = planejarParcelas(8, 100, ['2027-01-10', '2027-02-10', '2027-03-10'])
    expect(p.map(x => x.descricao)).toEqual(['Pedido #8 - Parcela 1/3', 'Pedido #8 - Parcela 2/3', 'Pedido #8 - Parcela 3/3'])
    expect(p.map(x => x.valor)).toEqual([33.33, 33.33, 33.34])
  })

  it('recusa vencimentos fora de ordem', () => {
    expect(() => planejarParcelas(1, 100, ['2027-02-10', '2027-01-10'])).toThrow(/ordem crescente/)
  })
})

describe('agruparPorProduto', () => {
  it('soma quantidades do mesmo produto e ordena por id', () => {
    expect(agruparPorProduto([
      { idProduto: 9, quantidade: 1 },
      { idProduto: 3, quantidade: 0.1 },
      { idProduto: 9, quantidade: 2 },
      { idProduto: 3, quantidade: 0.2 },
    ])).toEqual([{ idProduto: 3, quantidade: 0.3 }, { idProduto: 9, quantidade: 3 }])
  })
})
