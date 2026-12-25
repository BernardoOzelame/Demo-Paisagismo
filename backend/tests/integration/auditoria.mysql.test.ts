/**
 * Auditoria no MySQL real, pela API HTTP (app em porta efêmera): mutação gera
 * registro sem campos sensíveis, falha ao gravar não quebra a operação, GET
 * não gera registro, login com e sem sucesso, expurgo só dos antigos e
 * filtros da listagem.
 *
 * Roda com TEST_DB=1 (ver recorrencias.mysql.test.ts).
 */
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Pool, RowDataPacket } from 'mysql2/promise'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const habilitado = process.env.TEST_DB === '1'
const PREFIXO = '[teste-integracao-aud]'
const MARCA_EXPURGO = '[teste-aud-expurgo]'

describe.skipIf(!habilitado)('auditoria no MySQL', () => {
  let pool: Pool
  let server: Server
  let base: string
  let token: string
  let idUsuario: number
  let svc: typeof import('../../src/modules/auditoria/auditoria.service.js')

  const api = async (metodo: string, caminho: string, corpo?: unknown, auth = true) => {
    const r = await fetch(`${base}/api${caminho}`, {
      method: metodo,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'teste-auditoria',
        ...(auth ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    })
    const texto = await r.text()
    return { status: r.status, body: texto ? JSON.parse(texto) : null }
  }

  /** A gravação acontece depois da resposta: espera aparecer (ou o tempo acabar). */
  const aguardarRegistros = async (where: string, params: unknown[], minimo = 1) => {
    let rows: RowDataPacket[] = []
    for (let i = 0; i < 40; i++) {
      ;[rows] = await pool.query<RowDataPacket[]>(`SELECT * FROM auditoria WHERE ${where} ORDER BY id`, params)
      if (rows.length >= minimo) break
      await new Promise(r => setTimeout(r, 50))
    }
    return rows
  }

  const limpar = async () => {
    const [ids] = await pool.query<RowDataPacket[]>('SELECT id FROM clientes WHERE nome LIKE ?', [`${PREFIXO}%`])
    if (ids.length) {
      await pool.query(`DELETE FROM auditoria WHERE entidade = 'cliente' AND idEntidade IN (?)`, [ids.map(r => r.id)])
    }
    await pool.query('DELETE FROM auditoria WHERE resumo LIKE ? OR resumo LIKE ?', [`${PREFIXO}%`, `${MARCA_EXPURGO}%`])
    await pool.query('DELETE FROM enderecos WHERE idCliente IN (SELECT id FROM clientes WHERE nome LIKE ?)', [`${PREFIXO}%`])
    await pool.query('DELETE FROM clientes WHERE nome LIKE ?', [`${PREFIXO}%`])
  }

  beforeAll(async () => {
    pool = (await import('../../src/config/db.js')).pool
    svc = await import('../../src/modules/auditoria/auditoria.service.js')
    const { criarApp } = await import('../../src/app.js')
    const { env } = await import('../../src/config/env.js')
    const jwt = (await import('jsonwebtoken')).default
    const [[u]] = await pool.query<RowDataPacket[]>(
      `SELECT id, nome, email FROM usuarios WHERE email = 'demo@paisagismo.dev'`,
    )
    idUsuario = u!.id
    token = jwt.sign({ id: u!.id, nome: u!.nome, email: u!.email }, env().JWT_SECRET, { expiresIn: '10m' })
    await limpar()
    server = criarApp().listen(0)
    await new Promise(r => server.once('listening', r))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await new Promise(r => server?.close(r))
    if (pool) await limpar()
    await pool?.end()
  })

  it('criação e edição geram registros com diff, IP e usuário, sem body cru', async () => {
    const criado = await api('POST', '/clientes', { nome: `${PREFIXO} Ana`, telefone: '(11) 0000-0001', email: 'ana@example.com' })
    expect(criado.status).toBe(201)
    const id = criado.body.id as number

    const [c] = await aguardarRegistros(`entidade = 'cliente' AND idEntidade = ? AND acao = 'CRIAR'`, [id])
    expect(c).toMatchObject({ idUsuario, resumo: `${PREFIXO} Ana`, userAgent: 'teste-auditoria' })
    expect(c!.ip).toBeTruthy()
    expect(c!.detalhes.depois).toMatchObject({ nome: `${PREFIXO} Ana`, telefone: '(11) 0000-0001' })
    expect(c!.detalhes.depois).not.toHaveProperty('enderecos') // fora da lista branca

    expect((await api('PUT', `/clientes/${id}`, { telefone: '(11) 0000-0002' })).status).toBe(200)
    const [a] = await aguardarRegistros(`entidade = 'cliente' AND idEntidade = ? AND acao = 'ATUALIZAR'`, [id])
    expect(a!.detalhes).toEqual({ antes: { telefone: '(11) 0000-0001' }, depois: { telefone: '(11) 0000-0002' } })

    expect((await api('DELETE', `/clientes/${id}`)).status).toBe(204)
    const [e] = await aguardarRegistros(`entidade = 'cliente' AND idEntidade = ? AND acao = 'EXCLUIR'`, [id])
    expect(e!.detalhes).toEqual({ antes: { status: 'ativo' }, depois: { status: 'excluido' } })
  })

  it('troca de senha registra só "senhaAlterada", nunca senha ou hash', async () => {
    const [[antes]] = await pool.query<RowDataPacket[]>('SELECT senha FROM usuarios WHERE id = ?', [idUsuario])
    try {
      const r = await api('PUT', `/usuarios/${idUsuario}`, { senha: 'nova-senha-de-teste' })
      expect(r.status).toBe(200)
      const rows = await aguardarRegistros(`entidade = 'usuario' AND idEntidade = ? AND acao = 'ATUALIZAR'`, [idUsuario])
      const ultimo = rows.at(-1)!
      expect(ultimo.detalhes).toEqual({ senhaAlterada: true })
      expect(JSON.stringify(ultimo)).not.toMatch(/nova-senha|\$2[aby]\$/)
    } finally {
      await pool.query('UPDATE usuarios SET senha = ? WHERE id = ?', [antes!.senha, idUsuario])
      await pool.query(`DELETE FROM auditoria WHERE entidade = 'usuario' AND idEntidade = ? AND acao = 'ATUALIZAR'`, [idUsuario])
    }
  })

  it('GET e mutações com erro não geram registro', async () => {
    const [[{ n: antes }]] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM auditoria') as unknown as [[{ n: number }]]
    expect((await api('GET', '/clientes')).status).toBe(200)
    expect((await api('GET', '/auditoria')).status).toBe(200)
    expect((await api('PUT', '/clientes/999999999', { nome: 'x' })).status).toBe(404)
    expect((await api('POST', '/clientes', { nome: '' })).status).toBe(400)
    expect((await api('POST', '/clientes', { nome: 'sem token' }, false)).status).toBe(401)
    await new Promise(r => setTimeout(r, 300))
    const [[{ n: depois }]] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM auditoria') as unknown as [[{ n: number }]]
    expect(depois).toBe(antes)
  })

  it('falha ao gravar a auditoria não quebra a operação', async () => {
    expect(await svc.registrar({ acao: 'CRIAR', entidade: 'cliente' }, {
      query: () => Promise.reject(new Error('banco fora')),
      execute: () => Promise.reject(new Error('banco fora')),
    } as never)).toBe(false)

    await pool.query('RENAME TABLE auditoria TO auditoria_tmp_teste')
    try {
      const r = await api('POST', '/clientes', { nome: `${PREFIXO} Sem trilha` })
      expect(r.status).toBe(201)
      await new Promise(res => setTimeout(res, 300)) // deixa a gravação (que falha) acontecer
      const [[c]] = await pool.query<RowDataPacket[]>('SELECT id FROM clientes WHERE id = ?', [r.body.id])
      expect(c).toBeTruthy()
    } finally {
      await pool.query('RENAME TABLE auditoria_tmp_teste TO auditoria')
    }
  })

  it('login com sucesso e com falha (sem senha)', async () => {
    const ok = await api('POST', '/auth/login', { email: 'demo@paisagismo.dev', senha: 'demo1234' }, false)
    expect(ok.status).toBe(200)
    const falha = await api('POST', '/auth/login', { email: 'ninguem@example.com', senha: 'senha-errada-123' }, false)
    expect(falha.status).toBe(401)

    const [[l]] = await pool.query<RowDataPacket[]>(
      `SELECT * FROM auditoria WHERE acao = 'LOGIN' AND idUsuario = ? ORDER BY id DESC LIMIT 1`, [idUsuario])
    expect(l).toMatchObject({ entidade: 'usuario', idEntidade: idUsuario })
    const [[f]] = await pool.query<RowDataPacket[]>(`SELECT * FROM auditoria WHERE acao = 'LOGIN_FALHA' ORDER BY id DESC LIMIT 1`)
    expect(f!.detalhes).toEqual({ email: 'ninguem@example.com' })
    expect(JSON.stringify(f)).not.toContain('senha-errada')
    await pool.query(`DELETE FROM auditoria WHERE id IN (?, ?)`, [l!.id, f!.id])
  })

  it('expurgo apaga só os registros mais antigos que a retenção', async () => {
    const inserir = (dias: number) => pool.query(
      `INSERT INTO auditoria (acao, entidade, resumo, criadoEm) VALUES ('CRIAR', 'cliente', ?, NOW() - INTERVAL ? DAY)`,
      [`${MARCA_EXPURGO} ${dias}d`, dias],
    )
    await inserir(200)
    await inserir(91)
    await inserir(89)
    await inserir(0)
    const apagados = await svc.expurgar(90, 1) // lote 1 exercita o laço
    expect(apagados).toBeGreaterThanOrEqual(2)
    const [rows] = await pool.query<RowDataPacket[]>('SELECT resumo FROM auditoria WHERE resumo LIKE ? ORDER BY id', [`${MARCA_EXPURGO}%`])
    expect(rows.map(r => r.resumo)).toEqual([`${MARCA_EXPURGO} 89d`, `${MARCA_EXPURGO} 0d`])
  })

  it('listagem filtra por entidade, id, usuário, ação e período, com nome do usuário', async () => {
    const criado = await api('POST', '/clientes', { nome: `${PREFIXO} Filtros` })
    const id = criado.body.id as number
    await aguardarRegistros(`entidade = 'cliente' AND idEntidade = ?`, [id])

    let r = await api('GET', `/auditoria?entidade=cliente&idEntidade=${id}&acao=CRIAR&idUsuario=${idUsuario}`)
    expect(r.status).toBe(200)
    expect(r.body.total).toBe(1)
    expect(r.body.dados[0]).toMatchObject({ idEntidade: id, acao: 'CRIAR', nomeUsuario: 'Usuário Demo' })

    const hoje = r.body.dados[0].criadoEm.slice(0, 10)
    r = await api('GET', `/auditoria?entidade=cliente&idEntidade=${id}&dataInicio=${hoje}&dataFim=${hoje}`)
    expect(r.body.total).toBe(1)
    r = await api('GET', `/auditoria?entidade=cliente&idEntidade=${id}&dataInicio=2000-01-01&dataFim=2000-01-02`)
    expect(r.body.total).toBe(0)
    r = await api('GET', `/auditoria?acao=EXCLUIR&entidade=cliente&idEntidade=${id}`)
    expect(r.body.total).toBe(0)

    r = await api('GET', `/auditoria/cliente/${id}`)
    expect(r.body).toHaveLength(1)

    expect((await api('GET', '/auditoria?acao=INVENTADA')).status).toBe(400)
    expect((await api('GET', '/auditoria?dataInicio=2026-02-30')).status).toBe(400)
    expect((await api('GET', '/auditoria/outra/1')).status).toBe(400)
  })
})
