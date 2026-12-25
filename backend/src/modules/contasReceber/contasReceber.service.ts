import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { env } from '../../config/env'
import { AppError } from '../../utils/AppError'
import { hojeNoFuso } from '../../utils/datas'
import { normalizarPaginacao } from '../../utils/paginacao'
import { registrarUsoDeCategoria } from '../categorias/categorias.service'
import { garantirProjetoValido } from '../projetos/projetos.service'
import type {
  ContaReceberAtualizar,
  ContaReceberCriar,
  ContaReceberListar,
  Recebimento,
} from './contasReceber.schemas'
import { planejarEstorno, planejarRecebimento, type SituacaoConta } from './saldo'

registrarUsoDeCategoria('contasReceber', 'conta(s) a receber', `status <> 'cancelado'`)

const hoje = () => hojeNoFuso(env().APP_TIMEZONE)

const STATUS_CALCULADO = `
  CASE WHEN cr.status IN ('pendente', 'parcial') AND cr.dataVencimento < ? THEN 'atrasado'
       ELSE cr.status END`

const SELECT_CONTA = `
  SELECT cr.id, cr.descricao, cr.valor, cr.valorRecebido,
         ROUND(cr.valor - cr.valorRecebido, 2) AS saldo,
         cr.dataVencimento, cr.dataRecebimento,
         ${STATUS_CALCULADO} AS status,
         cr.status AS statusGravado,
         cr.idCliente, cli.nome AS clienteNome,
         cr.idCategoria, cat.nome AS categoriaNome,
         cr.idProjeto, prj.nome AS projetoNome,
         cr.idPedido,
         cr.observacao, cr.created_at, cr.updated_at
    FROM contasReceber cr
    LEFT JOIN clientes cli ON cli.id = cr.idCliente
    LEFT JOIN categorias cat ON cat.id = cr.idCategoria
    LEFT JOIN projetos prj ON prj.id = cr.idProjeto`

export interface ContaReceber extends RowDataPacket {
  id: number
  descricao: string
  valor: number
  valorRecebido: number
  status: 'pendente' | 'parcial' | 'atrasado' | 'recebido' | 'cancelado'
  statusGravado: SituacaoConta['status']
  idCliente: number | null
  idPedido: number | null
}

export async function listar(filtros: ContaReceberListar) {
  const { page, limit, offset } = normalizarPaginacao(filtros, 20)
  const dataHoje = hoje()
  const where = ['1 = 1']
  const params: unknown[] = []

  switch (filtros.status) {
    case 'emAberto':
      where.push(`cr.status IN ('pendente', 'parcial')`)
      break
    case 'atrasado':
      where.push(`cr.status IN ('pendente', 'parcial') AND cr.dataVencimento < ?`)
      params.push(dataHoje)
      break
    case 'pendente':
    case 'parcial':
      where.push(`cr.status = ? AND cr.dataVencimento >= ?`)
      params.push(filtros.status, dataHoje)
      break
    case 'recebido':
    case 'cancelado':
      where.push('cr.status = ?')
      params.push(filtros.status)
      break
  }

  if (filtros.idCliente) { where.push('cr.idCliente = ?'); params.push(filtros.idCliente) }
  if (filtros.idCategoria) { where.push('cr.idCategoria = ?'); params.push(filtros.idCategoria) }
  if (filtros.idProjeto) { where.push('cr.idProjeto = ?'); params.push(filtros.idProjeto) }
  if (filtros.dataInicio) { where.push('cr.dataVencimento >= ?'); params.push(filtros.dataInicio) }
  if (filtros.dataFim) { where.push('cr.dataVencimento <= ?'); params.push(filtros.dataFim) }

  const busca = String(filtros.busca ?? '').trim()
  if (busca) {
    where.push(`(cr.descricao LIKE ? OR cli.nome LIKE ? OR cat.nome LIKE ?)`)
    params.push(`%${busca}%`, `%${busca}%`, `%${busca}%`)
  }

  const clausula = where.join(' AND ')
  const [[contagem]] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN cr.status <> 'cancelado' THEN cr.valor - cr.valorRecebido END), 0) AS totalEmAberto
       FROM contasReceber cr
       LEFT JOIN clientes cli ON cli.id = cr.idCliente
       LEFT JOIN categorias cat ON cat.id = cr.idCategoria
      WHERE ${clausula}`,
    params,
  )
  const [dados] = await pool.query<ContaReceber[]>(
    `${SELECT_CONTA} WHERE ${clausula} ORDER BY cr.dataVencimento ASC, cr.id ASC LIMIT ? OFFSET ?`,
    [dataHoje, ...params, limit, offset],
  )
  return {
    dados,
    total: Number(contagem?.total ?? 0),
    totalEmAberto: Number(contagem?.totalEmAberto ?? 0),
    page,
    limit,
  }
}

export async function buscarPorId(id: number) {
  const [[conta]] = await pool.query<ContaReceber[]>(`${SELECT_CONTA} WHERE cr.id = ?`, [hoje(), id])
  if (!conta) throw new AppError('Conta a receber não encontrada.', 404)
  const [recebimentos] = await pool.query<RowDataPacket[]>(
    `SELECT r.id, r.valor, r.dataRecebimento, r.forma, r.observacao, r.created_at,
            r.idUsuario, u.nome AS usuarioNome
       FROM contasReceberRecebimentos r
       LEFT JOIN usuarios u ON u.id = r.idUsuario
      WHERE r.idContaReceber = ?
      ORDER BY r.dataRecebimento ASC, r.id ASC`,
    [id],
  )
  return { ...conta, recebimentos }
}

async function garantirClienteValido(idCliente: number | null | undefined) {
  if (!idCliente) return
  const [[cliente]] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM clientes WHERE id = ? AND status <> 'excluido'`,
    [idCliente],
  )
  if (!cliente) throw new AppError('Cliente não encontrado.', 404)
}

export async function criar(dados: ContaReceberCriar) {
  await garantirClienteValido(dados.idCliente)
  await garantirProjetoValido(dados.idProjeto)
  const [r] = await pool.query<ResultSetHeader>('INSERT INTO contasReceber SET ?', [dados])
  return buscarPorId(r.insertId)
}

export async function atualizar(id: number, dados: ContaReceberAtualizar) {
  const atual = await buscarPorId(id)
  if (atual.statusGravado === 'recebido') throw new AppError('Esta conta já foi recebida e não pode ser alterada.')
  if (atual.statusGravado === 'cancelado') throw new AppError('Esta conta está cancelada e não pode ser alterada.')
  // Parcela de pedido: valor e cliente vêm do pedido (as parcelas somam o
  // total dele). Vencimento, descrição e categoria continuam editáveis.
  if (atual.idPedido && ((dados.valor !== undefined && dados.valor !== atual.valor)
    || (dados.idCliente !== undefined && dados.idCliente !== atual.idCliente))) {
    throw new AppError(`Esta conta é parcela do pedido #${atual.idPedido}: valor e cliente não podem ser alterados aqui.`)
  }
  await garantirClienteValido(dados.idCliente)
  await garantirProjetoValido(dados.idProjeto)

  if (Object.keys(dados).length) {
    // Com recebimentos registrados o valor fica travado: mudar o total muda o
    // significado do que já entrou. O WHERE repete a regra para não haver
    // corrida com um recebimento simultâneo.
    const mudaValor = dados.valor !== undefined && dados.valor !== atual.valor
    const [r] = await pool.query<ResultSetHeader>(
      `UPDATE contasReceber SET ? WHERE id = ? AND ${mudaValor ? `status = 'pendente'` : `status IN ('pendente', 'parcial')`}`,
      [dados, id],
    )
    if (!r.affectedRows) {
      throw new AppError(
        mudaValor
          ? 'O valor não pode ser alterado depois de um recebimento. Estorne os recebimentos antes.'
          : 'A conta mudou de status e não pode mais ser alterada.',
        409,
      )
    }
  }
  return buscarPorId(id)
}

/** Lê a conta travando a linha até o fim da transação. */
async function travarConta(conn: PoolConnection, id: number) {
  const [[conta]] = await conn.query<RowDataPacket[]>(
    'SELECT id, valor, valorRecebido, status FROM contasReceber WHERE id = ? FOR UPDATE',
    [id],
  )
  if (!conta) throw new AppError('Conta a receber não encontrada.', 404)
  return conta as unknown as SituacaoConta
}

async function emTransacao<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const resultado = await fn(conn)
    await conn.commit()
    return resultado
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

/**
 * Registra um recebimento (total ou parcial). A linha da conta fica travada
 * (FOR UPDATE) da leitura do saldo até o commit: dois recebimentos
 * simultâneos do saldo inteiro não conseguem os dois passar.
 */
export async function receber(id: number, dados: Recebimento, idUsuario?: number) {
  const dataRecebimento = dados.dataRecebimento ?? hoje()
  if (dataRecebimento > hoje()) throw new AppError('A data de recebimento não pode ser futura.')

  await emTransacao(async conn => {
    const plano = planejarRecebimento(await travarConta(conn, id), dados.valor)
    await conn.query(
      `INSERT INTO contasReceberRecebimentos (idContaReceber, valor, dataRecebimento, forma, observacao, idUsuario)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, plano.valorRecebimento, dataRecebimento, dados.forma, dados.observacao ?? null, idUsuario ?? null],
    )
    await conn.query(
      `UPDATE contasReceber SET valorRecebido = ?, status = ?, dataRecebimento = ? WHERE id = ?`,
      [plano.valorRecebido, plano.status, plano.quitou ? await ultimaData(conn, id) : null, id],
    )
  })
  return buscarPorId(id)
}

async function ultimaData(conn: PoolConnection, id: number): Promise<string | null> {
  const [[r]] = await conn.query<RowDataPacket[]>(
    'SELECT MAX(dataRecebimento) AS data FROM contasReceberRecebimentos WHERE idContaReceber = ?',
    [id],
  )
  return (r?.data as string | null) ?? null
}

/** Estorna (apaga) um recebimento e recalcula o saldo. */
export async function estornar(id: number, idRecebimento: number) {
  await emTransacao(async conn => {
    const conta = await travarConta(conn, id)
    const [[recebimento]] = await conn.query<RowDataPacket[]>(
      'SELECT id, valor FROM contasReceberRecebimentos WHERE id = ? AND idContaReceber = ?',
      [idRecebimento, id],
    )
    if (!recebimento) throw new AppError('Recebimento não encontrado.', 404)

    const plano = planejarEstorno(conta, Number(recebimento.valor))
    await conn.query('DELETE FROM contasReceberRecebimentos WHERE id = ?', [idRecebimento])
    await conn.query(
      `UPDATE contasReceber SET valorRecebido = ?, status = ?, dataRecebimento = NULL WHERE id = ?`,
      [plano.valorRecebido, plano.status, id],
    )
  })
  return buscarPorId(id)
}

/**
 * Cancela uma conta sem recebimentos. Com dinheiro já registrado, cancelar
 * esconderia uma entrada real; é preciso estornar antes. (O original deixava
 * cancelar contas parciais.)
 */
export async function cancelar(id: number) {
  const atual = await buscarPorId(id)
  if (atual.statusGravado === 'cancelado') throw new AppError('Esta conta já está cancelada.')
  if (atual.idPedido) {
    throw new AppError(`Esta conta é parcela do pedido #${atual.idPedido}. Para cancelá-la, cancele o pedido.`)
  }
  if (atual.statusGravado !== 'pendente') {
    throw new AppError('Esta conta tem recebimentos. Estorne-os antes de cancelar.')
  }
  const [r] = await pool.query<ResultSetHeader>(
    `UPDATE contasReceber SET status = 'cancelado' WHERE id = ? AND status = 'pendente' AND valorRecebido = 0`,
    [id],
  )
  if (!r.affectedRows) throw new AppError('A conta mudou de status e não pode ser cancelada.', 409)
  return buscarPorId(id)
}
