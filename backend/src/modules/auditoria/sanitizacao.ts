/**
 * Funções puras que decidem o que pode entrar na auditoria.
 *
 * Princípio: lista BRANCA por entidade. Um campo novo numa tabela só aparece
 * na trilha depois de ser incluído aqui, de propósito. Senha, hash, token e
 * conteúdo de arquivo nunca estão nas listas.
 */

export const MAX_TEXTO = 500
export const MAX_JSON = 8000
export const MAX_USER_AGENT = 255
export const MAX_RESUMO = 255

export const CAMPOS_PERMITIDOS: Record<string, readonly string[]> = {
  usuario: ['nome', 'email', 'status'],
  cliente: ['tipo', 'nome', 'cpfcnpj', 'telefone', 'whatsapp', 'email', 'observacao', 'status'],
  categoria: ['nome', 'idPai', 'status'],
  contaPagar: ['descricao', 'valor', 'dataVencimento', 'dataPagamento', 'status', 'idCategoria', 'idRecorrencia', 'observacao'],
  recorrencia: [
    'descricao', 'valor', 'frequencia', 'diaVencimento', 'mesVencimento', 'diasAntecedencia',
    'dataInicio', 'dataFim', 'idCategoria', 'observacao', 'status',
  ],
  contaReceber: [
    'descricao', 'valor', 'valorRecebido', 'dataVencimento', 'dataRecebimento', 'status',
    'idCliente', 'idCategoria', 'idProjeto', 'idPedido', 'observacao',
  ],
  produto: [
    'nome', 'codigo', 'descricao', 'nomeCientifico', 'idCategoria', 'idProdutoMaster', 'unidadeMedida',
    'precoCusto', 'precoVenda', 'controlaEstoque', 'quantidade', 'quantidadeMin', 'quantidadeMax', 'status',
  ],
  projeto: ['nome', 'descricao', 'orcamento', 'status', 'dataInicio', 'dataPrevistaFim', 'dataFim', 'cidade', 'uf'],
  orcamento: [
    'idCliente', 'data', 'validade', 'status', 'formaPagamento', 'numeroParcelas',
    'subtotal', 'descontoTipo', 'descontoValor', 'desconto', 'total', 'observacao',
  ],
  pedido: [
    'idCliente', 'idOrcamento', 'data', 'status', 'formaPagamento',
    'subtotal', 'descontoTipo', 'descontoValor', 'desconto', 'total', 'dataCancelamento', 'observacao',
  ],
}

/** Nunca entram, mesmo que alguém os coloque por engano numa lista acima. */
const CAMPOS_PROIBIDOS = /senha|password|hash|token|secret|authorization|dados$/i

export type Valor = string | number | boolean | null
export type Instantaneo = Record<string, Valor>

export function truncar(texto: string, max = MAX_TEXTO): string {
  return texto.length > max ? `${texto.slice(0, max - 1)}…` : texto
}

/** Converte para um valor JSON simples; undefined significa "descartar". */
function normalizar(valor: unknown): Valor | undefined {
  if (valor === null || valor === undefined) return null
  if (typeof valor === 'string') return truncar(valor)
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null
  if (typeof valor === 'boolean') return valor
  if (typeof valor === 'bigint') return Number(valor)
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor.toISOString()
  if (Buffer.isBuffer(valor) || valor instanceof Uint8Array) return undefined
  return undefined // objetos/arrays aninhados não entram
}

/** Só os campos permitidos para a entidade, com valores normalizados. */
export function filtrarCampos(entidade: string, linha: Record<string, unknown> | null | undefined): Instantaneo | null {
  if (!linha) return null
  const permitidos = CAMPOS_PERMITIDOS[entidade]
  if (!permitidos) return null
  const saida: Instantaneo = {}
  for (const campo of permitidos) {
    if (CAMPOS_PROIBIDOS.test(campo) || !(campo in linha)) continue
    const v = normalizar(linha[campo])
    if (v !== undefined) saida[campo] = v
  }
  return saida
}

/** Valores "iguais" para o diff: 10 e '10.00' (DECIMAL) não contam como mudança. */
function iguais(a: Valor | undefined, b: Valor | undefined): boolean {
  if (a === b) return true
  if (a === undefined || b === undefined || a === null || b === null) return false
  const na = Number(a)
  const nb = Number(b)
  if (typeof a !== 'boolean' && typeof b !== 'boolean' && a !== '' && b !== '' && !Number.isNaN(na) && !Number.isNaN(nb)) {
    return na === nb
  }
  return String(a) === String(b)
}

export interface Diff {
  antes: Instantaneo
  depois: Instantaneo
}

/**
 * Diferença entre dois instantâneos já filtrados: só os campos alterados.
 * Sem "antes" (criação) devolve o "depois" inteiro; sem "depois" (exclusão
 * física) devolve o "antes" inteiro. Null quando nada mudou.
 */
export function diff(antes: Instantaneo | null, depois: Instantaneo | null): Diff | null {
  if (!antes && !depois) return null
  if (!antes) return Object.keys(depois!).length ? { antes: {}, depois: { ...depois! } } : null
  if (!depois) return Object.keys(antes).length ? { antes: { ...antes }, depois: {} } : null
  const d: Diff = { antes: {}, depois: {} }
  for (const campo of new Set([...Object.keys(antes), ...Object.keys(depois)])) {
    if (!iguais(antes[campo], depois[campo])) {
      d.antes[campo] = antes[campo] ?? null
      d.depois[campo] = depois[campo] ?? null
    }
  }
  return Object.keys(d.depois).length ? d : null
}

/** Extras livres (ids gerados, e-mail do login com falha): só escalares, truncados. */
export function limparExtras(extras: Record<string, unknown> | undefined): Instantaneo {
  const saida: Instantaneo = {}
  if (!extras) return saida
  for (const [chave, valor] of Object.entries(extras)) {
    if (CAMPOS_PROIBIDOS.test(chave)) continue
    const v = normalizar(valor)
    if (v !== undefined && v !== null) saida[truncar(chave, 60)] = typeof v === 'string' ? truncar(v, 200) : v
  }
  return saida
}

/**
 * Garante o teto do JSON gravado. Se passar, troca o conteúdo por um aviso
 * com os nomes dos campos (o registro continua útil e não estoura a coluna).
 */
export function limitarJson(detalhes: Record<string, unknown> | null, max = MAX_JSON): Record<string, unknown> | null {
  if (!detalhes || !Object.keys(detalhes).length) return null
  const texto = JSON.stringify(detalhes)
  if (texto.length <= max) return detalhes
  const d = detalhes as { antes?: object; depois?: object }
  const campos = [...new Set([...Object.keys(d.antes ?? {}), ...Object.keys(d.depois ?? {})])].slice(0, 50)
  return { truncado: true, tamanhoOriginal: texto.length, campos }
}

/** Texto curto para a listagem: o nome/descrição do registro. */
export function rotulo(...instantaneos: (Instantaneo | Record<string, unknown> | null | undefined)[]): string | null {
  for (const i of instantaneos) {
    const v = i?.nome ?? i?.descricao ?? i?.codigo
    if (typeof v === 'string' && v.trim()) return truncar(v.trim(), MAX_RESUMO)
  }
  return null
}
