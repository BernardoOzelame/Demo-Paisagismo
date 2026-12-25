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

const paraUtc = (data: string) => {
  const [a, m, d] = data.slice(0, 10).split('-').map(Number) as [number, number, number]
  return Date.UTC(a, m - 1, d)
}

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

export interface ContaPagarLinha {
  id: number
  descricao: string
  valor: number
  dataVencimento: string
  categoriaNome?: string | null
}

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

export interface ContaReceberLinha {
  id: number
  descricao: string
  valor: number
  valorRecebido: number
  dataVencimento: string
  clienteNome?: string | null
}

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
  filhosCount?: number
}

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
      link: `/produtos/${p.idProdutoMaster ?? p.id}`,
    }))
  }
  return saida
}
