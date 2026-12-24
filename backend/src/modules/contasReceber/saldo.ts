/**
 * Regras de saldo das contas a receber, sem banco: recebimento parcial,
 * quitação e estorno. Toda a conta é feita em centavos inteiros, porque
 * 0.1 + 0.2 !== 0.3 em ponto flutuante, e uma diferença de 1 centavo
 * deixaria uma conta "parcial" para sempre.
 */
import { AppError } from '../../utils/AppError'

export type StatusGravado = 'pendente' | 'parcial' | 'recebido' | 'cancelado'

export interface SituacaoConta {
  valor: number
  valorRecebido: number
  status: StatusGravado
}

export const paraCentavos = (reais: number) => Math.round(Number(reais) * 100)
export const paraReais = (centavos: number) => centavos / 100

const formatarReais = (centavos: number) =>
  paraReais(centavos).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Status que resulta de um total recebido. */
export function statusPorRecebido(valorCentavos: number, recebidoCentavos: number): Exclude<StatusGravado, 'cancelado'> {
  if (recebidoCentavos <= 0) return 'pendente'
  if (recebidoCentavos >= valorCentavos) return 'recebido'
  return 'parcial'
}

export function saldoEmAberto(conta: Pick<SituacaoConta, 'valor' | 'valorRecebido'>): number {
  return paraReais(paraCentavos(conta.valor) - paraCentavos(conta.valorRecebido))
}

export interface PlanoRecebimento {
  valorRecebimento: number
  valorRecebido: number
  status: Exclude<StatusGravado, 'cancelado'>
  quitou: boolean
}

/**
 * Calcula o efeito de um recebimento. Sem `valorSolicitado`, recebe o saldo
 * inteiro. Recusa valores acima do saldo: o excedente não tem para onde ir
 * (não existe "crédito do cliente" neste sistema).
 */
export function planejarRecebimento(conta: SituacaoConta, valorSolicitado?: number | null): PlanoRecebimento {
  if (conta.status === 'cancelado') throw new AppError('Esta conta está cancelada.')
  if (conta.status === 'recebido') throw new AppError('Esta conta já foi totalmente recebida.')

  const valor = paraCentavos(conta.valor)
  const recebido = paraCentavos(conta.valorRecebido)
  const saldo = valor - recebido
  if (saldo <= 0) throw new AppError('Esta conta já foi totalmente recebida.')

  const solicitado = valorSolicitado == null ? saldo : paraCentavos(valorSolicitado)
  if (solicitado <= 0) throw new AppError('O valor recebido deve ser maior que zero.')
  if (solicitado > saldo) {
    throw new AppError(`O valor recebido é maior que o saldo em aberto (${formatarReais(saldo)}).`)
  }

  const novoRecebido = recebido + solicitado
  const status = statusPorRecebido(valor, novoRecebido)
  return {
    valorRecebimento: paraReais(solicitado),
    valorRecebido: paraReais(novoRecebido),
    status,
    quitou: status === 'recebido',
  }
}

/** Efeito de estornar (apagar) um recebimento já registrado. */
export function planejarEstorno(conta: SituacaoConta, valorEstornado: number) {
  if (conta.status === 'cancelado') throw new AppError('Esta conta está cancelada.')
  const valor = paraCentavos(conta.valor)
  const novoRecebido = paraCentavos(conta.valorRecebido) - paraCentavos(valorEstornado)
  if (novoRecebido < 0) throw new AppError('Estorno maior que o total recebido.', 409)
  return { valorRecebido: paraReais(novoRecebido), status: statusPorRecebido(valor, novoRecebido) }
}
