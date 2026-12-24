/**
 * Integração com MySQL real: prova que a garantia contra duplicidade vem do
 * banco (UNIQUE), inclusive com execuções concorrentes, e que erros que não
 * são de duplicidade aparecem em vez de serem engolidos.
 *
 * Roda quando TEST_DB=1 (no CI, com o serviço MySQL). Localmente, com as
 * variáveis DB_* apontando para um banco de TESTE (as tabelas são limpas):
 *   npm run db:migrate && TEST_DB=1 npm test
 */
import type { Knex } from 'knex'
import type { Pool } from 'mysql2/promise'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Recorrencia, RepositorioGeracao } from '../../src/modules/recorrencias/gerador'

const habilitado = process.env.TEST_DB === '1'

describe.skipIf(!habilitado)('geração de recorrências no MySQL', () => {
  let knex: Knex
  let pool: Pool
  let repo: RepositorioGeracao
  let gerarContas: typeof import('../../src/modules/recorrencias/gerador.js').gerarContas
  let buscarRecorrenciasAtivas: typeof import('../../src/modules/recorrencias/recorrencias.repository.js').buscarRecorrenciasAtivas

  beforeAll(async () => {
    // Imports dinâmicos: config/db valida as variáveis de ambiente ao carregar
    const { criarKnex } = await import('../../db/knex.js')
    knex = criarKnex() // só para consultas; o schema vem de `npm run db:migrate`

    pool = (await import('../../src/config/db.js')).pool
    const repositorio = await import('../../src/modules/recorrencias/recorrencias.repository.js')
    repo = repositorio.criarRepositorioMysql(pool)
    buscarRecorrenciasAtivas = repositorio.buscarRecorrenciasAtivas
    gerarContas = (await import('../../src/modules/recorrencias/gerador.js')).gerarContas
  })

  afterAll(async () => {
    await pool?.end()
    await knex?.destroy()
  })

  beforeEach(async () => {
    await knex('anexos').del()
    await knex('contasPagar').del()
    await knex('contasPagarRecorrencias').del()
  })

  async function criarRecorrencia(dados: Partial<Recorrencia> = {}): Promise<Recorrencia> {
    const [id] = await knex('contasPagarRecorrencias').insert({
      descricao: 'Aluguel teste',
      valor: 1500.5,
      frequencia: 'mensal',
      diaVencimento: 31,
      diasAntecedencia: 0,
      dataInicio: '2026-10-01',
      ...dados,
    })
    const [rec] = await buscarRecorrenciasAtivas(pool, id)
    return rec!
  }

  const vencimentos = async () =>
    (await knex('contasPagar').select('dataVencimento').orderBy('dataVencimento')).map(
      (r: { dataVencimento: string }) => r.dataVencimento,
    )

  it('lê as datas como texto, sem deslocamento de fuso', async () => {
    const rec = await criarRecorrencia()
    expect(rec.dataInicio).toBe('2026-10-01')
    expect(rec.valor).toBe(1500.5)
  })

  it('gera com dia 31 ajustado e não duplica ao rodar de novo', async () => {
    const rec = await criarRecorrencia()

    const primeira = await gerarContas([rec], '2027-03-01', repo)
    const segunda = await gerarContas([rec], '2027-03-01', repo)

    expect(primeira.totalGeradas).toBe(5)
    expect(segunda.totalGeradas).toBe(0)
    expect(await vencimentos()).toEqual(['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28'])
  })

  it('execuções concorrentes não duplicam e cada conta é contada uma vez', async () => {
    const rec = await criarRecorrencia()

    const resultados = await Promise.all(Array.from({ length: 5 }, () => gerarContas([rec], '2027-03-01', repo)))

    expect(await vencimentos()).toHaveLength(5)
    expect(resultados.reduce((s, r) => s + r.totalGeradas, 0)).toBe(5)
  })

  it('erro que não é duplicidade é reportado, não engolido', async () => {
    const rec = await criarRecorrencia()
    // Categoria inexistente -> violação de FK (o INSERT IGNORE do original esconderia isso)
    const resultado = await gerarContas([{ ...rec, idCategoria: 999_999 }], '2027-03-01', repo)

    expect(resultado.totalGeradas).toBe(0)
    expect(resultado.erros).toHaveLength(1)
    expect(await vencimentos()).toEqual([])
  })
})
