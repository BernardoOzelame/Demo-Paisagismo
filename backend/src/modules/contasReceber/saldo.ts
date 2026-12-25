import { AppError } from '../../utils/AppError'

export type StatusGravado = 'pendente' | 'parcial' | 'recebido' | 'cancelado'

export interface SituacaoConta {
  valor: number
  valorRecebido: number
  status: StatusGravado
}

// Tudo em centavos inteiros: com ponto flutuante sobrariam saldos de 1 centavo.
export const paraCentavos = (reais: number) => Math.round(Number(reais) * 100)
export const paraReais = (centavos: number) => centavos / 100

const formatarReais = (centavos: number) =>
  paraReais(centavos).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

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

export function planejarEstorno(conta: SituacaoConta, valorEstornado: number) {
  if (conta.status === 'cancelado') throw new AppError('Esta conta está cancelada.')
  const valor = paraCentavos(conta.valor)
  const novoRecebido = paraCentavos(conta.valorRecebido) - paraCentavos(valorEstornado)
  if (novoRecebido < 0) throw new AppError('Estorno maior que o total recebido.', 409)
  return { valorRecebido: paraReais(novoRecebido), status: statusPorRecebido(valor, novoRecebido) }
}
