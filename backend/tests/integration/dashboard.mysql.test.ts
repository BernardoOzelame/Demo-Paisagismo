/**
 * Dashboard no MySQL real: os números são agregados no banco e cada card
 * bate com a listagem que o link dele abre.
 *
 * O banco de teste tem o seed, então os testes medem a DIFERENÇA antes e
 * depois de inserir dados controlados, com um "hoje" fixo no futuro.
 *
 * Roda com TEST_DB=1 (ver recorrencias.mysql.test.ts).
 */
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const habilitado = process.env.TEST_DB === '1'
const PREFIXO = '[teste-integracao-dash]'
// Fim de mês: a janela de 7 dias atravessa para abril
const HOJE = '2041-03-28'
const LIMITE = '2041-04-04'

describe.skipIf(!habilitado)('dashboard no MySQL', () => {
  let pool: Pool
  let svc: typeof import('../../src/modules/dashboard/dashboard.service.js')
  let idCliente: number

  const limpar = async () => {
    const [clis] = await pool.query<RowDataPacket[]>('SELECT id FROM clientes WHERE nome LIKE ?', [`${PREFIXO}%`])
    const ids = clis.map(c => c.id as number)
    await pool.query('DELETE FROM contasReceber WHERE descricao LIKE ?', [`${PREFIXO}%`])
    if (ids.length) {
      await pool.query('DELETE FROM contasReceber WHERE idCliente IN (?)', [ids])
      await pool.query('DELETE FROM pedidos WHERE idCliente IN (?)', [ids])
      await pool.query('DELETE FROM orcamentos WHERE idCliente IN (?)', [ids])
      await pool.query('DELETE FROM clientes WHERE id IN (?)', [ids])
    }
    await pool.query('DELETE FROM contasPagar WHERE descricao LIKE ?', [`${PREFIXO}%`])
    await pool.query('DELETE FROM projetos WHERE nome LIKE ?', [`${PREFIXO}%`])
    await pool.query('DELETE FROM produtos WHERE nome LIKE ? AND idProdutoMaster IS NOT NULL', [`${PREFIXO}%`])
    await pool.query('DELETE FROM produtos WHERE nome LIKE ?', [`${PREFIXO}%`])
  }

  beforeAll(async () => {
    pool = (await import('../../src/config/db.js')).pool
    svc = await import('../../src/modules/dashboard/dashboard.service.js')
    await limpar()
    const [r] = await pool.query<ResultSetHeader>(
      `INSERT INTO clientes (tipo, nome, status) VALUES ('fisica', ?, 'ativo')`, [`${PREFIXO} cliente`])
    idCliente = r.insertId
  })

  afterAll(async () => {
    await limpar()
    await pool?.end()
  })

  const contaReceber = (valor: number, valorRecebido: number, dataVencimento: string, status: string, extra = '') =>
    pool.query(
      `INSERT INTO contasReceber (descricao, valor, valorRecebido, dataVencimento, status, idCliente)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [`${PREFIXO} cr ${extra}`, valor, valorRecebido, dataVencimento, status, idCliente],
    )

  const contaPagar = (valor: number, dataVencimento: string, status: string) =>
    pool.query(
      `INSERT INTO contasPagar (descricao, valor, dataVencimento, status) VALUES (?, ?, ?, ?)`,
      [`${PREFIXO} cp`, valor, dataVencimento, status],
    )

  let seqProduto = 0
  const produto = async (campos: { quantidade: number; quantidadeMin?: number; controlaEstoque?: number; status?: string; idProdutoMaster?: number | null }) => {
    const [r] = await pool.query<ResultSetHeader>(
      `INSERT INTO produtos (nome, unidadeMedida, controlaEstoque, quantidade, quantidadeMin, status, idProdutoMaster)
       VALUES (?, 'UN', ?, ?, ?, ?, ?)`,
      [`${PREFIXO} produto ${++seqProduto}`, campos.controlaEstoque ?? 1, campos.quantidade, campos.quantidadeMin ?? 0,
        campos.status ?? 'ativo', campos.idProdutoMaster ?? null],
    )
    return r.insertId
  }

  const pedido = async (total: number, status: string) => {
    const [r] = await pool.query<ResultSetHeader>(
      `INSERT INTO pedidos (idCliente, data, status, subtotal, total) VALUES (?, ?, ?, ?, ?)`,
      [idCliente, HOJE, status, total, total],
    )
    return r.insertId
  }

  it('contas a receber: pendente e parcial pelo saldo, borda de 7 dias, sem recebidas/canceladas', async () => {
    const antes = (await svc.resumo(HOJE)).kpis.contasReceberAlerta

    await contaReceber(100, 0, '2041-03-18', 'pendente', 'vencida')         // conta: 10000
    await contaReceber(200, 50.25, '2041-03-31', 'parcial', 'parcial')      // conta pelo saldo: 14975
    await contaReceber(30, 0, LIMITE, 'pendente', 'borda')                  // hoje + 7: conta: 3000
    await contaReceber(90, 89.99, '2041-03-27', 'parcial', 'parcial-venc')  // vencida, saldo 1 centavo
    await contaReceber(40, 0, '2041-04-05', 'pendente', 'fora')             // hoje + 8: fora
    await contaReceber(70, 70, '2041-03-27', 'recebido', 'recebida')        // fora
    await contaReceber(80, 0, HOJE, 'cancelado', 'cancelada')               // fora

    const depois = (await svc.resumo(HOJE)).kpis.contasReceberAlerta
    expect(depois.quantidade - antes.quantidade).toBe(4)
    expect(depois.valorCentavos - antes.valorCentavos).toBe(10000 + 14975 + 3000 + 1)
    expect(depois.vencidas - antes.vencidas).toBe(2)
    expect(depois.valorVencidasCentavos - antes.valorVencidasCentavos).toBe(10001)
    expect(depois.filtro).toEqual({ status: 'emAberto', dataFim: LIMITE })
  })

  it('a lista de contas em alerta vem das mais atrasadas, pelo saldo, dentro da janela', async () => {
    const { listas } = await svc.resumo(HOJE)
    const datas = listas.contasReceberAlerta.map(c => String(c.dataVencimento))
    expect(datas).toEqual([...datas].sort())
    for (const c of listas.contasReceberAlerta) {
      expect(String(c.dataVencimento) <= LIMITE).toBe(true)
      expect(c.saldoCentavos).toBeGreaterThan(0)
      expect(Number.isInteger(c.saldoCentavos)).toBe(true)
      expect(c.status === 'atrasado').toBe(String(c.dataVencimento) < HOJE)
    }
  })

  it('contas a pagar: pendentes até hoje + 7, sem pagas/canceladas', async () => {
    const antes = (await svc.resumo(HOJE)).kpis.contasPagarAlerta
    await contaPagar(10.1, '2041-03-26', 'pendente') // vencida
    await contaPagar(20, LIMITE, 'pendente')         // borda
    await contaPagar(5, '2041-04-05', 'pendente')    // fora
    await contaPagar(7, HOJE, 'pago')                // fora
    await contaPagar(9, HOJE, 'cancelado')           // fora
    const depois = (await svc.resumo(HOJE)).kpis.contasPagarAlerta
    expect(depois.quantidade - antes.quantidade).toBe(2)
    expect(depois.valorCentavos - antes.valorCentavos).toBe(3010)
    expect(depois.vencidas - antes.vencidas).toBe(1)
    expect(depois.valorVencidasCentavos - antes.valorVencidasCentavos).toBe(1010)
  })

  it('estoque: zerados e críticos vendáveis e ativos; sem pai, inativo ou sem controle', async () => {
    const antes = (await svc.resumo(HOJE)).kpis.estoqueAtencao
    await produto({ quantidade: 0 })                              // zerado
    await produto({ quantidade: 2, quantidadeMin: 5 })            // crítico
    await produto({ quantidade: 0.001, quantidadeMin: 0.002 })    // crítico (milésimos)
    await produto({ quantidade: 5, quantidadeMin: 5 })            // ok (no mínimo)
    await produto({ quantidade: 0, status: 'inativo' })           // fora
    await produto({ quantidade: 0, controlaEstoque: 0 })          // serviço: fora
    const pai = await produto({ quantidade: 0 })                  // pai: fora
    await produto({ quantidade: 0, idProdutoMaster: pai })        // variação zerada: conta
    await produto({ quantidade: 10, quantidadeMin: 1, idProdutoMaster: pai }) // ok

    const r = await svc.resumo(HOJE)
    expect(r.kpis.estoqueAtencao.quantidade - antes.quantidade).toBe(4)
    expect(r.kpis.estoqueAtencao.zerados - antes.zerados).toBe(2)
    // zerados antes dos críticos
    const sit = r.listas.produtosAtencao.map(p => p.situacaoEstoque as string)
    expect(sit).toEqual([...sit].sort((a, b) => (a === 'zerado' ? 0 : 1) - (b === 'zerado' ? 0 : 1)))
    expect(r.listas.produtosAtencao.every(p => p.id !== pai)).toBe(true)
  })

  it('pedidos em aberto pelo status calculado; projetos e orçamentos', async () => {
    const antes = (await svc.resumo(HOJE)).kpis

    await pedido(50, 'emAberto')
    await pedido(70, 'aguardandoPagamento') // outro status: fora
    // Em aberto, mas com todas as parcelas recebidas: a listagem mostra "atendido"
    const quitado = await pedido(60, 'emAberto')
    await pool.query(
      `INSERT INTO contasReceber (descricao, valor, valorRecebido, dataVencimento, status, idCliente, idPedido)
       VALUES (?, 60, 60, ?, 'recebido', ?, ?)`,
      [`${PREFIXO} parcela`, HOJE, idCliente, quitado],
    )

    await pool.query(`INSERT INTO projetos (nome, status) VALUES (?, 'emAndamento'), (?, 'aFazer'), (?, 'excluido')`,
      [`${PREFIXO} p1`, `${PREFIXO} p2`, `${PREFIXO} p3`])
    await pool.query(
      `INSERT INTO orcamentos (idCliente, data, status, subtotal, total) VALUES (?, ?, 'enviado', 123.45, 123.45), (?, ?, 'rascunho', 10, 10)`,
      [idCliente, HOJE, idCliente, HOJE],
    )

    const r = await svc.resumo(HOJE)
    expect(r.kpis.pedidosEmAberto.quantidade - antes.pedidosEmAberto.quantidade).toBe(1)
    expect(r.kpis.pedidosEmAberto.valorCentavos - antes.pedidosEmAberto.valorCentavos).toBe(5000)
    expect(r.kpis.projetosEmAndamento.quantidade - antes.projetosEmAndamento.quantidade).toBe(1)
    expect(r.kpis.orcamentosAguardando.quantidade - antes.orcamentosAguardando.quantidade).toBe(1)
    expect(r.kpis.orcamentosAguardando.valorCentavos - antes.orcamentosAguardando.valorCentavos).toBe(12345)

    // últimos pedidos: mais recentes primeiro, total em centavos
    expect(r.listas.ultimosPedidos.length).toBeGreaterThan(0)
    expect(r.listas.ultimosPedidos.length).toBeLessThanOrEqual(6)
    const linhaQuitado = r.listas.ultimosPedidos.find(p => p.id === quitado)
    if (linhaQuitado) expect(linhaQuitado).toMatchObject({ status: 'atendido', totalCentavos: 6000 })
  })

  it('cada card bate com a listagem que o link abre (mesmo filtro, "hoje" real)', async () => {
    const { validar } = await import('../../src/utils/validacao.js')
    const { hojeNoFuso } = await import('../../src/utils/datas.js')
    const { env } = await import('../../src/config/env.js')
    const cr = await import('../../src/modules/contasReceber/contasReceber.service.js')
    const crSchemas = await import('../../src/modules/contasReceber/contasReceber.schemas.js')
    const cp = await import('../../src/modules/contasPagar/contasPagar.service.js')
    const cpSchemas = await import('../../src/modules/contasPagar/contasPagar.schemas.js')
    const pr = await import('../../src/modules/produtos/produtos.service.js')
    const prSchemas = await import('../../src/modules/produtos/produtos.schemas.js')
    const pe = await import('../../src/modules/pedidos/pedidos.service.js')
    const peSchemas = await import('../../src/modules/pedidos/pedidos.schemas.js')
    const pj = await import('../../src/modules/projetos/projetos.service.js')
    const pjSchemas = await import('../../src/modules/projetos/projetos.schemas.js')
    const oc = await import('../../src/modules/orcamentos/orcamentos.service.js')
    const ocSchemas = await import('../../src/modules/orcamentos/orcamentos.schemas.js')

    // Algumas contas em volta do "hoje" real, além do seed
    const hoje = hojeNoFuso(env().APP_TIMEZONE)
    const { somarDias } = await import('../../src/modules/notificacoes/regras.js')
    await contaReceber(15, 5, somarDias(hoje, -1), 'parcial', 'real-1')
    await contaReceber(25, 0, somarDias(hoje, 7), 'pendente', 'real-2')
    await contaReceber(35, 0, somarDias(hoje, 8), 'pendente', 'real-3')
    await contaPagar(12, somarDias(hoje, 7), 'pendente')

    const { kpis, hoje: hojeResumo } = await svc.resumo()
    expect(hojeResumo).toBe(hoje)

    const listaCr = await cr.listar(validar(crSchemas.contaReceberListarSchema, kpis.contasReceberAlerta.filtro))
    expect(listaCr.total).toBe(kpis.contasReceberAlerta.quantidade)
    expect(Math.round(listaCr.totalEmAberto * 100)).toBe(kpis.contasReceberAlerta.valorCentavos)

    const listaCp = await cp.listar(validar(cpSchemas.contaListarSchema, kpis.contasPagarAlerta.filtro))
    expect(listaCp.total).toBe(kpis.contasPagarAlerta.quantidade)

    const listaPr = await pr.listar(validar(prSchemas.produtoListarSchema, kpis.estoqueAtencao.filtro))
    expect(listaPr.total).toBe(kpis.estoqueAtencao.quantidade)

    const listaPe = await pe.listar(validar(peSchemas.pedidoListarSchema, kpis.pedidosEmAberto.filtro))
    expect(listaPe.total).toBe(kpis.pedidosEmAberto.quantidade)

    const listaPj = await pj.listar(validar(pjSchemas.projetoListarSchema, kpis.projetosEmAndamento.filtro))
    expect(listaPj.total).toBe(kpis.projetosEmAndamento.quantidade)

    const listaOc = await oc.listar(validar(ocSchemas.orcamentoListarSchema, kpis.orcamentosAguardando.filtro))
    expect(listaOc.total).toBe(kpis.orcamentosAguardando.quantidade)
  })
})
