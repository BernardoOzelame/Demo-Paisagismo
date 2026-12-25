import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { env } from '../../config/env'
import { AppError } from '../../utils/AppError'
import { hojeNoFuso } from '../../utils/datas'
import { normalizarPaginacao } from '../../utils/paginacao'
import type { ContaAtualizar, ContaCriar, ContaListar } from './contasPagar.schemas'

const hoje = () => hojeNoFuso(env().APP_TIMEZONE)

/**
 * "Atrasado" é derivado, não gravado. O original fazia dois UPDATEs em massa
 * a cada GET da listagem para manter a coluna em dia — uma leitura que
 * escrevia no banco, sujeita a corrida e cada vez mais lenta.
 */
const SELECT_CONTA = `
  SELECT cp.id, cp.descricao, cp.valor, cp.dataVencimento, cp.dataPagamento,
         CASE WHEN cp.status = 'pendente' AND cp.dataVencimento < ? THEN 'atrasado' ELSE cp.status END AS status,
         cp.idCategoria, cat.nome AS categoriaNome,
         cp.idRecorrencia, rec.descricao AS recorrenciaDescricao,
         cp.observacao, cp.created_at, cp.updated_at
    FROM contasPagar cp
    LEFT JOIN categorias cat ON cat.id = cp.idCategoria
    LEFT JOIN contasPagarRecorrencias rec ON rec.id = cp.idRecorrencia`

export interface Conta extends RowDataPacket {
  id: number
  status: 'pendente' | 'atrasado' | 'pago' | 'cancelado'
  dataVencimento: string
}

export async function listar(filtros: ContaListar) {
  const { page, limit, offset } = normalizarPaginacao(filtros, 20)
  const dataHoje = hoje()
  const where = ['1 = 1']
  const params: unknown[] = []

  switch (filtros.status) {
    case 'emAberto':
      where.push(`cp.status = 'pendente'`)
      break
    case 'atrasado':
      where.push(`cp.status = 'pendente' AND cp.dataVencimento < ?`)
      params.push(dataHoje)
      break
    case 'pendente':
      where.push(`cp.status = 'pendente' AND cp.dataVencimento >= ?`)
      params.push(dataHoje)
      break
    case 'pago':
    case 'cancelado':
      where.push('cp.status = ?')
      params.push(filtros.status)
      break
  }

  if (filtros.idCategoria) { where.push('cp.idCategoria = ?'); params.push(filtros.idCategoria) }
  if (filtros.dataInicio) { where.push('cp.dataVencimento >= ?'); params.push(filtros.dataInicio) }
  if (filtros.dataFim) { where.push('cp.dataVencimento <= ?'); params.push(filtros.dataFim) }

  const busca = String(filtros.busca ?? '').trim()
  if (busca) {
    where.push(`(cp.descricao LIKE ? OR cat.nome LIKE ?)`)
    params.push(`%${busca}%`, `%${busca}%`)
  }

  const clausula = where.join(' AND ')
  const [[contagem]] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM contasPagar cp
       LEFT JOIN categorias cat ON cat.id = cp.idCategoria
      WHERE ${clausula}`,
    params,
  )
  const [dados] = await pool.query<Conta[]>(
    `${SELECT_CONTA} WHERE ${clausula} ORDER BY cp.dataVencimento ASC, cp.id ASC LIMIT ? OFFSET ?`,
    [dataHoje, ...params, limit, offset],
  )
  return { dados, total: Number(contagem?.total ?? 0), page, limit }
}

export async function buscarPorId(id: number): Promise<Conta> {
  const [[conta]] = await pool.query<Conta[]>(`${SELECT_CONTA} WHERE cp.id = ?`, [hoje(), id])
  if (!conta) throw new AppError('Conta a pagar não encontrada.', 404)
  return conta
}

export async function criar(dados: ContaCriar) {
  const [r] = await pool.query<ResultSetHeader>('INSERT INTO contasPagar SET ?', [dados])
  return buscarPorId(r.insertId)
}

function garantirEditavel(conta: Conta) {
  if (conta.status === 'pago') throw new AppError('Esta conta está paga e não pode ser alterada.')
  if (conta.status === 'cancelado') throw new AppError('Esta conta está cancelada e não pode ser alterada.')
}

export async function atualizar(id: number, dados: ContaAtualizar) {
  garantirEditavel(await buscarPorId(id))
  if (Object.keys(dados).length) {
    // O WHERE repete a regra: evita alterar uma conta quitada entre a leitura e a escrita
    const [r] = await pool.query<ResultSetHeader>(
      `UPDATE contasPagar SET ? WHERE id = ? AND status = 'pendente'`,
      [dados, id],
    )
    if (!r.affectedRows) throw new AppError('A conta mudou de status e não pode mais ser alterada.', 409)
  }
  return buscarPorId(id)
}

export async function quitar(id: number, dataPagamento?: string | null) {
  garantirEditavel(await buscarPorId(id))
  const [r] = await pool.query<ResultSetHeader>(
    `UPDATE contasPagar SET status = 'pago', dataPagamento = ? WHERE id = ? AND status = 'pendente'`,
    [dataPagamento ?? hoje(), id],
  )
  if (!r.affectedRows) throw new AppError('Conta já foi paga ou está cancelada.', 409)
  return buscarPorId(id)
}

/** Correção: o original permitia cancelar uma conta já paga. */
export async function cancelar(id: number) {
  garantirEditavel(await buscarPorId(id))
  const [r] = await pool.query<ResultSetHeader>(
    `UPDATE contasPagar SET status = 'cancelado' WHERE id = ? AND status = 'pendente'`,
    [id],
  )
  if (!r.affectedRows) throw new AppError('Conta já foi paga ou está cancelada.', 409)
  return buscarPorId(id)
}
