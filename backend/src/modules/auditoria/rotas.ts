/**
 * Mapa "rota HTTP -> evento de auditoria" (puro, testável sem banco).
 *
 * O middleware é montado por recurso (/api/clientes, /api/produtos...), então
 * recebe o recurso (último segmento de req.baseUrl) e o caminho relativo.
 */

export interface Recurso {
  entidade: string
  /** Tabela lida para montar o antes/depois (só colunas da lista branca são guardadas). */
  tabela: string
}

export const RECURSOS: Record<string, Recurso> = {
  clientes: { entidade: 'cliente', tabela: 'clientes' },
  categorias: { entidade: 'categoria', tabela: 'categorias' },
  'contas-pagar': { entidade: 'contaPagar', tabela: 'contasPagar' },
  'contas-pagar-recorrencias': { entidade: 'recorrencia', tabela: 'contasPagarRecorrencias' },
  'contas-receber': { entidade: 'contaReceber', tabela: 'contasReceber' },
  produtos: { entidade: 'produto', tabela: 'produtos' },
  projetos: { entidade: 'projeto', tabela: 'projetos' },
  orcamentos: { entidade: 'orcamento', tabela: 'orcamentos' },
  pedidos: { entidade: 'pedido', tabela: 'pedidos' },
  usuarios: { entidade: 'usuario', tabela: 'usuarios' },
}

export const ACOES = [
  'CRIAR', 'ATUALIZAR', 'EXCLUIR', 'CANCELAR', 'QUITAR', 'ALTERAR_STATUS',
  'RECEBIMENTO', 'ESTORNO_RECEBIMENTO', 'MOVIMENTACAO_ESTOQUE', 'ESTORNO_MOVIMENTACAO',
  'ORCAMENTO_PARA_PEDIDO', 'DUPLICAR', 'IMPORTAR', 'GERAR_CONTAS',
  'ANEXO_ADICIONADO', 'ANEXO_REMOVIDO', 'IMAGEM_WIKIPEDIA',
  'LOGIN', 'LOGIN_FALHA',
] as const
export type Acao = (typeof ACOES)[number]

export interface EventoRota extends Recurso {
  acao: Acao
  /** Id do registro principal (null em criação até a resposta trazer o id, ou em ações de coleção). */
  idEntidade: number | null
  /** Id de um sub-registro (recebimento, movimentação, anexo). */
  idSubRegistro: number | null
  /** Se vale ler o registro antes/depois para montar o diff. */
  comInstantaneo: boolean
}

const METODOS_MUTACAO = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const ehId = (s: string | undefined) => !!s && /^[1-9]\d{0,9}$/.test(s)

/** Ações sobre um registro: método + caminho depois do id. */
function acaoDoRegistro(metodo: string, resto: string[]): { acao: Acao; sub: string | undefined } | null {
  const [, b, c] = resto
  const chave = `${metodo} ${resto.map(s => (ehId(s) ? ':id' : s)).join('/')}`
  switch (chave) {
    case 'PUT ':
    case 'PATCH ': return { acao: 'ATUALIZAR', sub: undefined }
    case 'DELETE ': return { acao: 'EXCLUIR', sub: undefined }
    case 'PATCH cancelar': return { acao: 'CANCELAR', sub: undefined }
    case 'PATCH quitar': return { acao: 'QUITAR', sub: undefined }
    case 'PATCH status': return { acao: 'ALTERAR_STATUS', sub: undefined }
    case 'POST converter': return { acao: 'ORCAMENTO_PARA_PEDIDO', sub: undefined }
    case 'POST duplicar': return { acao: 'DUPLICAR', sub: undefined }
    case 'POST gerar': return { acao: 'GERAR_CONTAS', sub: undefined }
    case 'POST recebimentos': return { acao: 'RECEBIMENTO', sub: undefined }
    case 'DELETE recebimentos/:id': return { acao: 'ESTORNO_RECEBIMENTO', sub: b }
    case 'POST estoque/movimentacoes': return { acao: 'MOVIMENTACAO_ESTOQUE', sub: undefined }
    case 'DELETE estoque/movimentacoes/:id': return { acao: 'ESTORNO_MOVIMENTACAO', sub: c }
    case 'POST anexos': return { acao: 'ANEXO_ADICIONADO', sub: undefined }
    case 'DELETE anexos/:id': return { acao: 'ANEXO_REMOVIDO', sub: b }
    case 'POST imagem-wikipedia': return { acao: 'IMAGEM_WIKIPEDIA', sub: undefined }
    default: return null
  }
}

/** Ações sem id: criação e operações de coleção. */
function acaoDaColecao(metodo: string, resto: string[]): Acao | null {
  const chave = `${metodo} ${resto.join('/')}`
  if (chave === 'POST ') return 'CRIAR'
  if (chave === 'POST importar') return 'IMPORTAR'
  if (chave === 'POST gerar') return 'GERAR_CONTAS'
  return null
}

/** Ações em que o registro principal muda e um diff ajuda a entender o que houve. */
const SEM_INSTANTANEO = new Set<Acao>(['ANEXO_ADICIONADO', 'ANEXO_REMOVIDO', 'IMAGEM_WIKIPEDIA', 'DUPLICAR', 'GERAR_CONTAS', 'IMPORTAR'])

/**
 * Traduz método + recurso + caminho em evento. Null quando a rota não é
 * auditada (GET, recurso desconhecido, caminho não mapeado).
 */
export function resolverEvento(metodo: string, recurso: string, caminho: string): EventoRota | null {
  const m = metodo.toUpperCase()
  if (!METODOS_MUTACAO.has(m)) return null
  const cfg = RECURSOS[recurso]
  if (!cfg) return null
  const segs = caminho.split('/').filter(Boolean)

  if (ehId(segs[0])) {
    const r = acaoDoRegistro(m, segs.slice(1))
    if (!r) return null
    return {
      ...cfg,
      acao: r.acao,
      idEntidade: Number(segs[0]),
      idSubRegistro: ehId(r.sub) ? Number(r.sub) : null,
      comInstantaneo: !SEM_INSTANTANEO.has(r.acao),
    }
  }
  const acao = acaoDaColecao(m, segs)
  if (!acao) return null
  return { ...cfg, acao, idEntidade: null, idSubRegistro: null, comInstantaneo: acao === 'CRIAR' }
}
