/**
 * Orçamentos e pedidos no MySQL real: conversão (inclusive simultânea),
 * baixa e devolução de estoque, parcelas como contas a receber e a disputa
 * pela última unidade. Roda com TEST_DB=1 (ver recorrencias.mysql.test.ts).
 */
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const habilitado = process.env.TEST_DB === '1'
const PREFIXO = '[teste-integracao-ped]'

describe.skipIf(!habilitado)('orçamentos e pedidos no MySQL', () => {
  let pool: Pool
  let produtos: typeof import('../../src/modules/produtos/produtos.service.js')
  let pedidos: typeof import('../../src/modules/pedidos/pedidos.service.js')
  let orcamentos: typeof import('../../src/modules/orcamentos/orcamentos.service.js')
  let contas: typeof import('../../src/modules/contasReceber/contasReceber.service.js')
  let idCliente: number

  const limpar = async () => {
    const [clis] = await pool.query<RowDataPacket[]>('SELECT id FROM clientes WHERE nome LIKE ?', [`${PREFIXO}%`])
    const ids = clis.map(c => c.id as number)
    if (ids.length) {
      await pool.query('DELETE FROM contasReceber WHERE idCliente IN (?)', [ids])
      await pool.query('DELETE m FROM movimentacoesEstoque m JOIN pedidos p ON p.id = m.idPedido WHERE p.idCliente IN (?)', [ids])
      await pool.query('DELETE FROM pedidos WHERE idCliente IN (?)', [ids])
      await pool.query('DELETE FROM orcamentos WHERE idCliente IN (?)', [ids])
      await pool.query('DELETE FROM clientes WHERE id IN (?)', [ids])
    }
    await pool.query('DELETE FROM produtos WHERE nome LIKE ? AND idProdutoMaster IS NOT NULL', [`${PREFIXO}%`])
    await pool.query('DELETE FROM produtos WHERE nome LIKE ?', [`${PREFIXO}%`])
  }

  beforeAll(async () => {
    pool = (await import('../../src/config/db.js')).pool
    produtos = await import('../../src/modules/produtos/produtos.service.js')
    pedidos = await import('../../src/modules/pedidos/pedidos.service.js')
    orcamentos = await import('../../src/modules/orcamentos/orcamentos.service.js')
    contas = await import('../../src/modules/contasReceber/contasReceber.service.js')
    await limpar()
    const [r] = await pool.query<ResultSetHeader>(
      `INSERT INTO clientes (tipo, nome, status) VALUES ('fisica', ?, 'ativo')`, [`${PREFIXO} cliente`])
    idCliente = r.insertId
  })

  afterAll(async () => {
    await limpar()
    await pool?.end()
  })

  let seq = 0
  const novoProduto = (extra: Record<string, unknown> = {}) => produtos.criar({
    nome: `${PREFIXO} produto ${++seq}`, codigo: null, descricao: null, nomeCientifico: null, idCategoria: null,
    idProdutoMaster: null, unidadeMedida: 'UN', precoCusto: 0, precoVenda: 10, controlaEstoque: true,
    quantidadeMin: 0, quantidadeMax: null, status: 'ativo', quantidadeInicial: 0, ...extra,
  })

  const estoque = async (id: number) => {
    const [[p]] = await pool.query<RowDataPacket[]>('SELECT quantidade FROM produtos WHERE id = ?', [id])
    const [[m]] = await pool.query<RowDataPacket[]>(
      'SELECT COALESCE(SUM(quantidade), 0) AS soma FROM movimentacoesEstoque WHERE idProduto = ?', [id])
    expect(Number(p!.quantidade)).toBe(Number(m!.soma)) // saldo = soma das movimentações
    return Number(p!.quantidade)
  }

  const hoje = () => pedidos.hoje()
  const aVista = (receberAgora = false) => ({ forma: 'pix' as const, vencimentos: [hoje()], receberAgora, observacao: null })

  const novoPedido = (itens: { idProduto: number; quantidade: number }[], extra: Record<string, unknown> = {}) =>
    pedidos.criar({
      idCliente, descontoTipo: 'valor', descontoValor: 0, observacao: null,
      itens: itens.map(i => ({ ...i, observacao: null })),
      pagamento: aVista(), ...extra,
    } as Parameters<typeof pedidos.criar>[0])

  const novoOrcamento = (itens: { idProduto: number; quantidade: number }[], extra: Record<string, unknown> = {}) =>
    orcamentos.criar({
      idCliente, status: 'aprovado', descontoTipo: 'valor', descontoValor: 0, validade: null,
      formaPagamento: null, numeroParcelas: null, observacao: null,
      itens: itens.map(i => ({ ...i, observacao: null })), ...extra,
    } as Parameters<typeof orcamentos.criar>[0])

  it('pedido baixa o estoque, grava preço do cadastro e cria a parcela à vista', async () => {
    const planta = await novoProduto({ quantidadeInicial: 10, precoVenda: 79.9 })
    const servico = await novoProduto({ controlaEstoque: false, precoVenda: 85 })
    const p = await novoPedido([{ idProduto: planta.id, quantidade: 3 }, { idProduto: servico.id, quantidade: 2 }])

    expect(p).toMatchObject({ subtotal: 409.7, desconto: 0, total: 409.7, status: 'aguardandoPagamento', statusPagamento: 'pendente' })
    expect(p.itens.map(i => i.precoUnitario)).toEqual([79.9, 85])
    expect(await estoque(planta.id)).toBe(7)
    const [movs] = await pool.query<RowDataPacket[]>('SELECT idProduto, tipo, quantidade FROM movimentacoesEstoque WHERE idPedido = ?', [p.id])
    expect(movs).toEqual([{ idProduto: planta.id, tipo: 'saida', quantidade: -3 }]) // serviço não movimenta
    expect(p.parcelas).toHaveLength(1)
    expect(p.parcelas[0]).toMatchObject({ valor: 409.7, descricao: `Pedido #${p.id} - Pagamento à vista` })
  })

  it('parcelas somam exatamente o total (resto na última) e são contas a receber do cliente', async () => {
    const prod = await novoProduto({ quantidadeInicial: 5, precoVenda: 33.34 })
    const p = await novoPedido([{ idProduto: prod.id, quantidade: 3 }], {
      descontoTipo: 'percentual', descontoValor: 10,
      pagamento: { forma: 'boleto', vencimentos: ['2030-01-10', '2030-02-10', '2030-03-10'], receberAgora: false, observacao: null },
    })
    // 100,02 - 10% (10,00) = 90,02 → 30,00 + 30,00 + 30,02
    expect(p).toMatchObject({ subtotal: 100.02, desconto: 10, total: 90.02 })
    expect(p.parcelas.map(x => x.valor)).toEqual([30, 30, 30.02])
    const [linhas] = await pool.query<RowDataPacket[]>(
      'SELECT SUM(valor) AS soma, COUNT(DISTINCT idCliente) AS clientes, MIN(idCliente) AS idCliente FROM contasReceber WHERE idPedido = ?', [p.id])
    expect(linhas[0]).toMatchObject({ soma: 90.02, clientes: 1, idCliente })
  })

  it('à vista com receberAgora nasce recebido e o pedido aparece como atendido/pago', async () => {
    const prod = await novoProduto({ quantidadeInicial: 2 })
    const p = await novoPedido([{ idProduto: prod.id, quantidade: 1 }], { pagamento: aVista(true) })
    expect(p).toMatchObject({ status: 'atendido', statusGravado: 'aguardandoPagamento', statusPagamento: 'pago', totalRecebido: 10 })
    // Atendido por pagamento: trocar a situação não teria efeito, então é recusado
    await expect(pedidos.atualizarStatus(p.id, 'emAberto')).rejects.toThrow(/estorne um recebimento/i)
    // Estornar o recebimento volta o pedido para aguardando
    const conta = await contas.buscarPorId(p.parcelas[0]!.id)
    await contas.estornar(conta.id, (conta.recebimentos[0] as { id: number }).id)
    expect(await pedidos.buscarPorId(p.id)).toMatchObject({ status: 'aguardandoPagamento', statusPagamento: 'pendente' })
  })

  it('receber todas as parcelas marca o pedido como atendido', async () => {
    const prod = await novoProduto({ quantidadeInicial: 2, precoVenda: 50 })
    const p = await novoPedido([{ idProduto: prod.id, quantidade: 1 }], {
      pagamento: { forma: 'pix', vencimentos: ['2030-01-10', '2030-02-10'], receberAgora: false, observacao: null },
    })
    await contas.receber(p.parcelas[0]!.id, { forma: 'pix' })
    expect(await pedidos.buscarPorId(p.id)).toMatchObject({ status: 'aguardandoPagamento', statusPagamento: 'parcial' })
    await contas.receber(p.parcelas[1]!.id, { forma: 'pix' })
    expect(await pedidos.buscarPorId(p.id)).toMatchObject({ status: 'atendido', statusPagamento: 'pago' })
  })

  it('parcela de pedido não pode ser cancelada nem ter o valor alterado pelas contas a receber', async () => {
    const prod = await novoProduto({ quantidadeInicial: 1 })
    const p = await novoPedido([{ idProduto: prod.id, quantidade: 1 }])
    const idConta = p.parcelas[0]!.id
    await expect(contas.cancelar(idConta)).rejects.toThrow(/cancele o pedido/)
    await expect(contas.atualizar(idConta, { valor: 1 })).rejects.toThrow(/parcela do pedido/)
    expect((await contas.atualizar(idConta, { dataVencimento: '2030-05-05' }) as { dataVencimento?: string }).dataVencimento).toBe('2030-05-05')
  })

  it('pedido acima do saldo é recusado sem gravar nada', async () => {
    const prod = await novoProduto({ quantidadeInicial: 2 })
    const [[antes]] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM pedidos')
    await expect(novoPedido([{ idProduto: prod.id, quantidade: 3 }])).rejects.toThrow(/maior que o saldo/)
    const [[depois]] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM pedidos')
    expect(depois!.n).toBe(antes!.n)
    expect(await estoque(prod.id)).toBe(2)
  })

  it('produto pai (com variações) e produto inativo não podem ser vendidos', async () => {
    const pai = await novoProduto()
    await novoProduto({ idProdutoMaster: pai.id, quantidadeInicial: 3 })
    await expect(novoPedido([{ idProduto: pai.id, quantidade: 1 }])).rejects.toThrow(/variações/)
    const inativo = await novoProduto({ quantidadeInicial: 3, status: 'inativo' })
    await expect(novoPedido([{ idProduto: inativo.id, quantidade: 1 }])).rejects.toThrow(/inativo/)
  })

  it('cancelar devolve o estoque e cancela as parcelas; cancelar de novo não devolve outra vez', async () => {
    const prod = await novoProduto({ quantidadeInicial: 10 })
    const p = await novoPedido([{ idProduto: prod.id, quantidade: 4 }, { idProduto: prod.id, quantidade: 1.5 }])
    expect(await estoque(prod.id)).toBe(4.5)

    const c = await pedidos.cancelar(p.id)
    expect(c).toMatchObject({ status: 'cancelado', statusPagamento: 'cancelado' })
    expect(c.parcelas.every(x => x.status === 'cancelado')).toBe(true)
    expect(await estoque(prod.id)).toBe(10)
    const [[mov]] = await pool.query<RowDataPacket[]>(
      `SELECT tipo, quantidade, motivo FROM movimentacoesEstoque WHERE idPedido = ? ORDER BY id DESC LIMIT 1`, [p.id])
    expect(mov).toEqual({ tipo: 'entrada', quantidade: 5.5, motivo: `Cancelamento do pedido #${p.id}` })

    await expect(pedidos.cancelar(p.id)).rejects.toThrow(/já está cancelado/)
    const r = await Promise.allSettled([pedidos.cancelar(p.id), pedidos.cancelar(p.id)])
    expect(r.every(x => x.status === 'rejected')).toBe(true)
    expect(await estoque(prod.id)).toBe(10)
    await expect(pedidos.atualizarStatus(p.id, 'atendido')).rejects.toThrow(/cancelado/)
  })

  it('cancelamentos simultâneos: só um devolve o estoque', async () => {
    const prod = await novoProduto({ quantidadeInicial: 5 })
    const p = await novoPedido([{ idProduto: prod.id, quantidade: 5 }])
    const r = await Promise.allSettled([pedidos.cancelar(p.id), pedidos.cancelar(p.id), pedidos.cancelar(p.id)])
    expect(r.filter(x => x.status === 'fulfilled')).toHaveLength(1)
    expect(await estoque(prod.id)).toBe(5)
  })

  it('cancelar é recusado se alguma parcela tem recebimento', async () => {
    const prod = await novoProduto({ quantidadeInicial: 3, precoVenda: 100 })
    const p = await novoPedido([{ idProduto: prod.id, quantidade: 1 }], {
      pagamento: { forma: 'pix', vencimentos: ['2030-01-10', '2030-02-10'], receberAgora: false, observacao: null },
    })
    await contas.receber(p.parcelas[1]!.id, { forma: 'pix', valor: 10 })
    await expect(pedidos.cancelar(p.id)).rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(/estorne os recebimentos antes/) })
    expect(await estoque(prod.id)).toBe(2)
    expect((await pedidos.buscarPorId(p.id)).statusGravado).toBe('aguardandoPagamento')
  })

  it('última unidade disputada por pedidos simultâneos: exatamente um consegue', async () => {
    const prod = await novoProduto({ quantidadeInicial: 1 })
    const outro = await novoProduto({ quantidadeInicial: 10 })
    const r = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => novoPedido(
      // ordens de itens diferentes não podem causar deadlock
      i % 2 ? [{ idProduto: prod.id, quantidade: 1 }, { idProduto: outro.id, quantidade: 1 }]
        : [{ idProduto: outro.id, quantidade: 1 }, { idProduto: prod.id, quantidade: 1 }],
    )))
    expect(r.filter(x => x.status === 'fulfilled')).toHaveLength(1)
    for (const x of r) if (x.status === 'rejected') expect(String(x.reason)).toMatch(/maior que o saldo/)
    expect(await estoque(prod.id)).toBe(0)
    expect(await estoque(outro.id)).toBe(9)
  })

  it('converte o orçamento com o preço atual, marca convertido e bloqueia edição', async () => {
    const prod = await novoProduto({ quantidadeInicial: 10, precoVenda: 20 })
    const o = await novoOrcamento([{ idProduto: prod.id, quantidade: 2 }], { descontoTipo: 'percentual', descontoValor: 50 })
    expect(o).toMatchObject({ status: 'aprovado', subtotal: 40, desconto: 20, total: 20 })

    await produtos.atualizar(prod.id, { precoVenda: 25 }) // preço mudou depois do orçamento
    const p = await orcamentos.converter(o.id, { pagamento: aVista(), observacao: null })
    expect(p).toMatchObject({ idOrcamento: o.id, subtotal: 50, desconto: 25, total: 25 })
    expect(await estoque(prod.id)).toBe(8)

    const convertido = await orcamentos.buscarPorId(o.id)
    expect(convertido).toMatchObject({ status: 'convertido', idPedido: p.id })
    await expect(orcamentos.atualizarStatus(o.id, 'rascunho')).rejects.toThrow(/convertido/)
    await expect(orcamentos.excluir(o.id)).rejects.toThrow(/convertido/)
    await expect(orcamentos.atualizar(o.id, {
      idCliente, descontoTipo: 'valor', descontoValor: 0, itens: [{ idProduto: prod.id, quantidade: 1, observacao: null }],
    } as Parameters<typeof orcamentos.atualizar>[1])).rejects.toThrow(/convertido/)
    await expect(orcamentos.converter(o.id, { pagamento: aVista(), observacao: null }))
      .rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/já foi convertido/) })
    expect(await estoque(prod.id)).toBe(8)
  })

  it('conversões simultâneas do mesmo orçamento geram um único pedido', async () => {
    const prod = await novoProduto({ quantidadeInicial: 10 })
    const o = await novoOrcamento([{ idProduto: prod.id, quantidade: 1 }])
    const r = await Promise.allSettled(Array.from({ length: 5 }, () => orcamentos.converter(o.id, { pagamento: aVista(), observacao: null })))
    expect(r.filter(x => x.status === 'fulfilled')).toHaveLength(1)
    const [[c]] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM pedidos WHERE idOrcamento = ?', [o.id])
    expect(c!.n).toBe(1)
    expect(await estoque(prod.id)).toBe(9)
  })

  it('o banco recusa um segundo pedido para o mesmo orçamento (UNIQUE)', async () => {
    const prod = await novoProduto({ quantidadeInicial: 10 })
    const o = await novoOrcamento([{ idProduto: prod.id, quantidade: 1 }])
    const p = await orcamentos.converter(o.id, { pagamento: aVista(), observacao: null })
    await expect(pool.query(
      `INSERT INTO pedidos (idCliente, idOrcamento, data, subtotal, desconto, total) VALUES (?, ?, CURDATE(), 1, 0, 1)`,
      [idCliente, o.id],
    )).rejects.toMatchObject({ code: 'ER_DUP_ENTRY' })
    expect(p.idOrcamento).toBe(o.id)
  })

  it('conversão sem estoque falha inteira: orçamento continua editável', async () => {
    const prod = await novoProduto({ quantidadeInicial: 1 })
    const o = await novoOrcamento([{ idProduto: prod.id, quantidade: 2 }])
    await expect(orcamentos.converter(o.id, { pagamento: aVista(), observacao: null })).rejects.toThrow(/maior que o saldo/)
    expect(await orcamentos.buscarPorId(o.id)).toMatchObject({ status: 'aprovado', idPedido: null })
    expect(await estoque(prod.id)).toBe(1)
  })

  it('orçamento recusado não converte; vencido é calculado pela validade', async () => {
    const prod = await novoProduto({ quantidadeInicial: 1 })
    const o = await novoOrcamento([{ idProduto: prod.id, quantidade: 1 }], { data: '2020-01-01', validade: '2020-01-31' })
    expect(o.vencido).toBe(true)
    const { dados } = await orcamentos.listar({ status: 'vencido', idCliente })
    expect(dados.map(d => d.id)).toContain(o.id)
    // A listagem também devolve booleano (0/1 viraria um "0" na tela)
    expect(dados.find(d => d.id === o.id)!.vencido).toBe(true)
    await orcamentos.atualizarStatus(o.id, 'cancelado')
    expect((await orcamentos.buscarPorId(o.id)).vencido).toBe(false)
    const todos = await orcamentos.listar({ idCliente })
    todos.dados.forEach(d => expect(typeof d.vencido).toBe('boolean'))
    await expect(orcamentos.converter(o.id, { pagamento: aVista(), observacao: null })).rejects.toThrow(/não pode ser convertido/)
  })
})
