/**
 * Estoque no MySQL real: saldo, concorrência, desfazer, variações e
 * importação atômica. Roda com TEST_DB=1 (ver recorrencias.mysql.test.ts).
 */
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import type { Pool, RowDataPacket } from 'mysql2/promise'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const habilitado = process.env.TEST_DB === '1'
const PREFIXO = '[teste-integracao-prod]'

describe.skipIf(!habilitado)('produtos e estoque no MySQL', () => {
  let pool: Pool
  let svc: typeof import('../../src/modules/produtos/produtos.service.js')
  let importacao: typeof import('../../src/modules/produtos/importacao.js')

  const limpar = async () => {
    await pool.query(`DELETE FROM produtos WHERE nome LIKE ? AND idProdutoMaster IS NOT NULL`, [`${PREFIXO}%`])
    await pool.query(`DELETE FROM produtos WHERE nome LIKE ?`, [`${PREFIXO}%`])
  }

  beforeAll(async () => {
    pool = (await import('../../src/config/db.js')).pool
    svc = await import('../../src/modules/produtos/produtos.service.js')
    importacao = await import('../../src/modules/produtos/importacao.js')
    await limpar()
  })

  afterAll(async () => {
    await limpar()
    await pool?.end()
  })

  let seq = 0
  const novo = (extra: Record<string, unknown> = {}) => svc.criar({
    nome: `${PREFIXO} produto ${++seq}`, codigo: null, descricao: null, nomeCientifico: null, idCategoria: null,
    idProdutoMaster: null, unidadeMedida: 'UN', precoCusto: 0, precoVenda: 0, controlaEstoque: true,
    quantidadeMin: 0, quantidadeMax: null, status: 'ativo', quantidadeInicial: 0, ...extra,
  })

  const saldoNoBanco = async (id: number) => {
    const [[p]] = await pool.query<RowDataPacket[]>('SELECT quantidade FROM produtos WHERE id = ?', [id])
    const [[m]] = await pool.query<RowDataPacket[]>(
      'SELECT COALESCE(SUM(quantidade), 0) AS soma, COUNT(*) AS n FROM movimentacoesEstoque WHERE idProduto = ?', [id])
    return { saldo: Number(p!.quantidade), somaMovimentos: Number(m!.soma), movimentos: Number(m!.n) }
  }

  it('estoque inicial vira a primeira movimentação e o saldo bate com a soma', async () => {
    const p = await novo({ quantidadeInicial: 10 })
    expect(p.quantidade).toBe(10)
    expect(await saldoNoBanco(p.id)).toEqual({ saldo: 10, somaMovimentos: 10, movimentos: 1 })
  })

  it('entrada, saída e balanço mantêm saldo = soma dos deltas', async () => {
    const p = await novo({ quantidadeInicial: 10, unidadeMedida: 'KG' })
    await svc.movimentar(p.id, { tipo: 'entrada', quantidade: 2.5 })
    await svc.movimentar(p.id, { tipo: 'saida', quantidade: 0.75 })
    const r = await svc.movimentar(p.id, { tipo: 'ajuste', quantidade: 9.1 })
    expect(r.quantidade).toBe(9.1)
    expect(await saldoNoBanco(p.id)).toEqual({ saldo: 9.1, somaMovimentos: 9.1, movimentos: 4 })
  })

  it('saída maior que o saldo é recusada sem gravar nada', async () => {
    const p = await novo({ quantidadeInicial: 3 })
    await expect(svc.movimentar(p.id, { tipo: 'saida', quantidade: 4 })).rejects.toThrow(/maior que o saldo/)
    expect(await saldoNoBanco(p.id)).toEqual({ saldo: 3, somaMovimentos: 3, movimentos: 1 })
  })

  it('saídas simultâneas não vendem a mesma unidade', async () => {
    const p = await novo({ quantidadeInicial: 5 })
    const r = await Promise.allSettled(Array.from({ length: 8 }, () => svc.movimentar(p.id, { tipo: 'saida', quantidade: 1 })))
    expect(r.filter(x => x.status === 'fulfilled')).toHaveLength(5)
    expect(await saldoNoBanco(p.id)).toEqual({ saldo: 0, somaMovimentos: 0, movimentos: 6 })
  })

  it('desfaz só a última movimentação e volta ao saldo anterior', async () => {
    const p = await novo({ quantidadeInicial: 10 })
    await svc.movimentar(p.id, { tipo: 'saida', quantidade: 4 })
    const { dados } = await svc.movimentacoes(p.id, {})
    const [ultima, primeira] = dados as { id: number }[]
    await expect(svc.desfazerUltima(p.id, primeira!.id)).rejects.toThrow(/última/)
    expect((await svc.desfazerUltima(p.id, ultima!.id)).quantidade).toBe(10)
    expect(await saldoNoBanco(p.id)).toEqual({ saldo: 10, somaMovimentos: 10, movimentos: 1 })
  })

  it('desfazer recusa se o saldo foi alterado por fora', async () => {
    const p = await novo({ quantidadeInicial: 10 })
    await pool.query('UPDATE produtos SET quantidade = 7 WHERE id = ?', [p.id])
    const { dados } = await svc.movimentacoes(p.id, {})
    await expect(svc.desfazerUltima(p.id, (dados[0] as { id: number }).id)).rejects.toThrow(/não corresponde/)
  })

  it('o banco recusa saldo negativo mesmo fora do serviço (CHECK)', async () => {
    const p = await novo()
    await expect(pool.query('UPDATE produtos SET quantidade = -1 WHERE id = ?', [p.id]))
      .rejects.toMatchObject({ code: 'ER_CHECK_CONSTRAINT_VIOLATED' })
  })

  it('variações: pai soma o saldo das filhas e não movimenta estoque próprio', async () => {
    const pai = await novo()
    const a = await novo({ idProdutoMaster: pai.id, quantidadeInicial: 3 })
    await novo({ idProdutoMaster: pai.id, quantidadeInicial: 4.5 })
    const lido = await svc.buscarPorId(pai.id)
    expect(lido).toMatchObject({ filhosCount: 2, quantidade: 7.5 })
    expect(lido.variacoes).toHaveLength(2)
    await expect(svc.movimentar(pai.id, { tipo: 'entrada', quantidade: 1 })).rejects.toThrow(/produto pai/)
    await expect(novo({ idProdutoMaster: a.id })).rejects.toThrow(/já é uma variação/)
    await expect(svc.excluir(pai.id)).rejects.toThrow(/variação/)
  })

  it('não cria variação de um produto que tem saldo próprio', async () => {
    const comSaldo = await novo({ quantidadeInicial: 1 })
    await expect(novo({ idProdutoMaster: comSaldo.id })).rejects.toThrow(/saldo/)
  })

  async function planilha(linhas: (string | number | null)[][]) {
    const wb = new ExcelJS.Workbook()
    const aba = wb.addWorksheet('Produtos')
    aba.addRow(['Nome *', 'Código', 'Estoque inicial', 'Código do produto pai'])
    linhas.forEach(l => aba.addRow(l))
    return Buffer.from(await wb.xlsx.writeBuffer())
  }

  it('importação válida grava tudo, inclusive variação de pai da mesma planilha', async () => {
    const r = await importacao.importar(await planilha([
      [`${PREFIXO} imp pai`, 'TST-IMP-PAI', null, null],
      [`${PREFIXO} imp filha`, 'TST-IMP-FILHA', '2,5', 'TST-IMP-PAI'],
    ]))
    expect(r).toEqual({ total: 2, importados: 2, erros: [] })
    const [[filha]] = await pool.query<RowDataPacket[]>(
      `SELECT f.quantidade, p.codigo AS codigoPai FROM produtos f JOIN produtos p ON p.id = f.idProdutoMaster WHERE f.codigo = 'TST-IMP-FILHA'`)
    expect(filha).toMatchObject({ quantidade: 2.5, codigoPai: 'TST-IMP-PAI' })
  })

  it('importação com erro em uma linha não grava nenhuma', async () => {
    const r = await importacao.importar(await planilha([
      [`${PREFIXO} imp ok`, 'TST-IMP-OK', 1, null],
      [null, 'TST-IMP-SEM-NOME', null, null],
      [`${PREFIXO} imp dup`, 'TST-IMP-OK', null, null],
    ]))
    expect(r.importados).toBe(0)
    expect(r.erros).toEqual([
      'Linha 3: o nome é obrigatório.',
      'Linha 4: o código "TST-IMP-OK" está repetido (linha 2).',
    ])
    const [[c]] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS n FROM produtos WHERE codigo LIKE 'TST-IMP-OK%'`)
    expect(Number(c!.n)).toBe(0)
  })

  it('modelo de importação abre no Excel: validações sem intervalos sobrepostos', async () => {
    const zip = await JSZip.loadAsync(await importacao.gerarModelo())
    const xml = await zip.file('xl/worksheets/sheet1.xml')!.async('string')
    const sqrefs = [...xml.matchAll(/<dataValidation [^>]*sqref="([^"]+)"/g)].map(m => m[1]!)
    // Uma validação por coluna (categoria, unidade, controla estoque, status)
    expect(sqrefs).toHaveLength(4)
    const colunas = sqrefs.map(r => r.replace(/[0-9]/g, '').split(':')[0])
    expect(new Set(colunas).size).toBe(sqrefs.length)
    sqrefs.forEach(r => expect(r).toMatch(/^(?<col>[A-Z]+)2:\k<col>500$/))
  })
})
