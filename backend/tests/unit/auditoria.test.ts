import { describe, expect, it } from 'vitest'
import { resolverEvento } from '../../src/modules/auditoria/rotas'
import { diff, filtrarCampos, limitarJson, limparExtras, MAX_TEXTO, truncar } from '../../src/modules/auditoria/sanitizacao'

describe('auditoria: lista branca', () => {
  it('guarda só campos permitidos e nunca senha/hash/token', () => {
    const r = filtrarCampos('usuario', { id: 1, nome: 'Ana', email: 'ana@example.com', senha: '$2a$10$hash', token: 'x', status: 'ativo' })
    expect(r).toEqual({ nome: 'Ana', email: 'ana@example.com', status: 'ativo' })
  })

  it('entidade desconhecida não grava nada', () => {
    expect(filtrarCampos('outra', { nome: 'x' })).toBeNull()
  })

  it('descarta binários e objetos aninhados', () => {
    const r = filtrarCampos('produto', { nome: 'Vaso', descricao: Buffer.from('abc'), codigo: { a: 1 } })
    expect(r).toEqual({ nome: 'Vaso' })
  })
})

describe('auditoria: truncamento', () => {
  it('trunca strings longas', () => {
    const longo = 'a'.repeat(2000)
    expect(truncar(longo)).toHaveLength(MAX_TEXTO)
    expect(filtrarCampos('cliente', { observacao: longo })!.observacao).toHaveLength(MAX_TEXTO)
    expect(truncar('curto')).toBe('curto')
  })

  it('extras: só escalares, sem chaves sensíveis, truncados', () => {
    expect(limparExtras({ email: 'x'.repeat(300), senha: '123', obj: { a: 1 }, idGerado: 5 }))
      .toEqual({ email: expect.stringMatching(/^x{199}…$/), idGerado: 5 })
  })

  it('JSON acima do teto vira resumo com nomes dos campos', () => {
    const grande = { antes: { a: 'x'.repeat(400) }, depois: { a: 'y'.repeat(400), b: 1 } }
    expect(limitarJson(grande, 100)).toEqual({ truncado: true, tamanhoOriginal: JSON.stringify(grande).length, campos: ['a', 'b'] })
    expect(limitarJson(grande)).toBe(grande)
    expect(limitarJson({})).toBeNull()
  })
})

describe('auditoria: diff', () => {
  it('só campos alterados', () => {
    expect(diff({ nome: 'A', valor: 10, status: 'ativo' }, { nome: 'B', valor: 10, status: 'ativo' }))
      .toEqual({ antes: { nome: 'A' }, depois: { nome: 'B' } })
  })

  it('número e string decimal equivalentes não contam como mudança', () => {
    expect(diff({ valor: 10 }, { valor: '10.00' })).toBeNull()
    expect(diff({ valor: null }, { valor: 0 })).toEqual({ antes: { valor: null }, depois: { valor: 0 } })
  })

  it('criação e exclusão física', () => {
    expect(diff(null, { nome: 'A' })).toEqual({ antes: {}, depois: { nome: 'A' } })
    expect(diff({ nome: 'A' }, null)).toEqual({ antes: { nome: 'A' }, depois: {} })
    expect(diff(null, null)).toBeNull()
  })
})

describe('auditoria: rotas', () => {
  it('GET nunca gera evento', () => {
    expect(resolverEvento('GET', 'clientes', '/1')).toBeNull()
  })

  it('mapeia ações de registro e de coleção', () => {
    expect(resolverEvento('POST', 'clientes', '/')).toMatchObject({ acao: 'CRIAR', entidade: 'cliente', idEntidade: null })
    expect(resolverEvento('PUT', 'clientes', '/7')).toMatchObject({ acao: 'ATUALIZAR', idEntidade: 7, comInstantaneo: true })
    expect(resolverEvento('DELETE', 'contas-receber', '/3/recebimentos/9'))
      .toMatchObject({ acao: 'ESTORNO_RECEBIMENTO', entidade: 'contaReceber', idEntidade: 3, idSubRegistro: 9 })
    expect(resolverEvento('POST', 'orcamentos', '/2/converter')).toMatchObject({ acao: 'ORCAMENTO_PARA_PEDIDO' })
    expect(resolverEvento('POST', 'produtos', '/4/estoque/movimentacoes')).toMatchObject({ acao: 'MOVIMENTACAO_ESTOQUE' })
    expect(resolverEvento('PATCH', 'contas-pagar', '/1/quitar')).toMatchObject({ acao: 'QUITAR' })
    expect(resolverEvento('POST', 'produtos', '/importar')).toMatchObject({ acao: 'IMPORTAR', idEntidade: null })
  })

  it('recurso ou caminho desconhecido não é auditado', () => {
    expect(resolverEvento('POST', 'notificacoes', '/reavaliar')).toBeNull()
    expect(resolverEvento('POST', 'clientes', '/1/qualquer-coisa')).toBeNull()
    expect(resolverEvento('PUT', 'clientes', '/abc')).toBeNull()
  })
})
