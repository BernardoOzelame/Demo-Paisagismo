/**
 * Importação de produtos por planilha .xlsx (modelo gerado pelo próprio
 * sistema). Tudo é validado antes de gravar, e a gravação acontece numa única
 * transação: ou entram todas as linhas, ou nenhuma. (O original gravava linha
 * a linha e, numa falha no meio, deixava parte da planilha importada.)
 */
import ExcelJS from 'exceljs'
import type { RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { AppError } from '../../utils/AppError'
import { UNIDADES, type ProdutoCriar } from './produtos.schemas'
import { emTransacao, inserirNaTransacao } from './produtos.service'

const ABA_PRODUTOS = 'Produtos'
const ABA_LISTAS = 'Listas'
const ABA_INSTRUCOES = 'Instruções'
const STATUS = ['ativo', 'inativo'] as const
const LINHAS_VALIDADAS = 500
export const MAX_LINHAS = 1000

type Chave =
  | 'nome' | 'codigo' | 'categoria' | 'unidadeMedida' | 'precoCusto' | 'precoVenda' | 'controlaEstoque'
  | 'quantidadeInicial' | 'quantidadeMin' | 'quantidadeMax' | 'status' | 'codigoProdutoPai' | 'nomeCientifico' | 'descricao'

const COLUNAS: { chave: Chave; titulo: string; largura: number; formato?: string }[] = [
  { chave: 'nome', titulo: 'Nome *', largura: 34 },
  { chave: 'codigo', titulo: 'Código', largura: 16 },
  { chave: 'categoria', titulo: 'Categoria', largura: 22 },
  { chave: 'unidadeMedida', titulo: 'Unidade', largura: 12 },
  { chave: 'precoCusto', titulo: 'Preço de custo', largura: 16, formato: '#,##0.00' },
  { chave: 'precoVenda', titulo: 'Preço de venda', largura: 16, formato: '#,##0.00' },
  { chave: 'controlaEstoque', titulo: 'Controla estoque', largura: 17 },
  { chave: 'quantidadeInicial', titulo: 'Estoque inicial', largura: 15, formato: '#,##0.###' },
  { chave: 'quantidadeMin', titulo: 'Estoque mínimo', largura: 15, formato: '#,##0.###' },
  { chave: 'quantidadeMax', titulo: 'Estoque máximo', largura: 15, formato: '#,##0.###' },
  { chave: 'status', titulo: 'Status', largura: 12 },
  { chave: 'codigoProdutoPai', titulo: 'Código do produto pai', largura: 22 },
  { chave: 'nomeCientifico', titulo: 'Nome científico', largura: 26 },
  { chave: 'descricao', titulo: 'Descrição', largura: 42 },
]

// ─── Conversão de células ────────────────────────────────────────────────────

export function normalizar(valor: unknown): string {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

/** O ExcelJS devolve objeto em célula de fórmula, hyperlink e texto rico. */
function valorCelula(valor: unknown): unknown {
  if (valor === null || valor === undefined) return null
  if (valor instanceof Date) return valor
  if (typeof valor === 'object') {
    const v = valor as { richText?: { text: string }[]; error?: unknown; result?: unknown; text?: unknown }
    if (Array.isArray(v.richText)) return v.richText.map(t => t.text).join('')
    if (v.error) return null
    if (v.result !== undefined) return valorCelula(v.result)
    if (v.text !== undefined) return v.text
    return null
  }
  return valor
}

export function paraTexto(valor: unknown): string {
  const bruto = valorCelula(valor)
  return bruto === null || bruto === undefined ? '' : String(bruto).trim()
}

/** Número do Excel ou texto BR ("1.234,56") / US ("1234.56"). null = vazio, NaN = inválido. */
export function paraNumero(valor: unknown): number | null {
  const bruto = valorCelula(valor)
  if (bruto === null || bruto === undefined || bruto === '') return null
  if (typeof bruto === 'number') return bruto
  const texto = String(bruto).replace(/[R$\s]/gi, '').trim()
  if (!texto) return null
  const normalizado = texto.includes(',') ? texto.replace(/\./g, '').replace(',', '.') : texto
  const numero = Number(normalizado)
  return Number.isFinite(numero) ? numero : NaN
}

export function paraBooleano(valor: unknown): boolean | null {
  const bruto = valorCelula(valor)
  if (bruto === null || bruto === undefined || bruto === '') return null
  if (typeof bruto === 'boolean') return bruto
  if (typeof bruto === 'number') return bruto !== 0
  const texto = normalizar(bruto)
  if (['sim', 's', 'true', 'verdadeiro', 'x', '1'].includes(texto)) return true
  if (['nao', 'n', 'false', 'falso', '0'].includes(texto)) return false
  return null
}

// ─── Modelo ──────────────────────────────────────────────────────────────────

export async function gerarModelo(): Promise<Buffer> {
  const [categorias] = await pool.query<RowDataPacket[]>(
    `SELECT nome FROM categorias WHERE status = 'ativo' ORDER BY nome ASC`,
  )
  const nomesCategorias = [...new Set(categorias.map(c => String(c.nome)))]

  const wb = new ExcelJS.Workbook()
  wb.creator = 'Paisagismo Demo'
  wb.created = new Date()

  const aba = wb.addWorksheet(ABA_PRODUTOS, { views: [{ state: 'frozen', ySplit: 1 }] })
  aba.columns = COLUNAS.map(c => ({ header: c.titulo, key: c.chave, width: c.largura }))
  const cabecalho = aba.getRow(1)
  cabecalho.height = 22
  cabecalho.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } }
  cabecalho.alignment = { vertical: 'middle' }
  cabecalho.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF15803D' } } })
  aba.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUNAS.length } }
  COLUNAS.forEach((c, i) => { if (c.formato) aba.getColumn(i + 1).numFmt = c.formato })

  const listas = wb.addWorksheet(ABA_LISTAS, { state: 'hidden' })
  listas.getColumn(1).values = ['Categorias', ...nomesCategorias]
  listas.getColumn(2).values = ['Unidades', ...UNIDADES]
  listas.getColumn(3).values = ['Sim/Não', 'Sim', 'Não']
  listas.getColumn(4).values = ['Status', ...STATUS]

  // Uma validação por intervalo da coluna, e não por célula: ao juntar células
  // soltas, o ExcelJS ordena os endereços como texto ("D10" antes de "D2") e
  // gera intervalos sobrepostos (D10:D500 e D2:D500), que o Excel considera
  // conteúdo corrompido e pede para "reparar" o arquivo.
  const validacoes = (aba as unknown as { dataValidations: { add(intervalo: string, v: ExcelJS.DataValidation): void } }).dataValidations
  const validar = (chave: Chave, formula: string, mensagem: string) => {
    const letra = aba.getColumn(COLUNAS.findIndex(c => c.chave === chave) + 1).letter
    validacoes.add(`${letra}2:${letra}${LINHAS_VALIDADAS}`, {
      type: 'list', allowBlank: true, formulae: [formula],
      showErrorMessage: true, errorStyle: 'warning', errorTitle: 'Valor não previsto', error: mensagem,
    })
  }
  if (nomesCategorias.length) {
    validar('categoria', `${ABA_LISTAS}!$A$2:$A$${nomesCategorias.length + 1}`, 'Use o nome de uma categoria cadastrada.')
  }
  validar('unidadeMedida', `${ABA_LISTAS}!$B$2:$B$${UNIDADES.length + 1}`, `Use uma destas: ${UNIDADES.join(', ')}.`)
  validar('controlaEstoque', `${ABA_LISTAS}!$C$2:$C$3`, 'Use Sim ou Não.')
  validar('status', `${ABA_LISTAS}!$D$2:$D$${STATUS.length + 1}`, `Use: ${STATUS.join(', ')}.`)

  const instrucoes = wb.addWorksheet(ABA_INSTRUCOES)
  instrucoes.getColumn(1).width = 110
  const linhas: [string, boolean][] = [
    ['Como preencher a planilha de produtos', true],
    ['', false],
    ['1. Uma linha por produto na aba "Produtos". Não renomeie nem reordene as colunas.', false],
    ['2. Só a coluna "Nome" é obrigatória.', false],
    ['3. A importação só acontece se TODAS as linhas estiverem válidas; os erros são listados por linha.', false],
    ['', false],
    ['Coluna a coluna', true],
    ['Código: se preenchido, precisa ser único (na planilha e no sistema).', false],
    ['Categoria: nome exato de uma categoria cadastrada.', false],
    [`Unidade: ${UNIDADES.join(', ')}. Em branco = UN.`, false],
    ['Preços: números. Em branco = 0.', false],
    ['Controla estoque: Sim ou Não. Em branco = Sim.', false],
    ['Estoque inicial / mínimo / máximo: só valem com "Controla estoque" = Sim.', false],
    ['Código do produto pai: para variações. Código de um produto do sistema ou de uma linha ACIMA nesta planilha.', false],
    ['', false],
    [`Limite de ${MAX_LINHAS} linhas por importação.`, false],
  ]
  for (const [texto, negrito] of linhas) {
    const l = instrucoes.addRow([texto])
    l.font = { bold: negrito, size: negrito ? 12 : 11 }
    l.alignment = { wrapText: true, vertical: 'top' }
  }
  return Buffer.from(await wb.xlsx.writeBuffer())
}

// ─── Importação ──────────────────────────────────────────────────────────────

interface Referencias {
  porCategoria: Map<string, number[]>
  /** código normalizado -> produto existente */
  porCodigo: Map<string, { id: number; ehVariacao: boolean; temSaldo: boolean }>
}

async function carregarReferencias(): Promise<Referencias> {
  const [categorias] = await pool.query<RowDataPacket[]>(`SELECT id, nome FROM categorias WHERE status <> 'excluido'`)
  const [produtos] = await pool.query<RowDataPacket[]>(
    `SELECT id, codigo, idProdutoMaster, quantidade FROM produtos
      WHERE status <> 'excluido' AND codigo IS NOT NULL AND codigo <> ''`,
  )
  const porCategoria = new Map<string, number[]>()
  for (const c of categorias) {
    const k = normalizar(c.nome)
    porCategoria.set(k, [...(porCategoria.get(k) ?? []), c.id as number])
  }
  const porCodigo = new Map(produtos.map(p => [
    normalizar(p.codigo),
    { id: p.id as number, ehVariacao: p.idProdutoMaster != null, temSaldo: Number(p.quantidade) > 0 },
  ]))
  return { porCategoria, porCodigo }
}

export interface LinhaPreparada {
  numero: number
  payload: ProdutoCriar
  codigo: string | null
  paiNaPlanilha: string | null
  erros: string[]
}

export function prepararLinha(
  numero: number,
  dados: Partial<Record<Chave, unknown>>,
  refs: Referencias,
  codigosDaPlanilha: Map<string, { numero: number; temPai: boolean; temSaldo: boolean }>,
): LinhaPreparada {
  const erros: string[] = []
  const nome = paraTexto(dados.nome)
  if (!nome) erros.push('o nome é obrigatório')
  else if (nome.length > 255) erros.push('o nome passa de 255 caracteres')

  const codigoTexto = paraTexto(dados.codigo)
  const codigo = codigoTexto ? normalizar(codigoTexto) : null
  if (codigo) {
    if (refs.porCodigo.has(codigo)) erros.push(`já existe um produto com o código "${codigoTexto}"`)
    else if (codigosDaPlanilha.has(codigo)) {
      erros.push(`o código "${codigoTexto}" está repetido (linha ${codigosDaPlanilha.get(codigo)!.numero})`)
    }
  }

  let idCategoria: number | null = null
  const categoria = paraTexto(dados.categoria)
  if (categoria) {
    const ids = refs.porCategoria.get(normalizar(categoria)) ?? []
    if (!ids.length) erros.push(`categoria "${categoria}" não encontrada`)
    else if (ids.length > 1) erros.push(`existe mais de uma categoria chamada "${categoria}"`)
    else idCategoria = ids[0]!
  }

  let unidadeMedida: ProdutoCriar['unidadeMedida'] = 'UN'
  const unidade = paraTexto(dados.unidadeMedida)
  if (unidade) {
    const achada = UNIDADES.find(u => normalizar(u) === normalizar(unidade))
    if (!achada) erros.push(`unidade "${unidade}" inválida (use ${UNIDADES.join(', ')})`)
    else unidadeMedida = achada
  }

  const numeroNaoNegativo = (chave: Chave, rotulo: string, padrao: number | null) => {
    const v = paraNumero(dados[chave])
    if (Number.isNaN(v)) { erros.push(`${rotulo} inválido`); return padrao }
    if (v !== null && v < 0) { erros.push(`${rotulo} não pode ser negativo`); return padrao }
    return v ?? padrao
  }
  const precoCusto = Math.round((numeroNaoNegativo('precoCusto', 'preço de custo', 0) ?? 0) * 100) / 100
  const precoVenda = Math.round((numeroNaoNegativo('precoVenda', 'preço de venda', 0) ?? 0) * 100) / 100

  const controla = paraBooleano(dados.controlaEstoque)
  if (controla === null && paraTexto(dados.controlaEstoque) !== '') erros.push('"controla estoque" deve ser Sim ou Não')
  const controlaEstoque = controla ?? true

  let quantidadeInicial = 0
  let quantidadeMin = 0
  let quantidadeMax: number | null = null
  if (controlaEstoque) {
    quantidadeInicial = numeroNaoNegativo('quantidadeInicial', 'estoque inicial', 0) ?? 0
    quantidadeMin = numeroNaoNegativo('quantidadeMin', 'estoque mínimo', 0) ?? 0
    quantidadeMax = numeroNaoNegativo('quantidadeMax', 'estoque máximo', null)
    if (quantidadeMax !== null && quantidadeMax < quantidadeMin) erros.push('estoque máximo menor que o mínimo')
  }

  let status: ProdutoCriar['status'] = 'ativo'
  const statusTexto = paraTexto(dados.status)
  if (statusTexto) {
    const achado = STATUS.find(s => normalizar(s) === normalizar(statusTexto))
    if (!achado) erros.push(`status "${statusTexto}" inválido (use ${STATUS.join(' ou ')})`)
    else status = achado
  }

  let idProdutoMaster: number | null = null
  let paiNaPlanilha: string | null = null
  const codigoPaiTexto = paraTexto(dados.codigoProdutoPai)
  if (codigoPaiTexto) {
    const pai = normalizar(codigoPaiTexto)
    const existente = refs.porCodigo.get(pai)
    const daPlanilha = codigosDaPlanilha.get(pai)
    if (codigo && pai === codigo) erros.push('o produto não pode ser pai dele mesmo')
    else if (existente) {
      if (existente.ehVariacao) erros.push(`o produto pai "${codigoPaiTexto}" já é uma variação`)
      else if (existente.temSaldo) erros.push(`o produto pai "${codigoPaiTexto}" tem saldo próprio em estoque`)
      else idProdutoMaster = existente.id
    } else if (daPlanilha) {
      if (daPlanilha.temPai) erros.push(`o produto pai "${codigoPaiTexto}" já é uma variação`)
      else if (daPlanilha.temSaldo) erros.push(`o produto pai "${codigoPaiTexto}" tem estoque inicial`)
      else paiNaPlanilha = pai
    } else {
      erros.push(`produto pai "${codigoPaiTexto}" não encontrado (se está na planilha, coloque-o numa linha acima)`)
    }
  }

  if (codigo && !codigosDaPlanilha.has(codigo)) {
    codigosDaPlanilha.set(codigo, { numero, temPai: Boolean(codigoPaiTexto), temSaldo: quantidadeInicial > 0 })
  }

  return {
    numero,
    codigo,
    paiNaPlanilha,
    erros,
    payload: {
      nome,
      codigo: codigoTexto || null,
      descricao: paraTexto(dados.descricao) || null,
      nomeCientifico: paraTexto(dados.nomeCientifico) || null,
      idCategoria,
      idProdutoMaster,
      unidadeMedida,
      precoCusto,
      precoVenda,
      controlaEstoque,
      quantidadeMin,
      quantidadeMax,
      status,
      quantidadeInicial,
    },
  }
}

export async function importar(buffer: Buffer, idUsuario?: number) {
  const wb = new ExcelJS.Workbook()
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer)
  } catch {
    throw new AppError('Não foi possível ler o arquivo. Envie uma planilha .xlsx baseada no modelo.')
  }
  const aba = wb.getWorksheet(ABA_PRODUTOS) ?? wb.worksheets[0]
  if (!aba) throw new AppError('A planilha está vazia.')

  const titulos = new Map<string, Chave>()
  for (const c of COLUNAS) {
    titulos.set(normalizar(c.titulo.replace('*', '')), c.chave)
    titulos.set(normalizar(c.chave), c.chave)
  }
  const mapa: Partial<Record<Chave, number>> = {}
  aba.getRow(1).eachCell({ includeEmpty: false }, (celula, indice) => {
    const chave = titulos.get(normalizar(paraTexto(celula.value)))
    if (chave && !mapa[chave]) mapa[chave] = indice
  })
  if (!mapa.nome) throw new AppError('Não encontrei a coluna "Nome" na primeira linha. Baixe o modelo e use-o como base.')

  const linhas: { numero: number; dados: Partial<Record<Chave, unknown>> }[] = []
  aba.eachRow({ includeEmpty: false }, (linha, numero) => {
    if (numero === 1) return
    const dados: Partial<Record<Chave, unknown>> = {}
    let vazia = true
    for (const [chave, indice] of Object.entries(mapa) as [Chave, number][]) {
      dados[chave] = linha.getCell(indice).value
      if (paraTexto(dados[chave]) !== '') vazia = false
    }
    if (!vazia) linhas.push({ numero, dados })
  })
  if (!linhas.length) throw new AppError('Nenhuma linha preenchida foi encontrada na planilha.')
  if (linhas.length > MAX_LINHAS) throw new AppError(`A planilha tem ${linhas.length} linhas. Importe no máximo ${MAX_LINHAS} por vez.`)

  const refs = await carregarReferencias()
  const codigos = new Map<string, { numero: number; temPai: boolean; temSaldo: boolean }>()
  const preparadas = linhas.map(l => prepararLinha(l.numero, l.dados, refs, codigos))
  const erros = preparadas.filter(p => p.erros.length).map(p => `Linha ${p.numero}: ${p.erros.join('; ')}.`)
  if (erros.length) return { total: linhas.length, importados: 0, erros }

  await emTransacao(async conn => {
    const idsPorCodigo = new Map<string, number>()
    for (const p of preparadas) {
      const payload = { ...p.payload }
      if (p.paiNaPlanilha) payload.idProdutoMaster = idsPorCodigo.get(p.paiNaPlanilha)!
      try {
        const id = await inserirNaTransacao(conn, payload, idUsuario)
        if (p.codigo) idsPorCodigo.set(p.codigo, id)
      } catch (err) {
        throw new AppError(`Linha ${p.numero}: ${(err as Error).message} Nada foi importado.`)
      }
    }
  })
  return { total: linhas.length, importados: preparadas.length, erros: [] as string[] }
}
