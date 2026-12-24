/**
 * Projetos no MySQL real: transições de status e datas, sincronização de
 * clientes, resumo financeiro com recebimentos parciais, bloqueio da exclusão
 * com saldo em aberto e integração com contas a receber e clientes.
 *
 * Roda com TEST_DB=1 (ver recorrencias.mysql.test.ts).
 */
import type { Pool, RowDataPacket } from 'mysql2/promise'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const habilitado = process.env.TEST_DB === '1'
const PREFIXO = '[teste-integracao-prj]'

describe.skipIf(!habilitado)('projetos no MySQL', () => {
  let pool: Pool
  let svc: typeof import('../../src/modules/projetos/projetos.service.js')
  let contas: typeof import('../../src/modules/contasReceber/contasReceber.service.js')
  let clientesSvc: typeof import('../../src/modules/clientes/clientes.service.js')
  let hoje: string
  const idsClientes: number[] = []

  const limpar = async () => {
    await pool.query('DELETE FROM contasReceber WHERE descricao LIKE ?', [`${PREFIXO}%`])
    await pool.query('DELETE FROM projetos WHERE nome LIKE ?', [`${PREFIXO}%`]) // clientesProjetos em cascata
    await pool.query('DELETE FROM clientes WHERE nome LIKE ?', [`${PREFIXO}%`])
  }

  beforeAll(async () => {
    pool = (await import('../../src/config/db.js')).pool
    svc = await import('../../src/modules/projetos/projetos.service.js')
    contas = await import('../../src/modules/contasReceber/contasReceber.service.js')
    clientesSvc = await import('../../src/modules/clientes/clientes.service.js')
    const { hojeNoFuso } = await import('../../src/utils/datas.js')
    const { env } = await import('../../src/config/env.js')
    hoje = hojeNoFuso(env().APP_TIMEZONE)
    await limpar()
    for (const [nome, status] of [['A', 'ativo'], ['B', 'ativo'], ['C', 'ativo'], ['Excluído', 'excluido']] as const) {
      const [r] = await pool.query<import('mysql2').ResultSetHeader>(
        'INSERT INTO clientes (tipo, nome, status) VALUES (?, ?, ?)',
        ['fisica', `${PREFIXO} Cliente ${nome}`, status],
      )
      idsClientes.push(r.insertId)
    }
  })

  afterAll(async () => {
    if (pool) await limpar()
    await pool?.end()
  })

  const novoProjeto = (extra: Partial<Parameters<typeof svc.criar>[0]> = {}) =>
    svc.criar({ nome: `${PREFIXO} projeto`, idClientes: [idsClientes[0]!], ...extra })

  it('cria com status a fazer, clientes vinculados e transições disponíveis', async () => {
    const p = await novoProjeto({ idClientes: [idsClientes[1]!, idsClientes[0]!], orcamento: 1500.5 })
    expect(p).toMatchObject({ status: 'aFazer', orcamento: 1500.5, dataFim: null })
    expect(p.clientes.map(c => c.id).sort()).toEqual([idsClientes[0], idsClientes[1]].sort())
    expect(p.transicoesPermitidas).toEqual(['emAndamento', 'cancelado'])
    expect(p.financeiro).toEqual({ total: 0, recebido: 0, aReceber: 0, atrasado: 0 })
  })

  it('transições de status ajustam datas e recusam as inválidas', async () => {
    const p = await novoProjeto()
    let r = await svc.alterarStatus(p.id, 'emAndamento')
    expect(r).toMatchObject({ status: 'emAndamento', dataInicio: hoje, dataFim: null })

    r = await svc.alterarStatus(p.id, 'concluido')
    expect(r).toMatchObject({ status: 'concluido', dataFim: hoje })
    await expect(svc.alterarStatus(p.id, 'aFazer')).rejects.toThrow(/Não é possível/)
    await expect(svc.alterarStatus(p.id, 'cancelado')).rejects.toThrow(/Não é possível/)

    r = await svc.alterarStatus(p.id, 'emAndamento') // reabrir
    expect(r).toMatchObject({ status: 'emAndamento', dataInicio: hoje, dataFim: null })

    r = await svc.alterarStatus(p.id, 'cancelado')
    expect(r.transicoesPermitidas).toEqual(['emAndamento'])
    await expect(svc.alterarStatus(p.id, 'concluido')).rejects.toThrow(/Não é possível/)
  })

  it('valida previsão de término >= início, também em atualização parcial', async () => {
    await expect(novoProjeto({ dataInicio: '2030-02-10', dataPrevistaFim: '2030-02-01' })).rejects.toThrow(/anterior/)
    const p = await novoProjeto({ dataInicio: '2030-02-10', dataPrevistaFim: '2030-03-01' })
    await expect(svc.atualizar(p.id, { dataPrevistaFim: '2030-02-09' })).rejects.toThrow(/anterior/)
    await expect(svc.atualizar(p.id, { dataInicio: '2030-03-02' })).rejects.toThrow(/anterior/)
    expect((await svc.atualizar(p.id, { dataPrevistaFim: null })).dataPrevistaFim).toBeNull()
  })

  it('sincroniza clientes: remove os ausentes, adiciona os novos, sem duplicar', async () => {
    const p = await novoProjeto({ idClientes: [idsClientes[0]!, idsClientes[1]!] })
    let r = await svc.atualizar(p.id, { idClientes: [idsClientes[1]!, idsClientes[2]!] })
    expect(r.clientes.map(c => c.id).sort()).toEqual([idsClientes[1], idsClientes[2]].sort())
    // atualizar outros campos não mexe nos vínculos
    r = await svc.atualizar(p.id, { nome: `${PREFIXO} renomeado` })
    expect(r.clientes).toHaveLength(2)
    r = await svc.atualizar(p.id, { idClientes: [] })
    expect(r.clientes).toHaveLength(0)

    const lista = await svc.listar({ idCliente: idsClientes[1]!, busca: PREFIXO })
    expect(lista.dados.some(d => d.id === p.id)).toBe(false)
  })

  it('recusa cliente excluído (400) ou inexistente (404) sem gravar nada', async () => {
    const p = await novoProjeto()
    await expect(svc.atualizar(p.id, { idClientes: [idsClientes[1]!, idsClientes[3]!] }))
      .rejects.toMatchObject({ statusCode: 400 })
    await expect(svc.atualizar(p.id, { idClientes: [999_999_999] })).rejects.toMatchObject({ statusCode: 404 })
    expect((await svc.buscarPorId(p.id)).clientes.map(c => c.id)).toEqual([idsClientes[0]])

    await expect(novoProjeto({ nome: `${PREFIXO} órfão`, idClientes: [idsClientes[3]!] })).rejects.toMatchObject({ statusCode: 400 })
    const [[depois]] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM projetos WHERE nome = ?', [`${PREFIXO} órfão`])
    expect(Number(depois!.n)).toBe(0) // a transação desfez o INSERT do projeto
  })

  it('listagem traz clienteNome e totalClientes e filtra por status/cliente', async () => {
    const p = await novoProjeto({ nome: `${PREFIXO} listagem`, idClientes: [idsClientes[1]!, idsClientes[0]!] })
    const r = await svc.listar({ busca: `${PREFIXO} listagem`, idCliente: idsClientes[1]! })
    expect(r.total).toBe(1)
    expect(r.dados[0]).toMatchObject({ id: p.id, clienteNome: `${PREFIXO} Cliente A`, totalClientes: 2 })
    expect((await svc.listar({ busca: `${PREFIXO} listagem`, status: 'concluido' })).total).toBe(0)
  })

  it('financeiro usa valorRecebido e saldo, ignora canceladas e calcula atraso', async () => {
    const p = await novoProjeto()
    const atrasada = await contas.criar({ descricao: `${PREFIXO} atrasada`, valor: 1000, dataVencimento: '2020-01-10', idProjeto: p.id })
    await contas.receber(atrasada.id, { forma: 'pix', valor: 400, dataRecebimento: '2020-01-10' })
    const futura = await contas.criar({ descricao: `${PREFIXO} futura`, valor: 500, dataVencimento: '2099-01-10', idProjeto: p.id })
    await contas.receber(futura.id, { forma: 'pix', valor: 100 })
    const quitada = await contas.criar({ descricao: `${PREFIXO} quitada`, valor: 250.25, dataVencimento: '2020-01-10', idProjeto: p.id })
    await contas.receber(quitada.id, { forma: 'dinheiro' })
    const cancelada = await contas.criar({ descricao: `${PREFIXO} cancelada`, valor: 9999, dataVencimento: '2020-01-10', idProjeto: p.id })
    await contas.cancelar(cancelada.id)

    const r = await svc.buscarPorId(p.id)
    expect(r.financeiro).toEqual({ total: 1750.25, recebido: 750.25, aReceber: 1000, atrasado: 600 })
    expect(r.contasReceber).toHaveLength(4)
    expect(r.contasReceber.find(c => c.id === atrasada.id)).toMatchObject({ status: 'atrasado', saldo: 600 })

    // contas a receber: filtro e nome do projeto
    const lista = await contas.listar({ idProjeto: p.id })
    expect(lista.total).toBe(4)
    expect(lista.dados[0]).toMatchObject({ idProjeto: p.id, projetoNome: `${PREFIXO} projeto` })
  })

  it('exclusão é bloqueada com saldo em aberto e liberada depois de quitar', async () => {
    const p = await novoProjeto()
    const c = await contas.criar({ descricao: `${PREFIXO} bloqueia`, valor: 100, dataVencimento: '2030-01-10', idProjeto: p.id })
    await contas.receber(c.id, { forma: 'pix', valor: 40 })
    await expect(svc.excluir(p.id)).rejects.toMatchObject({ statusCode: 400 })

    await contas.receber(c.id, { forma: 'pix' })
    await svc.excluir(p.id)
    await expect(svc.buscarPorId(p.id)).rejects.toMatchObject({ statusCode: 404 })
    const [[linha]] = await pool.query<RowDataPacket[]>('SELECT status FROM projetos WHERE id = ?', [p.id])
    expect(linha!.status).toBe('excluido') // exclusão lógica
    await expect(svc.excluir(p.id)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('contas a receber recusam projeto excluído ou inexistente', async () => {
    const p = await novoProjeto()
    await svc.excluir(p.id)
    await expect(contas.criar({ descricao: `${PREFIXO} x`, valor: 10, dataVencimento: '2030-01-10', idProjeto: p.id }))
      .rejects.toMatchObject({ statusCode: 404 })
    const c = await contas.criar({ descricao: `${PREFIXO} y`, valor: 10, dataVencimento: '2030-01-10' })
    await expect(contas.atualizar(c.id, { idProjeto: 999_999_999 })).rejects.toMatchObject({ statusCode: 404 })
  })

  it('detalhe do cliente lista seus projetos (sem os excluídos)', async () => {
    const ativo = await novoProjeto({ nome: `${PREFIXO} do cliente C`, idClientes: [idsClientes[2]!] })
    const removido = await novoProjeto({ nome: `${PREFIXO} removido`, idClientes: [idsClientes[2]!] })
    await svc.excluir(removido.id)
    const cliente = await clientesSvc.buscarPorId(idsClientes[2]!)
    const ids = cliente.projetos.map(p => p.id)
    expect(ids).toContain(ativo.id)
    expect(ids).not.toContain(removido.id)
    expect(cliente.projetos.find(p => p.id === ativo.id)).toMatchObject({ nome: `${PREFIXO} do cliente C`, status: 'aFazer' })
  })
})
