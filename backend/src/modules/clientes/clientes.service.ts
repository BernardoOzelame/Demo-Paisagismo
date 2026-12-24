import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { AppError } from '../../utils/AppError'
import { normalizarPaginacao } from '../../utils/paginacao'
import type { ClienteAtualizar, ClienteCriar, Endereco } from './clientes.schemas'

const SO_DIGITOS = (coluna: string) =>
  `REGEXP_REPLACE(COALESCE(${coluna}, ''), '[^0-9]', '')`

export async function listar(filtros: {
  busca?: string
  tipo?: string
  status?: string
  page?: unknown
  limit?: unknown
}) {
  const { page, limit, offset } = normalizarPaginacao(filtros, 50)
  const where = [`c.status <> 'excluido'`]
  const params: unknown[] = []

  if (filtros.status) { where.push('c.status = ?'); params.push(filtros.status) }
  if (filtros.tipo) { where.push('c.tipo = ?'); params.push(filtros.tipo) }

  const busca = String(filtros.busca ?? '').trim()
  if (busca) {
    const termos = ['c.nome LIKE ?', 'c.email LIKE ?']
    params.push(`%${busca}%`, `%${busca}%`)
    const digitos = busca.replace(/\D/g, '')
    if (digitos) {
      // Busca por documento/telefone ignorando a máscara digitada
      termos.push(`${SO_DIGITOS('c.cpfcnpj')} LIKE ?`, `${SO_DIGITOS('c.telefone')} LIKE ?`, `${SO_DIGITOS('c.whatsapp')} LIKE ?`)
      params.push(`%${digitos}%`, `%${digitos}%`, `%${digitos}%`)
    }
    where.push(`(${termos.join(' OR ')})`)
  }

  const clausula = where.join(' AND ')
  const [[contagem]] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM clientes c WHERE ${clausula}`,
    params,
  )
  const [dados] = await pool.query<RowDataPacket[]>(
    `SELECT c.id, c.tipo, c.nome, c.cpfcnpj, c.telefone, c.whatsapp, c.email, c.status, c.created_at,
            e.logradouro, e.numero, e.bairro, e.cidade, e.uf
       FROM clientes c
       LEFT JOIN enderecos e ON e.idCliente = c.id AND e.principal = 1 AND e.status = 'ativo'
      WHERE ${clausula}
      ORDER BY c.nome ASC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  )
  return { dados, total: Number(contagem?.total ?? 0), page, limit }
}

export async function buscarPorId(id: number) {
  const [[cliente]] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM clientes WHERE id = ? AND status <> 'excluido'`,
    [id],
  )
  if (!cliente) throw new AppError('Cliente não encontrado.', 404)

  const [enderecos] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM enderecos WHERE idCliente = ? AND status = 'ativo' ORDER BY principal DESC, id ASC`,
    [id],
  )
  const [projetos] = await pool.query<RowDataPacket[]>(
    `SELECT p.id, p.nome, p.status
       FROM clientesProjetos cp
       JOIN projetos p ON p.id = cp.idProjeto
      WHERE cp.idCliente = ? AND p.status <> 'excluido'
      ORDER BY p.created_at DESC, p.id DESC`,
    [id],
  )
  return { ...cliente, enderecos, projetos }
}

async function inserirEnderecos(conn: PoolConnection, idCliente: number, enderecos: Endereco[]) {
  for (const [i, { id: _id, ...endereco }] of enderecos.entries()) {
    await conn.query('INSERT INTO enderecos SET ?', [{ ...endereco, idCliente, principal: i === 0 }])
  }
}

export async function criar(dados: ClienteCriar) {
  const { enderecos, ...cliente } = dados
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const [r] = await conn.query<ResultSetHeader>('INSERT INTO clientes SET ?', [cliente])
    await inserirEnderecos(conn, r.insertId, enderecos)
    await conn.commit()
    return buscarPorId(r.insertId)
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

export async function atualizar(id: number, dados: ClienteAtualizar) {
  await buscarPorId(id)
  const { enderecos, ...cliente } = dados
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    if (Object.keys(cliente).length) {
      await conn.query('UPDATE clientes SET ? WHERE id = ?', [cliente, id])
    }

    if (enderecos) {
      // Endereços ausentes da lista são marcados como excluídos (soft delete);
      // os enviados com id são atualizados e os sem id, inseridos.
      const idsMantidos = enderecos.flatMap(e => (e.id ? [e.id] : []))
      await conn.query(
        `UPDATE enderecos SET status = 'excluido', principal = 0
          WHERE idCliente = ? ${idsMantidos.length ? 'AND id NOT IN (?)' : ''}`,
        idsMantidos.length ? [id, idsMantidos] : [id],
      )
      for (const [i, { id: idEndereco, ...endereco }] of enderecos.entries()) {
        const valores = { ...endereco, principal: i === 0, status: 'ativo' }
        if (idEndereco) {
          // O filtro por idCliente impede alterar endereço de outro cliente
          await conn.query('UPDATE enderecos SET ? WHERE id = ? AND idCliente = ?', [valores, idEndereco, id])
        } else {
          await conn.query('INSERT INTO enderecos SET ?', [{ ...valores, idCliente: id }])
        }
      }
    }
    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
  return buscarPorId(id)
}

/** Exclusão lógica: preserva o histórico. */
export async function excluir(id: number) {
  await buscarPorId(id)
  await pool.query(`UPDATE clientes SET status = 'excluido' WHERE id = ?`, [id])
}
