/**
 * Resumo financeiro de um projeto a partir das suas contas a receber.
 *
 * O original somava `valor` inteiro por status: uma conta parcial contava
 * tudo como "a receber" (o que já tinha entrado sumia de "recebido") e o
 * atraso usava CURDATE(), no fuso do servidor do banco. Aqui contam o que de
 * fato entrou (`valorRecebido`) e o saldo em aberto, em centavos inteiros.
 */
import { paraCentavos, paraReais } from '../contasReceber/saldo'

export interface ContaDoProjeto {
  valor: number
  valorRecebido: number
  dataVencimento: string
  /** Status gravado (sem o 'atrasado' calculado). */
  statusGravado: 'pendente' | 'parcial' | 'recebido' | 'cancelado'
}

export interface ResumoFinanceiro {
  total: number
  recebido: number
  aReceber: number
  atrasado: number
}

export function resumirFinanceiro(contas: ContaDoProjeto[], hoje: string): ResumoFinanceiro {
  let recebido = 0
  let aReceber = 0
  let atrasado = 0
  for (const c of contas) {
    if (c.statusGravado === 'cancelado') continue
    const entrou = paraCentavos(c.valorRecebido)
    const saldo = Math.max(0, paraCentavos(c.valor) - entrou)
    recebido += entrou
    aReceber += saldo
    if ((c.statusGravado === 'pendente' || c.statusGravado === 'parcial') && c.dataVencimento < hoje) {
      atrasado += saldo
    }
  }
  return {
    total: paraReais(recebido + aReceber),
    recebido: paraReais(recebido),
    aReceber: paraReais(aReceber),
    atrasado: paraReais(atrasado),
  }
}
