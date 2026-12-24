/**
 * Regras de notificação, sem banco: recebem as linhas já consultadas e a data
 * de hoje e devolvem as notificações que deveriam estar ativas AGORA. O
 * scanner compara com o que está gravado e cria, atualiza ou resolve.
 *
 * A chave identifica "o mesmo problema no mesmo estágio". Mudar de estágio
 * (vence em 3 dias -> vence hoje -> vencida) troca a chave: a antiga é
 * resolvida e a nova aparece como não lida. Dentro do mesmo estágio só o
 * texto muda (vence em 3 dias -> em 2 dias) e a leitura é mantida.
 */
import { paraCentavos, paraReais } from '../contasReceber/saldo'
import { situacaoEstoque } from '../produtos/estoque'

export type Severidade = 'info' | 'alerta' | 'critico'

export const TIPOS_NOTIFICACAO = [
  'contaPagarVencendo',
  'contaPagarAtrasada',
  'contaReceberAtrasada',
  'estoqueBaixo',
] as const
export type TipoNotificacao = (typeof TIPOS_NOTIFICACAO)[number]

export interface NotificacaoDesejada {
  chave: string
  tipo: TipoNotificacao
  severidade: Severidade
  titulo: string
  mensagem: string | null
  entidade: string
  idEntidade: number
  link: string
}

/** Contas a pagar que vencem até este número de dias à frente geram aviso. */
export const DIAS_ANTECEDENCIA_PAGAR = 3

const LIMITE_TITULO = 180
const LIMITE_MENSAGEM = 500

function truncar(texto: string, max: number) {
  const t = texto.trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

function finalizar(n: NotificacaoDesejada): NotificacaoDesejada {
  return {
    ...n,
    titulo: truncar(n.titulo, LIMITE_TITULO),
    mensagem: n.mensagem == null ? null : truncar(n.mensagem, LIMITE_MENSAGEM),
  }
}

// ─── Datas ('YYYY-MM-DD', sem fuso) ─────────────────────────────

const paraUtc = (data: string) => {
  const [a, m, d] = data.slice(0, 10).split('-').map(Number) as [number, number, number]
  return Date.UTC(a, m - 1, d)
}

/** Dias de `de` até `ate` (negativo se `ate` já passou). */
export function diasEntre(de: string, ate: string): number {
  return Math.round((paraUtc(ate) - paraUtc(de)) / 86_400_000)
}

export function somarDias(data: string, dias: number): string {
  return new Date(paraUtc(data) + dias * 86_400_000).toISOString().slice(0, 10)
}

const plural = (n: number, singular: string, pluralTxt = `${singular}s`) => (n === 1 ? singular : pluralTxt)

export function formatarBRL(valor: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(valor || 0))
}

function formatarQtd(valor: number) {
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3, minimumFractionDigits: 0 }).format(Number(valor || 0))
}

const juntar = (...partes: (string | null | undefined | false)[]) => partes.filter(Boolean).join(' · ')

// ─── Contas a pagar ─────────────────────────────────────────────

export interface ContaPagarLinha {
  id: number
  descricao: string
  valor: number
  dataVencimento: string
  categoriaNome?: string | null
}

/**
 * Pendentes vencidas (crítico), vencendo hoje (crítico) ou nos próximos
 * DIAS_ANTECEDENCIA_PAGAR dias (alerta). Quem chama já filtra status
 * 'pendente'; a regra ignora as que ainda estão longe.
 */
export function regraContasPagar(contas: ContaPagarLinha[], hoje: string): NotificacaoDesejada[] {
  const saida: NotificacaoDesejada[] = []
  for (const c of contas) {
    const dias = diasEntre(hoje, c.dataVencimento)
    if (dias > DIAS_ANTECEDENCIA_PAGAR) continue
    const base = {
      entidade: 'contasPagar',
      idEntidade: c.id,
      link: `/contas-pagar/${c.id}`,
    }
    if (dias < 0) {
      const atraso = -dias
      saida.push(finalizar({
        ...base,
        chave: `contaPagar:${c.id}:vencida`,
        tipo: 'contaPagarAtrasada',
        severidade: 'critico',
        titulo: `Conta a pagar vencida: ${c.descricao}`,
        mensagem: juntar(formatarBRL(c.valor), c.categoriaNome, `vencida há ${atraso} ${plural(atraso, 'dia')}`),
      }))
    } else {
      const prazo = dias === 0 ? 'vence hoje' : dias === 1 ? 'vence amanhã' : `vence em ${dias} dias`
      saida.push(finalizar({
        ...base,
        chave: `contaPagar:${c.id}:${dias === 0 ? 'hoje' : 'd3'}`,
        tipo: 'contaPagarVencendo',
        severidade: dias === 0 ? 'critico' : 'alerta',
        titulo: `Conta a pagar ${prazo}: ${c.descricao}`,
        mensagem: juntar(formatarBRL(c.valor), c.categoriaNome),
      }))
    }
  }
  return saida
}

// ─── Contas a receber ───────────────────────────────────────────

export interface ContaReceberLinha {
  id: number
  descricao: string
  valor: number
  valorRecebido: number
  dataVencimento: string
  clienteNome?: string | null
}

/**
 * Pendentes/parciais com vencimento passado. A mensagem mostra o saldo em
 * aberto (o original mostrava o valor cheio mesmo com recebimento parcial).
 * Faixas de atraso (até 7, até 30, mais de 30 dias) entram na chave para
 * reavisar quando o atraso piora, sem recriar a notificação todo dia.
 */
export function regraContasReceber(contas: ContaReceberLinha[], hoje: string): NotificacaoDesejada[] {
  const saida: NotificacaoDesejada[] = []
  for (const c of contas) {
    const atraso = diasEntre(c.dataVencimento, hoje)
    if (atraso <= 0) continue
    const saldoCentavos = paraCentavos(c.valor) - paraCentavos(c.valorRecebido)
    if (saldoCentavos <= 0) continue
    const faixa = atraso <= 7 ? 'f7' : atraso <= 30 ? 'f30' : 'f30plus'
    const parcial = paraCentavos(c.valorRecebido) > 0
    saida.push(finalizar({
      chave: `contaReceber:${c.id}:atraso:${faixa}`,
      tipo: 'contaReceberAtrasada',
      severidade: faixa === 'f7' ? 'alerta' : 'critico',
      titulo: `Recebimento em atraso: ${c.descricao}`,
      mensagem: juntar(
        `Saldo em aberto ${formatarBRL(paraReais(saldoCentavos))}${parcial ? ` de ${formatarBRL(c.valor)}` : ''}`,
        c.clienteNome,
        `${atraso} ${plural(atraso, 'dia')} de atraso`,
      ),
      entidade: 'contasReceber',
      idEntidade: c.id,
      link: `/contas-receber/${c.id}`,
    }))
  }
  return saida
}

// ─── Estoque ────────────────────────────────────────────────────

export interface ProdutoLinha {
  id: number
  nome: string
  codigo?: string | null
  unidadeMedida?: string | null
  quantidade: number
  quantidadeMin: number | null
  controlaEstoque: boolean | number
  status: string
  idProdutoMaster?: number | null
  /** Variações ativas; produto pai não tem saldo próprio e não gera aviso. */
  filhosCount?: number
}

/**
 * Produtos ativos que controlam estoque, com a mesma classificação da tela
 * de produtos: zerado (crítico) ou abaixo do mínimo (alerta). Variações
 * contam; o produto pai, não.
 */
export function regraEstoqueBaixo(produtos: ProdutoLinha[]): NotificacaoDesejada[] {
  const saida: NotificacaoDesejada[] = []
  for (const p of produtos) {
    if (p.status !== 'ativo' || Number(p.filhosCount ?? 0) > 0) continue
    const situacao = situacaoEstoque({
      controlaEstoque: p.controlaEstoque,
      quantidade: Number(p.quantidade),
      quantidadeMin: p.quantidadeMin == null ? null : Number(p.quantidadeMin),
    })
    if (situacao !== 'zerado' && situacao !== 'critico') continue
    const un = p.unidadeMedida || 'UN'
    const zerado = situacao === 'zerado'
    saida.push(finalizar({
      chave: `produto:${p.id}:estoque:${situacao}`,
      tipo: 'estoqueBaixo',
      severidade: zerado ? 'critico' : 'alerta',
      titulo: `${zerado ? 'Estoque zerado' : 'Estoque baixo'}: ${p.nome}`,
      mensagem: juntar(
        `Saldo ${formatarQtd(Number(p.quantidade))} ${un}`,
        `Mínimo ${formatarQtd(Number(p.quantidadeMin ?? 0))} ${un}`,
        p.codigo && `Cód. ${p.codigo}`,
      ),
      entidade: 'produtos',
      idEntidade: p.id,
      // Variações são abertas a partir do produto pai
      link: `/produtos/${p.idProdutoMaster ?? p.id}`,
    }))
  }
  return saida
}
