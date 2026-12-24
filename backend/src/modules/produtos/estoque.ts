/**
 * Regras de movimentação de estoque, sem banco. Quantidades podem ser
 * fracionadas (KG, L, M2), então a conta é feita em milésimos inteiros:
 * 0,1 kg + 0,2 kg tem que dar exatamente 0,3 kg.
 *
 * - entrada: soma a quantidade informada;
 * - saida: subtrai e não deixa o saldo ficar negativo;
 * - ajuste (balanço): a quantidade informada é o saldo final contado.
 */
import { AppError } from '../../utils/AppError'

export type TipoMovimentacao = 'entrada' | 'saida' | 'ajuste'

const ESCALA = 1000
export const paraMilesimos = (q: number) => Math.round(Number(q) * ESCALA)
export const deMilesimos = (m: number) => m / ESCALA

const formatar = (milesimos: number) =>
  deMilesimos(milesimos).toLocaleString('pt-BR', { maximumFractionDigits: 3 })

export interface Movimento {
  tipo: TipoMovimentacao
  /** Delta com sinal aplicado ao saldo. */
  quantidade: number
  saldoAnterior: number
  saldoApos: number
}

export function calcularMovimento(saldoAtual: number, tipo: TipoMovimentacao, quantidade: number): Movimento {
  const saldo = paraMilesimos(saldoAtual)
  const qtd = paraMilesimos(quantidade)
  if (!Number.isFinite(qtd)) throw new AppError('Quantidade inválida.')

  let delta: number
  switch (tipo) {
    case 'entrada':
      if (qtd <= 0) throw new AppError('A quantidade de entrada deve ser maior que zero.')
      delta = qtd
      break
    case 'saida':
      if (qtd <= 0) throw new AppError('A quantidade de saída deve ser maior que zero.')
      if (qtd > saldo) {
        throw new AppError(`Saída maior que o saldo disponível (${formatar(saldo)}). Use "Balanço" para corrigir o saldo.`)
      }
      delta = -qtd
      break
    case 'ajuste':
      if (qtd < 0) throw new AppError('O saldo contado não pode ser negativo.')
      if (qtd === saldo) throw new AppError('O saldo contado é igual ao saldo atual; nada a ajustar.')
      delta = qtd - saldo
      break
    default:
      throw new AppError('Tipo de movimentação inválido.')
  }

  return {
    tipo,
    quantidade: deMilesimos(delta),
    saldoAnterior: deMilesimos(saldo),
    saldoApos: deMilesimos(saldo + delta),
  }
}

/**
 * Desfazer a última movimentação devolve o saldo ao `saldoAnterior` dela.
 * Só é seguro se o saldo atual ainda for o `saldoApos` gravado; se não for,
 * alguém mexeu no saldo por fora e desfazer apagaria essa mudança.
 */
export function calcularDesfazer(saldoAtual: number, ultima: Pick<Movimento, 'saldoAnterior' | 'saldoApos'>) {
  if (paraMilesimos(saldoAtual) !== paraMilesimos(ultima.saldoApos)) {
    throw new AppError('O saldo atual não corresponde à última movimentação; não é possível desfazer.', 409)
  }
  if (paraMilesimos(ultima.saldoAnterior) < 0) throw new AppError('Desfazer deixaria o saldo negativo.', 409)
  return deMilesimos(paraMilesimos(ultima.saldoAnterior))
}

export type SituacaoEstoque = 'zerado' | 'critico' | 'ok' | null

export function situacaoEstoque(p: { controlaEstoque: boolean | number; quantidade: number; quantidadeMin: number | null }): SituacaoEstoque {
  if (!p.controlaEstoque) return null
  const q = paraMilesimos(p.quantidade)
  if (q <= 0) return 'zerado'
  if (p.quantidadeMin != null && q < paraMilesimos(p.quantidadeMin)) return 'critico'
  return 'ok'
}
