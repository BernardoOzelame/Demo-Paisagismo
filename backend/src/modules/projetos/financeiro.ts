import { paraCentavos, paraReais } from '../contasReceber/saldo'

export interface ContaDoProjeto {
  valor: number
  valorRecebido: number
  dataVencimento: string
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
