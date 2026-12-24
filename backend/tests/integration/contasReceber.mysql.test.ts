/**
 * Recebimentos parciais no MySQL real: saldo, estorno, cancelamento e,
 * principalmente, concorrência. A trava (SELECT ... FOR UPDATE) só pode ser
 * provada contra o banco: com recebimentos simultâneos, a soma nunca passa
 * do valor da conta.
 *
 * Roda com TEST_DB=1 (ver recorrencias.mysql.test.ts).
 */
import type { Pool, RowDataPacket } from 'mysql2/promise'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const habilitado = process.env.TEST_DB === '1'
const PREFIXO = '[teste-integracao-cr]'

describe.skipIf(!habilitado)('contas a receber no MySQL', () => {
  let pool: Pool
  let svc: typeof import('../../src/modules/contasReceber/contasReceber.service.js')

  beforeAll(async () => {
    pool = (await import('../../src/config/db.js')).pool
    svc = await import('../../src/modules/contasReceber/contasReceber.service.js')
    await pool.query('DELETE FROM contasReceber WHERE descricao LIKE ?', [`${PREFIXO}%`])
  })

  afterAll(async () => {
    await pool?.query('DELETE FROM contasReceber WHERE descricao LIKE ?', [`${PREFIXO}%`])
    await pool?.end()
  })

  const novaConta = (valor: number) =>
    svc.criar({ descricao: `${PREFIXO} conta`, valor, dataVencimento: '2030-01-10' })

  const linhasDeRecebimento = async (id: number) => {
    const [[r]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS n, COALESCE(SUM(valor), 0) AS soma FROM contasReceberRecebimentos WHERE idContaReceber = ?',
      [id],
    )
    return { n: Number(r!.n), soma: Number(r!.soma) }
  }

  it('recebe em partes até quitar e registra a data da quitação', async () => {
    const conta = await novaConta(100)
    let c = await svc.receber(conta.id, { forma: 'pix', valor: 30, dataRecebimento: '2026-01-05' })
    expect(c).toMatchObject({ statusGravado: 'parcial', valorRecebido: 30, saldo: 70, dataRecebimento: null })

    c = await svc.receber(conta.id, { forma: 'dinheiro', dataRecebimento: '2026-01-07' }) // sem valor = saldo
    expect(c).toMatchObject({ statusGravado: 'recebido', valorRecebido: 100, saldo: 0, dataRecebimento: '2026-01-07' })
    expect(c.recebimentos).toHaveLength(2)
    expect(c.recebimentos.map(r => r.valor)).toEqual([30, 70])
  })

  it('recusa valor acima do saldo sem gravar nada', async () => {
    const conta = await novaConta(100)
    await svc.receber(conta.id, { forma: 'pix', valor: 60 })
    await expect(svc.receber(conta.id, { forma: 'pix', valor: 40.01 })).rejects.toThrow(/maior que o saldo/)
    expect(await linhasDeRecebimento(conta.id)).toEqual({ n: 1, soma: 60 })
  })

  it('dois recebimentos simultâneos do saldo inteiro: só um passa', async () => {
    const conta = await novaConta(100)
    const resultados = await Promise.allSettled([
      svc.receber(conta.id, { forma: 'pix' }),
      svc.receber(conta.id, { forma: 'dinheiro' }),
    ])
    expect(resultados.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect(resultados.filter(r => r.status === 'rejected')).toHaveLength(1)
    expect(await linhasDeRecebimento(conta.id)).toEqual({ n: 1, soma: 100 })
  })

  it('cinco recebimentos simultâneos de 30 numa conta de 100: três passam', async () => {
    const conta = await novaConta(100)
    const resultados = await Promise.allSettled(
      Array.from({ length: 5 }, () => svc.receber(conta.id, { forma: 'pix', valor: 30 })),
    )
    expect(resultados.filter(r => r.status === 'fulfilled')).toHaveLength(3)
    expect(await linhasDeRecebimento(conta.id)).toEqual({ n: 3, soma: 90 })
    const c = await svc.buscarPorId(conta.id)
    expect(c).toMatchObject({ valorRecebido: 90, statusGravado: 'parcial' })
  })

  it('estorno recalcula o saldo e o status', async () => {
    const conta = await novaConta(100)
    await svc.receber(conta.id, { forma: 'pix', valor: 40 })
    let c = await svc.receber(conta.id, { forma: 'pix' })
    expect(c.statusGravado).toBe('recebido')

    c = await svc.estornar(conta.id, c.recebimentos[1]!.id)
    expect(c).toMatchObject({ statusGravado: 'parcial', valorRecebido: 40, dataRecebimento: null })
    c = await svc.estornar(conta.id, c.recebimentos[0]!.id)
    expect(c).toMatchObject({ statusGravado: 'pendente', valorRecebido: 0 })
    expect(c.recebimentos).toHaveLength(0)
  })

  it('não estorna recebimento de outra conta', async () => {
    const a = await novaConta(50)
    const b = await novaConta(50)
    const ca = await svc.receber(a.id, { forma: 'pix', valor: 10 })
    await expect(svc.estornar(b.id, ca.recebimentos[0]!.id)).rejects.toThrow(/não encontrado/)
  })

  it('não cancela nem muda o valor com recebimentos; após estornar, pode', async () => {
    const conta = await novaConta(100)
    const c = await svc.receber(conta.id, { forma: 'pix', valor: 10 })
    await expect(svc.cancelar(conta.id)).rejects.toThrow(/Estorne/)
    await expect(svc.atualizar(conta.id, { valor: 200 })).rejects.toThrow(/não pode ser alterado/)
    // outros campos continuam editáveis
    expect((await svc.atualizar(conta.id, { descricao: `${PREFIXO} renomeada` })).descricao).toBe(`${PREFIXO} renomeada`)

    await svc.estornar(conta.id, c.recebimentos[0]!.id)
    expect((await svc.cancelar(conta.id)).status).toBe('cancelado')
    await expect(svc.receber(conta.id, { forma: 'pix' })).rejects.toThrow(/cancelada/)
  })

  it('o banco recusa valorRecebido acima do valor mesmo fora do serviço (CHECK)', async () => {
    const conta = await novaConta(100)
    await expect(
      pool.query('UPDATE contasReceber SET valorRecebido = 100.01 WHERE id = ?', [conta.id]),
    ).rejects.toMatchObject({ code: 'ER_CHECK_CONSTRAINT_VIOLATED' })
  })
})
