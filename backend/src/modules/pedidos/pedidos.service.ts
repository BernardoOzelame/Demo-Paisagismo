import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { env } from '../../config/env'
import { AppError } from '../../utils/AppError'
import { hojeNoFuso } from '../../utils/datas'
import { normalizarPaginacao } from '../../utils/paginacao'
import { planejarRecebimento } from '../contasReceber/saldo'
import { emTransacao, movimentarNaTransacao } from '../produtos/produtos.service'
import {
  agruparPorProduto,
  calcularTotais,
  type DescontoTipo,
  paraReais,
  planejarParcelas,
  subtotalItemCentavos,
} from './calculos'
import type { ItemEntrada, Pagamento, PedidoCriar, PedidoListar } from './pedidos.schemas'

export const hoje = () => hojeNoFuso(env().APP_TIMEZONE)

interface ErroMysql { code?: string }
const codigoErro = (err: unknown) => (err as ErroMysql)?.code

/**
 * Executa em transação e traduz o deadlock (raro, mas possível com muitos
 * pedidos simultâneos) numa mensagem que o usuário entende.
 */
export async function transacao<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  try {
    return await emTransacao(fn)
  } catch (err) {
    if (codigoErro(err) === 'ER_LOCK_DEADLOCK' || codigoErro(err) === 'ER_LOCK_WAIT_TIMEOUT') {
      throw new AppError('Outra operação estava usando os mesmos produtos. Tente novamente.', 409)
    }
    throw err
  }
}

// ─── Itens (compartilhado com orçamentos) ─────────────────────────────────

export interface ItemPrecificado {
  idProduto: number
  descricao: string
  unidade: string
  quantidade: number
  precoUnitario: number
  subtotal: number
  observacao: string | null
  controlaEstoque: boolean
}

/**
 * Lê os produtos e monta as linhas com o preço ATUAL do cadastro. O cliente
 * só informa produto e quantidade: no original o preço unitário vinha do
 * navegador e era gravado sem conferência.
 */
export async function precificarItens(conn: PoolConnection | typeof pool, itens: ItemEntrada[]): Promise<ItemPrecificado[]> {
  const ids = [...new Set(itens.map(i => i.idProduto))]
  const [produtos] = await conn.query<RowDataPacket[]>(
    `SELECT p.id, p.nome, p.unidadeMedida, p.precoVenda, p.controlaEstoque, p.status,
            (SELECT COUNT(*) FROM produtos f WHERE f.idProdutoMaster = p.id AND f.status <> 'excluido') AS filhos
       FROM produtos p WHERE p.id IN (?)`,
    [ids],
  )
  const porId = new Map(produtos.map(p => [Number(p.id), p]))
  return itens.map((item, i) => {
    const p = porId.get(item.idProduto)
    if (!p || p.status === 'excluido') throw new AppError(`Item ${i + 1}: produto não encontrado.`, 404)
    if (p.status !== 'ativo') throw new AppError(`Item ${i + 1}: o produto "${p.nome}" está inativo.`)
    if (Number(p.filhos) > 0) {
      throw new AppError(`Item ${i + 1}: "${p.nome}" tem variações; escolha uma das variações.`)
    }
    const precoUnitario = Number(p.precoVenda)
    return {
      idProduto: item.idProduto,
      descricao: String(p.nome),
      unidade: String(p.unidadeMedida),
      quantidade: item.quantidade,
      precoUnitario,
      subtotal: paraReais(subtotalItemCentavos({ quantidade: item.quantidade, precoUnitario })),
      observacao: item.observacao ?? null,
      controlaEstoque: Boolean(p.controlaEstoque),
    }
  })
}

export async function inserirItens(conn: PoolConnection, tabela: 'itensPedido' | 'itensOrcamento', coluna: 'idPedido' | 'idOrcamento', id: number, itens: ItemPrecificado[]) {
  const linhas = itens.map(i => [id, i.idProduto, i.descricao, i.unidade, i.quantidade, i.precoUnitario, i.subtotal, i.observacao])
  await conn.query(
    `INSERT INTO ${tabela} (${coluna}, idProduto, descricao, unidade, quantidade, precoUnitario, subtotal, observacao) VALUES ?`,
    [linhas],
  )
}

export async function garantirClienteValido(conn: PoolConnection | typeof pool, idCliente: number) {
  const [[cliente]] = await conn.query<RowDataPacket[]>(
    `SELECT id FROM clientes WHERE id = ? AND status <> 'excluido'`,
    [idCliente],
  )
  if (!cliente) throw new AppError('Cliente não encontrado.', 404)
}

/** Endereço principal do cliente, para a impressão. */
export const SQL_ENDERECO = `
  LEFT JOIN enderecos e ON e.id = (
    SELECT e2.id FROM enderecos e2
     WHERE e2.idCliente = cli.id AND e2.status = 'ativo'
     ORDER BY e2.principal DESC, e2.id ASC LIMIT 1)`

/** Contato do cliente (o nome já vem nas consultas-base). */
export const CAMPOS_CLIENTE = `
  cli.cpfcnpj AS clienteCpfCnpj, cli.telefone AS clienteTelefone,
  cli.whatsapp AS clienteWhatsapp, cli.email AS clienteEmail,
  e.logradouro, e.numero, e.complemento, e.bairro, e.cidade, e.uf, e.cep`

/** Agrupa as colunas do endereço num objeto (ou null). */
export function extrairEndereco<T extends RowDataPacket>(linha: T) {
  const { logradouro, numero, complemento, bairro, cidade, uf, cep, ...resto } = linha
  const clienteEndereco = logradouro || cidade ? { logradouro, numero, complemento, bairro, cidade, uf, cep } : null
  return { ...resto, clienteEndereco }
}

// ─── Consultas ────────────────────────────────────────────────────────────

/**
 * - `status`: o gravado, exceto que vira 'atendido' sozinho quando todas as
 *   parcelas foram recebidas (como no original), e volta se um recebimento
 *   for estornado. Calcular na consulta evita mexer no fluxo de recebimento.
 * - `statusPagamento`: sempre calculado a partir das parcelas.
 * O `?` é a data de hoje (para "atrasado").
 */
export const BASE_PEDIDO = `
  SELECT p.id, p.idCliente, p.idOrcamento, p.data, p.subtotal, p.descontoTipo, p.descontoValor,
         p.desconto, p.total, p.formaPagamento, p.observacao, p.dataCancelamento, p.idUsuario,
         p.created_at, p.updated_at,
         cli.nome AS clienteNome,
         p.status AS statusGravado,
         CASE WHEN p.status IN ('cancelado', 'atendido') THEN p.status
              WHEN c.parcelasTotal > 0 AND c.parcelasPagas = c.parcelasTotal THEN 'atendido'
              ELSE p.status END AS status,
         CASE WHEN p.status = 'cancelado' THEN 'cancelado'
              WHEN c.parcelasTotal > 0 AND c.parcelasPagas = c.parcelasTotal THEN 'pago'
              WHEN c.atrasadas > 0 THEN 'atrasado'
              WHEN c.totalRecebido > 0 THEN 'parcial'
              ELSE 'pendente' END AS statusPagamento,
         COALESCE(c.totalRecebido, 0) AS totalRecebido,
         COALESCE(c.parcelasTotal, 0) AS parcelasTotal,
         COALESCE(c.parcelasPagas, 0) AS parcelasPagas,
         (SELECT COUNT(*) FROM itensPedido ip WHERE ip.idPedido = p.id) AS totalItens
    FROM pedidos p
    JOIN clientes cli ON cli.id = p.idCliente
    LEFT JOIN (
      SELECT idPedido,
             SUM(valorRecebido) AS totalRecebido,
             COUNT(*) AS parcelasTotal,
             SUM(status = 'recebido') AS parcelasPagas,
             SUM(status IN ('pendente', 'parcial') AND dataVencimento < ?) AS atrasadas
        FROM contasReceber
       WHERE idPedido IS NOT NULL AND status <> 'cancelado'
       GROUP BY idPedido
    ) c ON c.idPedido = p.id`

export interface PedidoLinha extends RowDataPacket {
  id: number
  idCliente: number
  idOrcamento: number | null
  status: 'emAberto' | 'aguardandoPagamento' | 'atendido' | 'cancelado'
  statusGravado: 'emAberto' | 'aguardandoPagamento' | 'atendido' | 'cancelado'
  statusPagamento: 'pendente' | 'parcial' | 'pago' | 'atrasado' | 'cancelado'
  total: number
}

export async function listar(filtros: PedidoListar) {
  const { page, limit, offset } = normalizarPaginacao(filtros, 20)
  const where = ['1 = 1']
  const params: unknown[] = []
  if (filtros.idCliente) { where.push('p.idCliente = ?'); params.push(filtros.idCliente) }
  if (filtros.dataInicio) { where.push('p.data >= ?'); params.push(filtros.dataInicio) }
  if (filtros.dataFim) { where.push('p.data <= ?'); params.push(filtros.dataFim) }
  const busca = String(filtros.busca ?? '').trim().replace(/^#/, '')
  if (busca) {
    if (/^\d+$/.test(busca)) {
      where.push('(p.id = ? OR cli.nome LIKE ?)')
      params.push(Number(busca), `%${busca}%`)
    } else {
      where.push('cli.nome LIKE ?')
      params.push(`%${busca}%`)
    }
  }

  const externo: string[] = []
  const paramsExternos: unknown[] = []
  if (filtros.status) { externo.push('t.status = ?'); paramsExternos.push(filtros.status) }
  if (filtros.statusPagamento) { externo.push('t.statusPagamento = ?'); paramsExternos.push(filtros.statusPagamento) }

  const sql = `SELECT t.* FROM (${BASE_PEDIDO} WHERE ${where.join(' AND ')}) t
    ${externo.length ? `WHERE ${externo.join(' AND ')}` : ''}`
  const todos = [hoje(), ...params, ...paramsExternos]
  const [[contagem]] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM (${sql}) x`, todos)
  const [dados] = await pool.query<PedidoLinha[]>(`${sql} ORDER BY t.data DESC, t.id DESC LIMIT ? OFFSET ?`, [...todos, limit, offset])
  return { dados, total: Number(contagem?.total ?? 0), page, limit }
}

export async function buscarPorId(id: number) {
  const [[linha]] = await pool.query<PedidoLinha[]>(
    `SELECT t.*, ${CAMPOS_CLIENTE}
       FROM (${BASE_PEDIDO} WHERE p.id = ?) t
       JOIN clientes cli ON cli.id = t.idCliente
       ${SQL_ENDERECO}`,
    [hoje(), id],
  )
  if (!linha) throw new AppError('Pedido não encontrado.', 404)
  const [itens] = await pool.query<RowDataPacket[]>(
    `SELECT i.id, i.idProduto, i.descricao, i.unidade, i.quantidade, i.precoUnitario, i.subtotal, i.observacao,
            (SELECT a.id FROM anexos a WHERE a.idProduto = i.idProduto AND a.mimeType LIKE 'image/%'
              ORDER BY a.id LIMIT 1) AS idAnexoImagem
       FROM itensPedido i WHERE i.idPedido = ? ORDER BY i.id`,
    [id],
  )
  const [parcelas] = await pool.query<RowDataPacket[]>(
    `SELECT cr.id, cr.descricao, cr.valor, cr.valorRecebido, ROUND(cr.valor - cr.valorRecebido, 2) AS saldo,
            cr.dataVencimento, cr.dataRecebimento,
            CASE WHEN cr.status IN ('pendente', 'parcial') AND cr.dataVencimento < ? THEN 'atrasado'
                 ELSE cr.status END AS status
       FROM contasReceber cr WHERE cr.idPedido = ? ORDER BY cr.dataVencimento, cr.id`,
    [hoje(), id],
  )
  return { ...extrairEndereco(linha), itens, parcelas } as unknown as PedidoLinha & {
    itens: RowDataPacket[]
    parcelas: RowDataPacket[]
  }
}

// ─── Criação ──────────────────────────────────────────────────────────────

export interface DadosPedido {
  idCliente: number
  data?: string | null
  descontoTipo: DescontoTipo
  descontoValor: number
  observacao?: string | null
  itens: ItemEntrada[]
  pagamento: Pagamento
}

/**
 * Cria o pedido dentro de uma transação aberta (usada também pela conversão
 * de orçamento). Ordem importa para não haver deadlock entre pedidos
 * simultâneos: as saídas de estoque (que travam os produtos FOR UPDATE, em
 * ordem de id) vêm antes dos INSERTs de itens, cujas FKs pegariam travas
 * compartilhadas nos mesmos produtos.
 */
export async function criarNaTransacao(
  conn: PoolConnection,
  dados: DadosPedido,
  idUsuario?: number | null,
  idOrcamento: number | null = null,
): Promise<number> {
  const dataHoje = hoje()
  const data = dados.data ?? dataHoje
  if (data > dataHoje) throw new AppError('A data do pedido não pode ser futura.')
  const { pagamento } = dados
  if (pagamento.receberAgora) {
    if (pagamento.vencimentos.length !== 1) {
      throw new AppError('Só é possível registrar o recebimento na criação em pagamentos à vista.')
    }
    if (pagamento.vencimentos[0]! > dataHoje) {
      throw new AppError('Para registrar o recebimento agora, o vencimento não pode ser futuro.')
    }
  }

  await garantirClienteValido(conn, dados.idCliente)
  const itens = await precificarItens(conn, dados.itens)
  const totais = calcularTotais(itens, dados.descontoTipo, dados.descontoValor)

  let idPedido: number
  try {
    const [r] = await conn.query<ResultSetHeader>('INSERT INTO pedidos SET ?', [{
      idCliente: dados.idCliente,
      idOrcamento,
      data,
      status: 'aguardandoPagamento',
      ...totais,
      descontoTipo: dados.descontoTipo,
      descontoValor: dados.descontoValor,
      formaPagamento: pagamento.forma,
      observacao: dados.observacao ?? null,
      idUsuario: idUsuario ?? null,
    }])
    idPedido = r.insertId
  } catch (err) {
    if (codigoErro(err) === 'ER_DUP_ENTRY' && idOrcamento) {
      throw new AppError('Este orçamento já foi convertido em pedido.', 409)
    }
    throw err
  }

  // Baixa de estoque: só produtos que controlam estoque
  const comEstoque = agruparPorProduto(itens.filter(i => i.controlaEstoque))
  for (const { idProduto, quantidade } of comEstoque) {
    await movimentarNaTransacao(conn, idProduto, 'saida', quantidade, {
      motivo: `Pedido #${idPedido}`,
      idUsuario,
      referencia: { idPedido },
    })
  }

  await inserirItens(conn, 'itensPedido', 'idPedido', idPedido, itens)

  // Parcelas = contas a receber do pedido
  for (const parcela of planejarParcelas(idPedido, totais.total, pagamento.vencimentos)) {
    const [r] = await conn.query<ResultSetHeader>('INSERT INTO contasReceber SET ?', [{
      descricao: parcela.descricao,
      valor: parcela.valor,
      dataVencimento: parcela.dataVencimento,
      idCliente: dados.idCliente,
      idPedido,
      observacao: pagamento.observacao ?? null,
    }])
    if (pagamento.receberAgora) {
      const plano = planejarRecebimento({ valor: parcela.valor, valorRecebido: 0, status: 'pendente' })
      await conn.query(
        `INSERT INTO contasReceberRecebimentos (idContaReceber, valor, dataRecebimento, forma, observacao, idUsuario)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [r.insertId, plano.valorRecebimento, dataHoje, pagamento.forma, `Recebido na criação do pedido #${idPedido}`, idUsuario ?? null],
      )
      await conn.query(
        'UPDATE contasReceber SET valorRecebido = ?, status = ?, dataRecebimento = ? WHERE id = ?',
        [plano.valorRecebido, plano.status, dataHoje, r.insertId],
      )
    }
  }
  return idPedido
}

export async function criar(dados: PedidoCriar, idUsuario?: number) {
  const id = await transacao(conn => criarNaTransacao(conn, dados, idUsuario))
  return buscarPorId(id)
}

// ─── Status e cancelamento ────────────────────────────────────────────────

export async function atualizarStatus(id: number, status: 'emAberto' | 'aguardandoPagamento' | 'atendido') {
  const atual = await buscarPorId(id)
  if (atual.statusGravado === 'cancelado') throw new AppError('Pedido cancelado não pode mudar de situação.')
  // Com todas as parcelas recebidas o pedido é "atendido" por cálculo; gravar
  // outra situação não teria efeito visível, então é recusado.
  if (atual.status === 'atendido' && atual.statusGravado !== 'atendido' && status !== 'atendido') {
    throw new AppError('Todas as parcelas foram recebidas: o pedido está atendido. Estorne um recebimento para mudar a situação.')
  }
  const [r] = await pool.query<ResultSetHeader>(
    `UPDATE pedidos SET status = ? WHERE id = ? AND status <> 'cancelado'`,
    [status, id],
  )
  if (!r.affectedRows) throw new AppError('O pedido foi cancelado enquanto isso.', 409)
  return buscarPorId(id)
}

/**
 * Cancela o pedido: devolve o estoque que ELE baixou (pela soma das
 * movimentações com idPedido, não pela regra atual do produto) e cancela as
 * parcelas. Com dinheiro recebido, recusa: o original cancelava assim mesmo
 * e só anotava o valor na observação, deixando a receita "sumir".
 * A linha do pedido fica travada: cancelar duas vezes não devolve duas vezes.
 */
export async function cancelar(id: number, idUsuario?: number) {
  await transacao(async conn => {
    const [[pedido]] = await conn.query<RowDataPacket[]>('SELECT id, status FROM pedidos WHERE id = ? FOR UPDATE', [id])
    if (!pedido) throw new AppError('Pedido não encontrado.', 404)
    if (pedido.status === 'cancelado') throw new AppError('Este pedido já está cancelado.')

    const [contas] = await conn.query<RowDataPacket[]>(
      'SELECT id, status, valorRecebido FROM contasReceber WHERE idPedido = ? FOR UPDATE',
      [id],
    )
    if (contas.some(c => Number(c.valorRecebido) > 0)) {
      throw new AppError('Este pedido tem parcelas com recebimentos registrados: estorne os recebimentos antes de cancelar.')
    }

    const [baixas] = await conn.query<RowDataPacket[]>(
      `SELECT idProduto, -SUM(quantidade) AS quantidade
         FROM movimentacoesEstoque WHERE idPedido = ?
        GROUP BY idProduto HAVING SUM(quantidade) < 0 ORDER BY idProduto`,
      [id],
    )
    for (const b of baixas) {
      await movimentarNaTransacao(conn, Number(b.idProduto), 'entrada', Number(b.quantidade), {
        motivo: `Cancelamento do pedido #${id}`,
        idUsuario,
        referencia: { idPedido: id },
      })
    }

    await conn.query(`UPDATE contasReceber SET status = 'cancelado' WHERE idPedido = ? AND status = 'pendente'`, [id])
    await conn.query(`UPDATE pedidos SET status = 'cancelado', dataCancelamento = NOW() WHERE id = ?`, [id])
  })
  return buscarPorId(id)
}
