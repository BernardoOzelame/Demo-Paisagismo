import { somarDias } from '../notificacoes/regras'

export const DIAS_ALERTA = 7

export const TAMANHO_LISTA = 6

export type Filtro = Record<string, string>

export interface FiltrosDashboard {
  hoje: string
  limiteAlerta: string
  pedidosEmAberto: Filtro
  contasReceberAlerta: Filtro
  contasPagarAlerta: Filtro
  estoqueAtencao: Filtro
  projetosEmAndamento: Filtro
  orcamentosAguardando: Filtro
}

export function filtrosDashboard(hoje: string): FiltrosDashboard {
  const limiteAlerta = somarDias(hoje, DIAS_ALERTA)
  return {
    hoje,
    limiteAlerta,
    pedidosEmAberto: { status: 'emAberto' },
    contasReceberAlerta: { status: 'emAberto', dataFim: limiteAlerta },
    contasPagarAlerta: { status: 'emAberto', dataFim: limiteAlerta },
    estoqueAtencao: { status: 'ativo', vendaveis: '1', situacaoEstoque: 'zerado,critico' },
    projetosEmAndamento: { status: 'emAndamento' },
    orcamentosAguardando: { status: 'enviado' },
  }
}

export function centavos(valor: unknown): number {
  const n = Number(valor ?? 0)
  return Number.isFinite(n) ? Math.round(n) : 0
}
