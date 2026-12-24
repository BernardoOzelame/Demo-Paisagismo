/**
 * Contas de dinheiro de orçamentos e pedidos, sem banco. Tudo em centavos
 * inteiros (e quantidades em milésimos): o original somava floats
 * (quantidade * preço) e comparava com tolerância de 0,01, o que deixava
 * parcelas que não fechavam com o total.
 */
import { AppError } from '../../utils/AppError'
import { paraMilesimos } from '../produtos/estoque'

export const paraCentavos = (reais: number) => Math.round(Number(reais) * 100)
export const paraReais = (centavos: number) => centavos / 100

export type DescontoTipo = 'valor' | 'percentual'

export interface ItemPrecificavel {
  quantidade: number
  precoUnitario: number
}

/**
 * Subtotal de um item: quantidade (milésimos) × preço (centavos), arredondado
 * para o centavo mais próximo. Fazer em inteiros evita 3 × 0,1 = 0,30000000004.
 */
export function subtotalItemCentavos(item: ItemPrecificavel): number {
  const milesimos = paraMilesimos(item.quantidade)
  const preco = paraCentavos(item.precoUnitario)
  return Math.round((milesimos * preco) / 1000)
}

export interface Totais {
  subtotal: number
  desconto: number
  total: number
}

/**
 * Totais de um documento. O desconto é recusado (não truncado em silêncio,
 * como no original) se passar do subtotal; percentual vai de 0 a 100.
 */
export function calcularTotais(
  itens: ItemPrecificavel[],
  descontoTipo: DescontoTipo = 'valor',
  descontoValor = 0,
  { exigirTotalPositivo = true } = {},
): Totais {
  const subtotal = itens.reduce((s, i) => s + subtotalItemCentavos(i), 0)
  if (!Number.isFinite(descontoValor) || descontoValor < 0) throw new AppError('O desconto não pode ser negativo.')

  let desconto: number
  if (descontoTipo === 'percentual') {
    if (descontoValor > 100) throw new AppError('O desconto percentual deve estar entre 0 e 100.')
    // Percentual com até 2 casas: (subtotal × pct×100) / 10000, arredondado
    desconto = Math.round((subtotal * Math.round(descontoValor * 100)) / 10000)
  } else {
    desconto = paraCentavos(descontoValor)
  }
  if (desconto > subtotal) throw new AppError('O desconto não pode ser maior que o subtotal.')

  const total = subtotal - desconto
  if (exigirTotalPositivo && total <= 0) throw new AppError('O total deve ser maior que zero.')
  return { subtotal: paraReais(subtotal), desconto: paraReais(desconto), total: paraReais(total) }
}

/**
 * Divide o total em N parcelas que somam exatamente o total: cada uma recebe
 * floor(total/N) centavos e o resto vai para a última.
 */
export function dividirEmParcelas(total: number, quantidade: number): number[] {
  const centavos = paraCentavos(total)
  if (!Number.isInteger(quantidade) || quantidade < 1) throw new AppError('Quantidade de parcelas inválida.')
  if (centavos <= 0) throw new AppError('O total deve ser maior que zero.')
  if (centavos < quantidade) throw new AppError('Parcelas demais para o valor: cada uma precisa de ao menos R$ 0,01.')
  const base = Math.floor(centavos / quantidade)
  const resto = centavos - base * quantidade
  return Array.from({ length: quantidade }, (_, i) => paraReais(i === quantidade - 1 ? base + resto : base))
}

export interface Parcela {
  numero: number
  descricao: string
  valor: number
  dataVencimento: string
}

/** Plano de parcelas de um pedido, a partir das datas informadas. */
export function planejarParcelas(idPedido: number, total: number, vencimentos: string[]): Parcela[] {
  if (!vencimentos.length) throw new AppError('Informe ao menos um vencimento.')
  for (let i = 1; i < vencimentos.length; i++) {
    if (vencimentos[i]! < vencimentos[i - 1]!) throw new AppError('Os vencimentos devem estar em ordem crescente.')
  }
  const valores = dividirEmParcelas(total, vencimentos.length)
  const n = vencimentos.length
  return vencimentos.map((dataVencimento, i) => ({
    numero: i + 1,
    descricao: n === 1 ? `Pedido #${idPedido} - Pagamento à vista` : `Pedido #${idPedido} - Parcela ${i + 1}/${n}`,
    valor: valores[i]!,
    dataVencimento,
  }))
}

/**
 * Soma as quantidades por produto. A baixa de estoque é uma movimentação por
 * produto, feita em ordem crescente de id: duas transações que travam os
 * mesmos produtos na mesma ordem não entram em deadlock.
 */
export function agruparPorProduto<T extends { idProduto: number; quantidade: number }>(itens: T[]) {
  const mapa = new Map<number, number>()
  for (const i of itens) mapa.set(i.idProduto, (mapa.get(i.idProduto) ?? 0) + paraMilesimos(i.quantidade))
  return [...mapa.entries()]
    .sort(([a], [b]) => a - b)
    .map(([idProduto, milesimos]) => ({ idProduto, quantidade: milesimos / 1000 }))
}
