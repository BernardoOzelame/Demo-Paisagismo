import { describe, expect, it } from 'vitest'
import { resumirFinanceiro, type ContaDoProjeto } from '../../src/modules/projetos/financeiro'
import { planejarStatus, transicoesPermitidas, validarDatas } from '../../src/modules/projetos/status'

const HOJE = '2026-06-15'
const semDatas = { dataInicio: null, dataPrevistaFim: null, dataFim: null }

describe('planejarStatus', () => {
  it('iniciar sem data de início preenche hoje', () => {
    expect(planejarStatus('aFazer', 'emAndamento', semDatas, HOJE)).toEqual({
      status: 'emAndamento', dataInicio: HOJE, dataFim: null,
    })
  })

  it('iniciar mantém a data de início já informada', () => {
    const plano = planejarStatus('aFazer', 'emAndamento', { ...semDatas, dataInicio: '2026-06-01' }, HOJE)
    expect(plano.dataInicio).toBe('2026-06-01')
  })

  it('concluir grava a data de fim (e o início, se vazio)', () => {
    expect(planejarStatus('emAndamento', 'concluido', { ...semDatas, dataInicio: '2026-05-01' }, HOJE))
      .toEqual({ status: 'concluido', dataInicio: '2026-05-01', dataFim: HOJE })
    expect(planejarStatus('emAndamento', 'concluido', semDatas, HOJE).dataInicio).toBe(HOJE)
  })

  it('concluir com início no futuro traz o início para hoje (fim nunca antes do início)', () => {
    const plano = planejarStatus('emAndamento', 'concluido', { ...semDatas, dataInicio: '2026-07-01' }, HOJE)
    expect(plano).toMatchObject({ dataInicio: HOJE, dataFim: HOJE })
  })

  it('reabrir um concluído limpa a data de fim', () => {
    const plano = planejarStatus('concluido', 'emAndamento', { dataInicio: '2026-05-01', dataPrevistaFim: null, dataFim: '2026-06-10' }, HOJE)
    expect(plano).toEqual({ status: 'emAndamento', dataInicio: '2026-05-01', dataFim: null })
  })

  it('reabrir um cancelado vai para em andamento', () => {
    expect(planejarStatus('cancelado', 'emAndamento', semDatas, HOJE).status).toBe('emAndamento')
  })

  it('recusa sair de concluído/cancelado para outro status que não em andamento', () => {
    expect(() => planejarStatus('concluido', 'aFazer', semDatas, HOJE)).toThrow(/Não é possível/)
    expect(() => planejarStatus('concluido', 'cancelado', semDatas, HOJE)).toThrow(/Não é possível/)
    expect(() => planejarStatus('cancelado', 'concluido', semDatas, HOJE)).toThrow(/Não é possível/)
    expect(() => planejarStatus('cancelado', 'aFazer', semDatas, HOJE)).toThrow(/Não é possível/)
  })

  it('recusa concluir sem ter iniciado e trocar para o mesmo status', () => {
    expect(() => planejarStatus('aFazer', 'concluido', semDatas, HOJE)).toThrow(/Não é possível/)
    expect(() => planejarStatus('aFazer', 'aFazer', semDatas, HOJE)).toThrow(/já está/)
  })

  it('transicoesPermitidas expõe a tabela para o front-end', () => {
    expect(transicoesPermitidas('aFazer')).toEqual(['emAndamento', 'cancelado'])
    expect(transicoesPermitidas('concluido')).toEqual(['emAndamento'])
  })
})

describe('validarDatas', () => {
  it('aceita previsão igual ou posterior ao início e datas ausentes', () => {
    expect(() => validarDatas({ dataInicio: '2026-01-01', dataPrevistaFim: '2026-01-01' })).not.toThrow()
    expect(() => validarDatas({ dataInicio: null, dataPrevistaFim: '2026-01-01' })).not.toThrow()
  })
  it('recusa previsão anterior ao início', () => {
    expect(() => validarDatas({ dataInicio: '2026-01-02', dataPrevistaFim: '2026-01-01' })).toThrow(/anterior/)
  })
})

describe('resumirFinanceiro', () => {
  const conta = (valor: number, valorRecebido: number, dataVencimento: string, statusGravado: ContaDoProjeto['statusGravado']): ContaDoProjeto =>
    ({ valor, valorRecebido, dataVencimento, statusGravado })

  it('conta o que entrou de parciais e o saldo em aberto; ignora canceladas', () => {
    const r = resumirFinanceiro([
      conta(1000, 1000, '2026-06-01', 'recebido'),
      conta(500, 200, '2026-06-10', 'parcial'), // atrasada: 300 em aberto
      conta(300, 0, '2026-06-20', 'pendente'), // a vencer
      conta(999, 0, '2026-06-01', 'cancelado'),
    ], HOJE)
    expect(r).toEqual({ total: 1800, recebido: 1200, aReceber: 600, atrasado: 300 })
  })

  it('vencimento hoje ainda não é atraso', () => {
    expect(resumirFinanceiro([conta(100, 0, HOJE, 'pendente')], HOJE).atrasado).toBe(0)
  })

  it('soma em centavos sem erro de ponto flutuante', () => {
    const r = resumirFinanceiro([conta(0.1, 0, HOJE, 'pendente'), conta(0.2, 0, HOJE, 'pendente')], HOJE)
    expect(r.aReceber).toBe(0.3)
  })

  it('sem contas, tudo zero', () => {
    expect(resumirFinanceiro([], HOJE)).toEqual({ total: 0, recebido: 0, aReceber: 0, atrasado: 0 })
  })
})

describe('projetoCriarSchema', () => {
  it('descarta status/dataFim/id do corpo, normaliza UF, vazios e IDs repetidos', async () => {
    const { projetoCriarSchema } = await import('../../src/modules/projetos/projetos.schemas.js')
    const { validar } = await import('../../src/utils/validacao.js')
    const r = validar(projetoCriarSchema, {
      nome: ' Obra ', uf: 'sp', cep: '', orcamento: '', idClientes: [3, '3', 5],
      status: 'excluido', dataFim: '2026-01-01', id: 99,
    })
    expect(r).toEqual({ nome: 'Obra', uf: 'SP', cep: null, orcamento: null, idClientes: [3, 5] })
  })

  it('recusa sem nome e orçamento negativo', async () => {
    const { projetoCriarSchema } = await import('../../src/modules/projetos/projetos.schemas.js')
    const { validar } = await import('../../src/utils/validacao.js')
    expect(() => validar(projetoCriarSchema, { nome: '' })).toThrow(/Nome/)
    expect(() => validar(projetoCriarSchema, { nome: 'x', orcamento: -1 })).toThrow(/negativo/)
  })
})
