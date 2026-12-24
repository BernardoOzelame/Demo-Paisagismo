/**
 * Notificações no MySQL real: idempotência do scanner, resolução quando o
 * problema some, leitura por usuário e rodadas simultâneas. Roda com
 * TEST_DB=1 (ver recorrencias.mysql.test.ts).
 *
 * Os dados de teste são criados por SQL direto (sem os services dos outros
 * módulos) e apagados no fim, junto com as notificações deles.
 */
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const habilitado = process.env.TEST_DB === '1'
const PREFIXO = '[teste-integracao-notif]'

describe.skipIf(!habilitado)('notificações no MySQL', () => {
  let pool: Pool
  let scanner: typeof import('../../src/modules/notificacoes/scanner.js')
  let svc: typeof import('../../src/modules/notificacoes/notificacoes.service.js')
  let hoje: string
  let somarDias: (d: string, n: number) => string
  let usuarioA: number
  let usuarioB: number
  const ids = { contasPagar: [] as number[], contasReceber: [] as number[], produtos: [] as number[] }

  const limpar = async () => {
    await pool.query(
      `DELETE FROM notificacoes
        WHERE (entidade = 'contasPagar' AND idEntidade IN (SELECT id FROM contasPagar WHERE descricao LIKE ?))
           OR (entidade = 'contasReceber' AND idEntidade IN (SELECT id FROM contasReceber WHERE descricao LIKE ?))
           OR (entidade = 'produtos' AND idEntidade IN (SELECT id FROM produtos WHERE nome LIKE ?))`,
      [`${PREFIXO}%`, `${PREFIXO}%`, `${PREFIXO}%`],
    )
    for (const [tabela, ids_] of Object.entries(ids)) {
      if (ids_.length) await pool.query(`DELETE FROM notificacoes WHERE entidade = ? AND idEntidade IN (?)`, [tabela, ids_])
    }
    await pool.query(`DELETE FROM contasPagar WHERE descricao LIKE ?`, [`${PREFIXO}%`])
    await pool.query(`DELETE FROM contasReceber WHERE descricao LIKE ?`, [`${PREFIXO}%`])
    await pool.query(`DELETE FROM produtos WHERE nome LIKE ? AND idProdutoMaster IS NOT NULL`, [`${PREFIXO}%`])
    await pool.query(`DELETE FROM produtos WHERE nome LIKE ?`, [`${PREFIXO}%`])
    await pool.query(`DELETE FROM usuarios WHERE nome LIKE ?`, [`${PREFIXO}%`])
  }

  const inserir = async (sql: string, params: unknown[]) => {
    const [r] = await pool.query<ResultSetHeader>(sql, params)
    return r.insertId
  }
  const novaContaPagar = async (dias: number) => {
    const id = await inserir(
      `INSERT INTO contasPagar (descricao, valor, dataVencimento) VALUES (?, 120.5, ?)`,
      [`${PREFIXO} conta ${dias}`, somarDias(hoje, dias)],
    )
    ids.contasPagar.push(id)
    return id
  }
  const novaContaReceber = async (dias: number, valorRecebido = 0) => {
    const id = await inserir(
      `INSERT INTO contasReceber (descricao, valor, valorRecebido, status, dataVencimento) VALUES (?, 1000, ?, ?, ?)`,
      [`${PREFIXO} receber ${dias}`, valorRecebido, valorRecebido ? 'parcial' : 'pendente', somarDias(hoje, dias)],
    )
    ids.contasReceber.push(id)
    return id
  }
  const novoProduto = async (quantidade: number, quantidadeMin: number, extra: { controlaEstoque?: boolean; idProdutoMaster?: number } = {}) => {
    const id = await inserir(
      `INSERT INTO produtos (nome, quantidade, quantidadeMin, controlaEstoque, idProdutoMaster) VALUES (?, ?, ?, ?, ?)`,
      [`${PREFIXO} produto ${ids.produtos.length + 1}`, quantidade, quantidadeMin, extra.controlaEstoque ?? true, extra.idProdutoMaster ?? null],
    )
    ids.produtos.push(id)
    return id
  }

  const notificacoesDe = async (entidade: string, idEntidade: number) => {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, chave, status, severidade, titulo, mensagem, resolvida_em FROM notificacoes
        WHERE entidade = ? AND idEntidade = ? ORDER BY id`,
      [entidade, idEntidade],
    )
    return rows
  }
  const ativasDe = async (entidade: string, idEntidade: number) =>
    (await notificacoesDe(entidade, idEntidade)).filter(n => n.status === 'ativa')

  beforeAll(async () => {
    pool = (await import('../../src/config/db.js')).pool
    scanner = await import('../../src/modules/notificacoes/scanner.js')
    svc = await import('../../src/modules/notificacoes/notificacoes.service.js')
    const { env } = await import('../../src/config/env.js')
    const { hojeNoFuso } = await import('../../src/utils/datas.js')
    somarDias = (await import('../../src/modules/notificacoes/regras.js')).somarDias
    hoje = hojeNoFuso(env().APP_TIMEZONE)
    await limpar()
    usuarioA = await inserir(`INSERT INTO usuarios (nome, email, senha) VALUES (?, ?, 'x')`, [`${PREFIXO} A`, 'notif-a@example.com'])
    usuarioB = await inserir(`INSERT INTO usuarios (nome, email, senha) VALUES (?, ?, 'x')`, [`${PREFIXO} B`, 'notif-b@example.com'])
  })

  afterAll(async () => {
    if (pool) {
      await limpar()
      await pool.end()
    }
  })

  it('gera as notificações certas e não duplica ao rodar de novo', async () => {
    const vencida = await novaContaPagar(-2)
    const hojeId = await novaContaPagar(0)
    const em3 = await novaContaPagar(3)
    const em4 = await novaContaPagar(4)
    const receber = await novaContaReceber(-5, 250)
    const zerado = await novoProduto(0, 5)
    const noMinimo = await novoProduto(5, 5)
    const semControle = await novoProduto(0, 5, { controlaEstoque: false })
    const pai = await novoProduto(0, 0)
    const variacao = await novoProduto(1, 3, { idProdutoMaster: pai })

    const primeira = await scanner.reavaliar()
    expect(primeira.criadas).toBeGreaterThanOrEqual(6)

    expect((await ativasDe('contasPagar', vencida)).map(n => n.chave)).toEqual([`contaPagar:${vencida}:vencida`])
    expect((await ativasDe('contasPagar', hojeId)).map(n => n.chave)).toEqual([`contaPagar:${hojeId}:hoje`])
    expect((await ativasDe('contasPagar', em3)).map(n => n.chave)).toEqual([`contaPagar:${em3}:d3`])
    expect(await ativasDe('contasPagar', em4)).toEqual([])
    const [nReceber] = await ativasDe('contasReceber', receber)
    expect(nReceber!.mensagem).toMatch(/Saldo em aberto R\$\s750,00 de R\$\s1\.000,00/)
    expect((await ativasDe('produtos', zerado)).map(n => n.chave)).toEqual([`produto:${zerado}:estoque:zerado`])
    expect(await ativasDe('produtos', noMinimo)).toEqual([])
    expect(await ativasDe('produtos', semControle)).toEqual([])
    expect(await ativasDe('produtos', pai)).toEqual([])
    expect((await ativasDe('produtos', variacao)).map(n => n.chave)).toEqual([`produto:${variacao}:estoque:critico`])

    const segunda = await scanner.reavaliar()
    expect(segunda).toMatchObject({ criadas: 0, atualizadas: 0, resolvidas: 0, ativas: primeira.ativas })
  })

  it('resolve quando o problema some e cria outra, não lida, se ele voltar', async () => {
    const conta = await novaContaPagar(-1)
    const produto = await novoProduto(1, 10)
    await scanner.reavaliar()
    const [antes] = await ativasDe('contasPagar', conta)
    await svc.marcarComoLida(antes!.id, usuarioA)

    await pool.query(`UPDATE contasPagar SET status = 'pago', dataPagamento = ? WHERE id = ?`, [hoje, conta])
    await pool.query(`UPDATE produtos SET quantidade = 50 WHERE id = ?`, [produto])
    const r = await scanner.reavaliar()
    expect(r.resolvidas).toBeGreaterThanOrEqual(2)
    expect(await ativasDe('contasPagar', conta)).toEqual([])
    expect(await ativasDe('produtos', produto)).toEqual([])
    const [resolvida] = await notificacoesDe('contasPagar', conta)
    expect(resolvida).toMatchObject({ status: 'resolvida' })
    expect(resolvida!.resolvida_em).not.toBeNull()

    // A conta volta a ficar pendente: nova notificação, sem a leitura antiga
    await pool.query(`UPDATE contasPagar SET status = 'pendente', dataPagamento = NULL WHERE id = ?`, [conta])
    await scanner.reavaliar()
    const historico = await notificacoesDe('contasPagar', conta)
    expect(historico.map(n => n.status)).toEqual(['resolvida', 'ativa'])
    const { dados } = await svc.listar(usuarioA, { status: 'ativa', lida: undefined, page: 1, limit: 200 })
    expect(dados.find(n => n.id === historico[1]!.id)?.lida).toBe(false)
  })

  it('atualiza o texto sem trocar a notificação nem desfazer a leitura', async () => {
    const produto = await novoProduto(4, 10)
    await scanner.reavaliar()
    const [antes] = await ativasDe('produtos', produto)
    await svc.marcarComoLida(antes!.id, usuarioA)

    await pool.query(`UPDATE produtos SET quantidade = 2 WHERE id = ?`, [produto])
    const r = await scanner.reavaliar()
    expect(r.atualizadas).toBe(1)
    const [depois] = await ativasDe('produtos', produto)
    expect(depois!.id).toBe(antes!.id)
    expect(depois!.mensagem).toContain('Saldo 2 UN')
    const { dados } = await svc.listar(usuarioA, { status: 'ativa', lida: true, page: 1, limit: 200 })
    expect(dados.some(n => n.id === antes!.id)).toBe(true)
  })

  it('leitura é por usuário e marcar é idempotente', async () => {
    const conta = await novaContaReceber(-3)
    await scanner.reavaliar()
    const [n] = await ativasDe('contasReceber', conta)

    const resumoAntesB = await svc.resumo(usuarioB)
    await svc.marcarComoLida(n!.id, usuarioA)
    await svc.marcarComoLida(n!.id, usuarioA) // de novo: sem erro
    const [[leitura]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS n FROM notificacoesLeituras WHERE idNotificacao = ? AND idUsuario = ?', [n!.id, usuarioA])
    expect(Number(leitura!.n)).toBe(1)

    const listaA = await svc.listar(usuarioA, { status: 'ativa', lida: undefined, page: 1, limit: 200 })
    const listaB = await svc.listar(usuarioB, { status: 'ativa', lida: undefined, page: 1, limit: 200 })
    expect(listaA.dados.find(x => x.id === n!.id)).toMatchObject({ lida: true })
    expect(listaA.dados.find(x => x.id === n!.id)?.lida_em).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(listaB.dados.find(x => x.id === n!.id)).toMatchObject({ lida: false, lida_em: null })
    expect((await svc.resumo(usuarioB)).naoLidas).toBe(resumoAntesB.naoLidas)

    await expect(svc.marcarComoLida(999_999_999, usuarioA)).rejects.toThrow(/não encontrada/)

    const { marcadas } = await svc.marcarTodasComoLidas(usuarioB)
    expect(marcadas).toBe(resumoAntesB.naoLidas)
    expect((await svc.resumo(usuarioB)).naoLidas).toBe(0)
    expect((await svc.marcarTodasComoLidas(usuarioB)).marcadas).toBe(0)
    const naoLidasB = await svc.listar(usuarioB, { status: 'ativa', lida: false, page: 1, limit: 200 })
    expect(naoLidasB.total).toBe(0)
  })

  it('rodadas simultâneas não duplicam notificações', async () => {
    const contas = await Promise.all([-4, -1, 0, 1, 2].map(d => novaContaPagar(d)))
    const produtos = await Promise.all([0, 1, 2].map(q => novoProduto(q, 3)))

    const resultados = await Promise.all(Array.from({ length: 5 }, () => scanner.reavaliar()))
    const criadas = resultados.reduce((s, r) => s + r.criadas, 0)
    expect(criadas).toBe(contas.length + produtos.length)

    const [dups] = await pool.query<RowDataPacket[]>(
      `SELECT chave, COUNT(*) AS n FROM notificacoes WHERE status = 'ativa' GROUP BY chave HAVING n > 1`)
    expect(dups).toEqual([])
    for (const id of contas) expect(await ativasDe('contasPagar', id)).toHaveLength(1)
    for (const id of produtos) expect(await ativasDe('produtos', id)).toHaveLength(1)
  })

  it('o banco recusa duas notificações ativas com a mesma chave, mas aceita histórico resolvido', async () => {
    const chave = `${PREFIXO}:chave-manual`
    const inserirNotif = (status: string) => pool.query(
      `INSERT INTO notificacoes (tipo, titulo, chave, status, resolvida_em, entidade, idEntidade)
       VALUES ('estoqueBaixo', 't', ?, ?, ?, 'produtos', 0)`,
      [chave, status, status === 'ativa' ? null : new Date()],
    )
    try {
      await inserirNotif('resolvida')
      await inserirNotif('resolvida')
      await inserirNotif('ativa')
      await expect(inserirNotif('ativa')).rejects.toMatchObject({ code: 'ER_DUP_ENTRY' })
    } finally {
      await pool.query('DELETE FROM notificacoes WHERE chave = ?', [chave])
    }
  })
})
