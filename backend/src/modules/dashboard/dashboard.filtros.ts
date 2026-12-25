/**
 * Filtros dos cards do dashboard, sem banco.
 *
 * Cada card devolve o filtro de listagem que ele conta: a tela monta o link
 * a partir daqui, e o teste de integração passa o mesmo filtro para o
 * `listar` do módulo e confere que o total bate. No original o card contava
 * uma coisa (ex.: "atrasadas + pendentes que vencem em 7 dias") e o link
 * abria outra (`?status=pendente`), e contas parciais ficavam de fora.
 */
import { somarDias } from '../notificacoes/regras'

/** Janela de alerta: vencidas + que vencem até hoje + N dias (inclusive). */
export const DIAS_ALERTA = 7

/** Tamanho das listas curtas do dashboard. */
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
    // 'emAberto' = pendente ou parcial (receber) / pendente (pagar), vencida
    // ou não; `dataFim` corta em hoje + 7. Vencidas entram porque não há
    // `dataInicio`.
    contasReceberAlerta: { status: 'emAberto', dataFim: limiteAlerta },
    contasPagarAlerta: { status: 'emAberto', dataFim: limiteAlerta },
    // `vendaveis`: produtos simples e variações. O produto pai não tem saldo
    // próprio (mostra a soma das variações), então não entra na contagem.
    // Produtos que não controlam estoque têm situação nula e ficam de fora.
    estoqueAtencao: { status: 'ativo', vendaveis: '1', situacaoEstoque: 'zerado,critico' },
    projetosEmAndamento: { status: 'emAndamento' },
    orcamentosAguardando: { status: 'enviado' },
  }
}

/** Soma em centavos que veio do banco (DECIMAL ou null) para inteiro. */
export function centavos(valor: unknown): number {
  const n = Number(valor ?? 0)
  return Number.isFinite(n) ? Math.round(n) : 0
}
