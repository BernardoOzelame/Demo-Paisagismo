import { describe, expect, it } from 'vitest'
import {
  diasEntre,
  regraContasPagar,
  regraContasReceber,
  regraEstoqueBaixo,
  somarDias,
  type ProdutoLinha,
} from '../../src/modules/notificacoes/regras'

const HOJE = '2026-03-10'
const conta = (id: number, dataVencimento: string) => ({ id, descricao: `Conta ${id}`, valor: 150, dataVencimento, categoriaNome: 'Energia' })

describe('datas', () => {
  it('conta dias entre datas, atravessando mês e ano', () => {
    expect(diasEntre('2026-02-27', '2026-03-02')).toBe(3)
    expect(diasEntre('2026-12-31', '2027-01-01')).toBe(1)
    expect(diasEntre('2026-03-10', '2026-03-09')).toBe(-1)
    expect(somarDias('2026-12-30', 3)).toBe('2027-01-02')
  })
})

describe('regraContasPagar', () => {
  it('vencendo hoje é crítico, com chave do estágio "hoje"', () => {
    const [n] = regraContasPagar([conta(1, '2026-03-10')], HOJE)
    expect(n).toMatchObject({
      chave: 'contaPagar:1:hoje', tipo: 'contaPagarVencendo', severidade: 'critico',
      titulo: 'Conta a pagar vence hoje: Conta 1', link: '/contas-pagar/1', entidade: 'contasPagar', idEntidade: 1,
    })
    expect(n!.mensagem).toContain('150,00')
    expect(n!.mensagem).toContain('Energia')
  })

  it('amanhã e em 3 dias são alerta no estágio d3; em 4 dias não gera nada', () => {
    const r = regraContasPagar([conta(1, '2026-03-11'), conta(2, '2026-03-13'), conta(3, '2026-03-14')], HOJE)
    expect(r.map(n => n.chave)).toEqual(['contaPagar:1:d3', 'contaPagar:2:d3'])
    expect(r[0]!.titulo).toBe('Conta a pagar vence amanhã: Conta 1')
    expect(r[1]!.titulo).toBe('Conta a pagar vence em 3 dias: Conta 2')
    expect(r.every(n => n.severidade === 'alerta')).toBe(true)
  })

  it('vencida vira contaPagarAtrasada crítica com os dias de atraso', () => {
    const r = regraContasPagar([conta(1, '2026-03-09'), conta(2, '2026-03-01')], HOJE)
    expect(r[0]).toMatchObject({ chave: 'contaPagar:1:vencida', tipo: 'contaPagarAtrasada', severidade: 'critico' })
    expect(r[0]!.mensagem).toContain('vencida há 1 dia')
    expect(r[1]!.mensagem).toContain('vencida há 9 dias')
  })

  it('a chave muda de estágio, mas não com o passar dos dias dentro dele', () => {
    const c = conta(7, '2026-03-13')
    expect(regraContasPagar([c], '2026-03-10')[0]!.chave).toBe('contaPagar:7:d3')
    expect(regraContasPagar([c], '2026-03-11')[0]!.chave).toBe('contaPagar:7:d3')
    expect(regraContasPagar([c], '2026-03-13')[0]!.chave).toBe('contaPagar:7:hoje')
    expect(regraContasPagar([c], '2026-03-14')[0]!.chave).toBe('contaPagar:7:vencida')
  })

  it('trunca títulos longos', () => {
    const [n] = regraContasPagar([{ ...conta(1, HOJE), descricao: 'x'.repeat(400) }], HOJE)
    expect(n!.titulo.length).toBe(180)
    expect(n!.titulo.endsWith('…')).toBe(true)
  })
})

describe('regraContasReceber', () => {
  const receber = (extra: Partial<Parameters<typeof regraContasReceber>[0][number]> = {}) => ({
    id: 5, descricao: 'Projeto do jardim', valor: 1000, valorRecebido: 0, dataVencimento: '2026-03-09', clienteNome: 'Cliente Demo', ...extra,
  })

  it('vencendo hoje ainda não está atrasada', () => {
    expect(regraContasReceber([receber({ dataVencimento: HOJE })], HOJE)).toEqual([])
  })

  it('atrasada mostra o saldo em aberto e o cliente', () => {
    const [n] = regraContasReceber([receber()], HOJE)
    expect(n).toMatchObject({
      chave: 'contaReceber:5:atraso:f7', tipo: 'contaReceberAtrasada', severidade: 'alerta',
      link: '/contas-receber/5', titulo: 'Recebimento em atraso: Projeto do jardim',
    })
    expect(n!.mensagem).toMatch(/Saldo em aberto R\$\s1\.000,00 · Cliente Demo · 1 dia de atraso/)
  })

  it('parcial mostra só o saldo restante, com o total de referência', () => {
    const [n] = regraContasReceber([receber({ valorRecebido: 400.1 })], HOJE)
    expect(n!.mensagem).toMatch(/Saldo em aberto R\$\s599,90 de R\$\s1\.000,00/)
  })

  it('faixas de atraso: até 7 alerta, depois crítico', () => {
    const r = regraContasReceber([
      receber({ id: 1, dataVencimento: '2026-03-03' }), // 7 dias
      receber({ id: 2, dataVencimento: '2026-03-02' }), // 8 dias
      receber({ id: 3, dataVencimento: '2026-01-01' }), // > 30
    ], HOJE)
    expect(r.map(n => [n.chave, n.severidade])).toEqual([
      ['contaReceber:1:atraso:f7', 'alerta'],
      ['contaReceber:2:atraso:f30', 'critico'],
      ['contaReceber:3:atraso:f30plus', 'critico'],
    ])
  })

  it('sem saldo em aberto não gera aviso', () => {
    expect(regraContasReceber([receber({ valorRecebido: 1000 })], HOJE)).toEqual([])
  })
})

describe('regraEstoqueBaixo', () => {
  const produto = (extra: Partial<ProdutoLinha> = {}): ProdutoLinha => ({
    id: 9, nome: 'Lavanda', codigo: 'MUD-003', unidadeMedida: 'UN', quantidade: 5, quantidadeMin: 10,
    controlaEstoque: 1, status: 'ativo', idProdutoMaster: null, filhosCount: 0, ...extra,
  })

  it('abaixo do mínimo é estoque baixo (alerta)', () => {
    const [n] = regraEstoqueBaixo([produto()])
    expect(n).toMatchObject({
      chave: 'produto:9:estoque:critico', tipo: 'estoqueBaixo', severidade: 'alerta',
      titulo: 'Estoque baixo: Lavanda', link: '/produtos/9', entidade: 'produtos', idEntidade: 9,
      mensagem: 'Saldo 5 UN · Mínimo 10 UN · Cód. MUD-003',
    })
  })

  it('exatamente no mínimo está ok (mesma regra da tela de produtos)', () => {
    expect(regraEstoqueBaixo([produto({ quantidade: 10 })])).toEqual([])
  })

  it('zerado é crítico, mesmo sem mínimo configurado', () => {
    const r = regraEstoqueBaixo([produto({ quantidade: 0 }), produto({ id: 10, quantidade: 0, quantidadeMin: 0 })])
    expect(r.map(n => [n.chave, n.severidade])).toEqual([
      ['produto:9:estoque:zerado', 'critico'],
      ['produto:10:estoque:zerado', 'critico'],
    ])
    expect(r[0]!.titulo).toBe('Estoque zerado: Lavanda')
  })

  it('frações usam vírgula', () => {
    const [n] = regraEstoqueBaixo([produto({ quantidade: 12.5, quantidadeMin: 25, unidadeMedida: 'KG', codigo: null })])
    expect(n!.mensagem).toBe('Saldo 12,5 KG · Mínimo 25 KG')
  })

  it('produto que não controla estoque, inativo ou pai com variações não gera aviso', () => {
    expect(regraEstoqueBaixo([
      produto({ controlaEstoque: 0, quantidade: 0 }),
      produto({ controlaEstoque: false, quantidade: 0 }),
      produto({ status: 'inativo', quantidade: 0 }),
      produto({ filhosCount: 3, quantidade: 0 }),
    ])).toEqual([])
  })

  it('variação gera aviso próprio, com link para o produto pai', () => {
    const [n] = regraEstoqueBaixo([produto({ id: 21, nome: 'Vaso G', idProdutoMaster: 20, quantidade: 2, quantidadeMin: 3 })])
    expect(n).toMatchObject({ chave: 'produto:21:estoque:critico', idEntidade: 21, link: '/produtos/20' })
  })
})
