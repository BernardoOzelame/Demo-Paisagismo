import { describe, expect, it } from 'vitest'
import {
  gerarContas,
  type NovaContaRecorrente,
  type Recorrencia,
  type RepositorioGeracao,
} from '../../src/modules/recorrencias/gerador'

/**
 * Repositório em memória que reproduz o comportamento relevante do MySQL:
 * a chave única (idRecorrencia, dataVencimento). As operações são assíncronas
 * (com um "tick" no meio) para que execuções concorrentes se intercalem de
 * verdade, como aconteceria com o banco.
 */
function repositorioEmMemoria() {
  const contas: (NovaContaRecorrente & { id: number; status: string })[] = []
  const tick = () => new Promise(resolve => setImmediate(resolve))

  const repo: RepositorioGeracao = {
    async ultimoVencimento(idRecorrencia) {
      await tick()
      const datas = contas.filter(c => c.idRecorrencia === idRecorrencia).map(c => c.dataVencimento)
      return datas.length ? datas.sort().at(-1)! : null
    },
    async inserirSeNaoExistir(conta) {
      await tick()
      const existe = contas.some(c => c.idRecorrencia === conta.idRecorrencia && c.dataVencimento === conta.dataVencimento)
      if (existe) return null
      const id = contas.length + 1
      contas.push({ ...conta, id, status: 'pendente' })
      return id
    },
  }
  return { repo, contas }
}

function recorrencia(parcial: Partial<Recorrencia> = {}): Recorrencia {
  return {
    id: 1,
    descricao: 'Aluguel',
    valor: 2800,
    idCategoria: null,
    observacao: null,
    frequencia: 'mensal',
    diaVencimento: 10,
    mesVencimento: null,
    diasAntecedencia: 0,
    dataInicio: '2026-10-01',
    dataFim: null,
    ...parcial,
  }
}

describe('execução repetida não duplica', () => {
  it('rodar duas vezes no mesmo dia gera as contas só na primeira', async () => {
    const { repo, contas } = repositorioEmMemoria()
    const recs = [recorrencia()]

    const primeira = await gerarContas(recs, '2026-12-24', repo)
    const segunda = await gerarContas(recs, '2026-12-24', repo)

    expect(primeira.totalGeradas).toBe(3) // out, nov, dez
    expect(segunda.totalGeradas).toBe(0)
    expect(contas.map(c => c.dataVencimento)).toEqual(['2026-10-10', '2026-11-10', '2026-12-10'])
  })

  it('execuções simultâneas (cron + boot + botão) não duplicam', async () => {
    const { repo, contas } = repositorioEmMemoria()
    const recs = [recorrencia()]

    const resultados = await Promise.all([
      gerarContas(recs, '2026-12-24', repo),
      gerarContas(recs, '2026-12-24', repo),
      gerarContas(recs, '2026-12-24', repo),
    ])

    expect(contas).toHaveLength(3)
    expect(new Set(contas.map(c => c.dataVencimento)).size).toBe(3)
    // Cada conta é reportada como gerada por exatamente uma das execuções
    expect(resultados.reduce((soma, r) => soma + r.totalGeradas, 0)).toBe(3)
  })

  it('conta cancelada pelo usuário não é recriada', async () => {
    const { repo, contas } = repositorioEmMemoria()
    await gerarContas([recorrencia()], '2026-12-24', repo)
    contas.find(c => c.dataVencimento === '2026-12-10')!.status = 'cancelado'

    const nova = await gerarContas([recorrencia()], '2026-12-24', repo)
    expect(nova.totalGeradas).toBe(0)
    expect(contas).toHaveLength(3)
  })
})

describe('execução dia a dia', () => {
  it('acompanha a virada de mês com dia 31 rodando todos os dias', async () => {
    const { repo, contas } = repositorioEmMemoria()
    const recs = [recorrencia({ diaVencimento: 31, dataInicio: '2027-01-01' })]

    // Simula o cron diário de 01/01 a 30/04/2027
    for (let d = new Date(Date.UTC(2027, 0, 1)); d <= new Date(Date.UTC(2027, 3, 30)); d.setUTCDate(d.getUTCDate() + 1)) {
      await gerarContas(recs, d.toISOString().slice(0, 10), repo)
    }

    expect(contas.map(c => c.dataVencimento)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
  })

  it('só lança a próxima quando chega o dia (respeitando a antecedência)', async () => {
    const { repo, contas } = repositorioEmMemoria()
    const recs = [recorrencia({ dataInicio: '2026-12-01', diasAntecedencia: 3 })]

    await gerarContas(recs, '2026-12-06', repo)
    expect(contas).toHaveLength(0)
    await gerarContas(recs, '2026-12-07', repo)
    expect(contas.map(c => c.dataVencimento)).toEqual(['2026-12-10'])
    await gerarContas(recs, '2027-01-06', repo)
    expect(contas).toHaveLength(1)
    await gerarContas(recs, '2027-01-07', repo)
    expect(contas.map(c => c.dataVencimento)).toEqual(['2026-12-10', '2027-01-10'])
  })
})

describe('isolamento de falhas', () => {
  it('uma recorrência inválida não impede as demais', async () => {
    const { repo, contas } = repositorioEmMemoria()
    const resultado = await gerarContas(
      [
        recorrencia({ id: 1, frequencia: 'anual', mesVencimento: null, descricao: 'Quebrada' }),
        recorrencia({ id: 2, descricao: 'Internet' }),
      ],
      '2026-12-24',
      repo,
    )

    expect(resultado.erros).toEqual([expect.objectContaining({ idRecorrencia: 1, descricao: 'Quebrada' })])
    expect(resultado.totalGeradas).toBe(3)
    expect(contas.every(c => c.idRecorrencia === 2)).toBe(true)
  })

  it('erro do repositório (ex.: banco fora) vira erro da recorrência, não exceção', async () => {
    const { repo } = repositorioEmMemoria()
    const quebrado: RepositorioGeracao = {
      ...repo,
      inserirSeNaoExistir: async () => {
        throw new Error('conexão recusada')
      },
    }
    const resultado = await gerarContas([recorrencia()], '2026-12-24', quebrado)
    expect(resultado.totalGeradas).toBe(0)
    expect(resultado.erros[0]?.erro).toBe('conexão recusada')
  })
})

describe('copia os dados da recorrência para a conta', () => {
  it('descrição, valor, categoria e observação', async () => {
    const { repo, contas } = repositorioEmMemoria()
    await gerarContas(
      [recorrencia({ idCategoria: 7, observacao: 'Contrato 12 meses', dataInicio: '2026-12-01' })],
      '2026-12-24',
      repo,
    )
    expect(contas[0]).toMatchObject({
      idRecorrencia: 1,
      idCategoria: 7,
      descricao: 'Aluguel',
      valor: 2800,
      observacao: 'Contrato 12 meses',
      dataVencimento: '2026-12-10',
    })
  })
})
