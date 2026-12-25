import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { AppError } from '../../utils/AppError'
import { normalizarPaginacao } from '../../utils/paginacao'
import { calcularTotais } from '../pedidos/calculos'
import {
  CAMPOS_CLIENTE,
  criarNaTransacao,
  extrairEndereco,
  garantirClienteValido,
  hoje,
  inserirItens,
  precificarItens,
  SQL_ENDERECO,
  transacao,
} from '../pedidos/pedidos.service'
import * as PedidoService from '../pedidos/pedidos.service'
import type { Converter, OrcamentoAtualizar, OrcamentoCriar, OrcamentoListar } from './orcamentos.schemas'

/** "Vencido" é calculado: validade passada e ainda não convertido/recusado. */
const VENCIDO = `(o.validade IS NOT NULL AND o.validade < ? AND o.status NOT IN ('convertido', 'cancelado'))`

const BASE_ORCAMENTO = `
  SELECT o.id, o.idCliente, cli.nome AS clienteNome, o.data, o.validade, o.status,
         ${VENCIDO} AS vencido,
         o.subtotal, o.descontoTipo, o.descontoValor, o.desconto, o.total,
         o.formaPagamento, o.numeroParcelas, o.observacao, o.idUsuario, o.created_at, o.updated_at,
         (SELECT COUNT(*) FROM itensOrcamento io WHERE io.idOrcamento = o.id) AS totalItens,
         pd.id AS idPedido
    FROM orcamentos o
    JOIN clientes cli ON cli.id = o.idCliente
    LEFT JOIN pedidos pd ON pd.idOrcamento = o.id`

interface OrcamentoLinha extends RowDataPacket {
  id: number
  idCliente: number
  status: 'rascunho' | 'enviado' | 'aprovado' | 'convertido' | 'cancelado'
  idPedido: number | null
}

export async function listar(filtros: OrcamentoListar) {
  const { page, limit, offset } = normalizarPaginacao(filtros, 20)
  const dataHoje = hoje()
  const where = ['1 = 1']
  const params: unknown[] = []
  if (filtros.status === 'vencido') {
    where.push(VENCIDO)
    params.push(dataHoje)
  } else if (filtros.status) {
    where.push('o.status = ?')
    params.push(filtros.status)
  }
  if (filtros.idCliente) { where.push('o.idCliente = ?'); params.push(filtros.idCliente) }
  if (filtros.dataInicio) { where.push('o.data >= ?'); params.push(filtros.dataInicio) }
  if (filtros.dataFim) { where.push('o.data <= ?'); params.push(filtros.dataFim) }
  const busca = String(filtros.busca ?? '').trim().replace(/^#/, '')
  if (busca) {
    if (/^\d+$/.test(busca)) {
      where.push('(o.id = ? OR cli.nome LIKE ?)')
      params.push(Number(busca), `%${busca}%`)
    } else {
      where.push('(cli.nome LIKE ? OR o.observacao LIKE ?)')
      params.push(`%${busca}%`, `%${busca}%`)
    }
  }
  const clausula = where.join(' AND ')
  const [[contagem]] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM orcamentos o JOIN clientes cli ON cli.id = o.idCliente WHERE ${clausula}`,
    params,
  )
  const [dados] = await pool.query<OrcamentoLinha[]>(
    `${BASE_ORCAMENTO} WHERE ${clausula} ORDER BY o.data DESC, o.id DESC LIMIT ? OFFSET ?`,
    [dataHoje, ...params, limit, offset],
  )
  // O MySQL devolve a condição como 0/1; no React, {0 && ...} desenha um "0" na tela
  return {
    dados: dados.map(o => ({ ...o, vencido: Boolean(o.vencido) })),
    total: Number(contagem?.total ?? 0),
    page,
    limit,
  }
}

export async function buscarPorId(id: number) {
  const [[linha]] = await pool.query<OrcamentoLinha[]>(
    `SELECT t.*, ${CAMPOS_CLIENTE},
            pd.status AS pedidoStatus, pd.total AS pedidoTotal, pd.data AS pedidoData
       FROM (${BASE_ORCAMENTO} WHERE o.id = ?) t
       JOIN clientes cli ON cli.id = t.idCliente
       LEFT JOIN pedidos pd ON pd.id = t.idPedido
       ${SQL_ENDERECO}`,
    [hoje(), id],
  )
  if (!linha) throw new AppError('Orçamento não encontrado.', 404)
  const [itens] = await pool.query<RowDataPacket[]>(
    `SELECT i.id, i.idProduto, i.descricao, i.unidade, i.quantidade, i.precoUnitario, i.subtotal, i.observacao,
            p.precoVenda AS precoAtual,
            (SELECT a.id FROM anexos a WHERE a.idProduto = i.idProduto AND a.mimeType LIKE 'image/%'
              ORDER BY a.id LIMIT 1) AS idAnexoImagem
       FROM itensOrcamento i
       LEFT JOIN produtos p ON p.id = i.idProduto AND p.status <> 'excluido'
      WHERE i.idOrcamento = ? ORDER BY i.id`,
    [id],
  )
  const { pedidoStatus, pedidoTotal, pedidoData, ...resto } = extrairEndereco(linha)
  const pedido = linha.idPedido ? { id: linha.idPedido, status: pedidoStatus, total: pedidoTotal, data: pedidoData } : null
  return { ...resto, vencido: Boolean(linha.vencido), itens, pedido } as unknown as OrcamentoLinha & {
    itens: RowDataPacket[]
  }
}

async function travar(conn: PoolConnection, id: number) {
  const [[o]] = await conn.query<RowDataPacket[]>(
    'SELECT id, status, data, idCliente, descontoTipo, descontoValor, observacao FROM orcamentos WHERE id = ? FOR UPDATE',
    [id],
  )
  if (!o) throw new AppError('Orçamento não encontrado.', 404)
  return o
}

async function idPedidoDo(conn: PoolConnection, id: number): Promise<number | null> {
  const [[p]] = await conn.query<RowDataPacket[]>('SELECT id FROM pedidos WHERE idOrcamento = ?', [id])
  return p ? Number(p.id) : null
}

async function montar(conn: PoolConnection, dados: OrcamentoAtualizar) {
  await garantirClienteValido(conn, dados.idCliente)
  const itens = await precificarItens(conn, dados.itens)
  const totais = calcularTotais(itens, dados.descontoTipo, dados.descontoValor)
  const campos = {
    idCliente: dados.idCliente,
    validade: dados.validade ?? null,
    ...totais,
    descontoTipo: dados.descontoTipo,
    descontoValor: dados.descontoValor,
    formaPagamento: dados.formaPagamento ?? null,
    numeroParcelas: dados.numeroParcelas ?? null,
    observacao: dados.observacao ?? null,
  }
  return { itens, campos }
}

export async function criar(dados: OrcamentoCriar, idUsuario?: number) {
  const id = await transacao(async conn => {
    const { itens, campos } = await montar(conn, dados)
    const [r] = await conn.query<ResultSetHeader>('INSERT INTO orcamentos SET ?', [{
      ...campos,
      data: dados.data ?? hoje(),
      status: dados.status,
      idUsuario: idUsuario ?? null,
    }])
    await inserirItens(conn, 'itensOrcamento', 'idOrcamento', r.insertId, itens)
    return r.insertId
  })
  return buscarPorId(id)
}

function bloquearConvertido(o: RowDataPacket, idPedido: number | null, acao: string) {
  if (o.status === 'convertido' || idPedido) {
    throw new AppError(`Este orçamento já foi convertido no pedido #${idPedido} e não pode ser ${acao}.`)
  }
}

/** Substitui itens e valores. Preços são relidos do cadastro. */
export async function atualizar(id: number, dados: OrcamentoAtualizar) {
  await transacao(async conn => {
    const atual = await travar(conn, id)
    bloquearConvertido(atual, await idPedidoDo(conn, id), 'alterado')
    const data = dados.data ?? atual.data
    if (dados.validade && dados.validade < data) throw new AppError('A validade não pode ser anterior à data.')
    const { itens, campos } = await montar(conn, dados)
    await conn.query('UPDATE orcamentos SET ? WHERE id = ?', [{ ...campos, data }, id])
    await conn.query('DELETE FROM itensOrcamento WHERE idOrcamento = ?', [id])
    await inserirItens(conn, 'itensOrcamento', 'idOrcamento', id, itens)
  })
  return buscarPorId(id)
}

export async function atualizarStatus(id: number, status: 'rascunho' | 'enviado' | 'aprovado' | 'cancelado') {
  await transacao(async conn => {
    const atual = await travar(conn, id)
    bloquearConvertido(atual, await idPedidoDo(conn, id), 'alterado')
    await conn.query('UPDATE orcamentos SET status = ? WHERE id = ?', [status, id])
  })
  return buscarPorId(id)
}

export async function excluir(id: number) {
  await transacao(async conn => {
    const atual = await travar(conn, id)
    bloquearConvertido(atual, await idPedidoDo(conn, id), 'excluído')
    await conn.query('DELETE FROM orcamentos WHERE id = ?', [id]) // itens em cascata
  })
}

/**
 * Converte em pedido numa única transação: trava o orçamento, cria o pedido
 * com os dados ATUAIS dos produtos (preço, situação, estoque) e marca o
 * orçamento como convertido. Se qualquer passo falhar, nada fica gravado.
 *
 * O original marcava 'convertido' numa transação e criava o pedido em outra;
 * no meio do caminho, um segundo clique via status convertido sem pedido e
 * criava outro. Aqui o lock serializa as conversões e o UNIQUE de
 * pedidos.idOrcamento é a garantia final.
 */
export async function converter(id: number, dados: Converter, idUsuario?: number) {
  const idPedido = await transacao(async conn => {
    const o = await travar(conn, id)
    const existente = await idPedidoDo(conn, id)
    if (o.status === 'convertido' || existente) {
      throw new AppError(`Este orçamento já foi convertido no pedido #${existente}.`, 409)
    }
    if (o.status === 'cancelado') {
      throw new AppError('Orçamento recusado/cancelado não pode ser convertido. Reabra-o como rascunho antes.')
    }
    const [itens] = await conn.query<RowDataPacket[]>(
      'SELECT idProduto, quantidade, observacao FROM itensOrcamento WHERE idOrcamento = ? ORDER BY id',
      [id],
    )
    if (!itens.length) throw new AppError('O orçamento não tem itens.')

    const observacao = [dados.observacao ?? o.observacao, `Gerado a partir do orçamento #${id}`].filter(Boolean).join('\n')
    const novo = await criarNaTransacao(conn, {
      idCliente: Number(o.idCliente),
      descontoTipo: o.descontoTipo,
      descontoValor: Number(o.descontoValor),
      observacao,
      itens: itens.map(i => ({ idProduto: Number(i.idProduto), quantidade: Number(i.quantidade), observacao: i.observacao })),
      pagamento: dados.pagamento,
    }, idUsuario, id)
    await conn.query(`UPDATE orcamentos SET status = 'convertido' WHERE id = ?`, [id])
    return novo
  })
  return PedidoService.buscarPorId(idPedido)
}
