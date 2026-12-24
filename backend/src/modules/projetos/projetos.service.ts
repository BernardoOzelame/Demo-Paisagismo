import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { env } from '../../config/env'
import { AppError } from '../../utils/AppError'
import { hojeNoFuso } from '../../utils/datas'
import { normalizarPaginacao } from '../../utils/paginacao'
import { type ContaDoProjeto, resumirFinanceiro } from './financeiro'
import type { ProjetoAtualizar, ProjetoCriar, ProjetoListar } from './projetos.schemas'
import { planejarStatus, type StatusProjeto, transicoesPermitidas, validarDatas } from './status'

const hoje = () => hojeNoFuso(env().APP_TIMEZONE)

const COLUNAS = `p.id, p.nome, p.descricao, p.orcamento, p.status, p.dataInicio, p.dataPrevistaFim, p.dataFim,
  p.cep, p.logradouro, p.numero, p.complemento, p.bairro, p.cidade, p.uf, p.created_at, p.updated_at`

const CLIENTES_ATIVOS = `
  FROM clientesProjetos cp
  JOIN clientes c ON c.id = cp.idCliente
 WHERE cp.idProjeto = p.id AND c.status <> 'excluido'`

export interface Projeto extends RowDataPacket {
  id: number
  nome: string
  status: StatusProjeto
  dataInicio: string | null
  dataPrevistaFim: string | null
  dataFim: string | null
}

export async function listar(filtros: ProjetoListar) {
  const { page, limit, offset } = normalizarPaginacao(filtros, 20)
  const where = [`p.status <> 'excluido'`]
  const params: unknown[] = []

  if (filtros.status) { where.push('p.status = ?'); params.push(filtros.status) }
  if (filtros.idCliente) {
    where.push('EXISTS (SELECT 1 FROM clientesProjetos cpf WHERE cpf.idProjeto = p.id AND cpf.idCliente = ?)')
    params.push(filtros.idCliente)
  }
  const busca = String(filtros.busca ?? '').trim()
  if (busca) {
    // Nome do projeto, cidade/bairro da obra ou nome de algum cliente
    where.push(`(p.nome LIKE ? OR p.cidade LIKE ? OR p.bairro LIKE ? OR EXISTS (SELECT 1 ${CLIENTES_ATIVOS} AND c.nome LIKE ?))`)
    params.push(`%${busca}%`, `%${busca}%`, `%${busca}%`, `%${busca}%`)
  }

  const clausula = where.join(' AND ')
  const [[contagem]] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM projetos p WHERE ${clausula}`,
    params,
  )
  const [dados] = await pool.query<RowDataPacket[]>(
    `SELECT ${COLUNAS},
            (SELECT c.nome ${CLIENTES_ATIVOS} ORDER BY c.nome ASC, c.id ASC LIMIT 1) AS clienteNome,
            (SELECT COUNT(*) ${CLIENTES_ATIVOS}) AS totalClientes
       FROM projetos p
      WHERE ${clausula}
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  )
  return { dados, total: Number(contagem?.total ?? 0), page, limit }
}

async function buscarProjeto(id: number, conn: Pick<PoolConnection, 'query'> = pool, travar = false) {
  const [[projeto]] = await conn.query<Projeto[]>(
    `SELECT ${COLUNAS} FROM projetos p WHERE p.id = ? AND p.status <> 'excluido'${travar ? ' FOR UPDATE' : ''}`,
    [id],
  )
  if (!projeto) throw new AppError('Projeto não encontrado.', 404)
  return projeto
}

export async function buscarPorId(id: number) {
  const projeto = await buscarProjeto(id)
  const dataHoje = hoje()

  const [clientes] = await pool.query<RowDataPacket[]>(
    `SELECT c.id, c.nome, c.telefone, c.whatsapp, c.email, c.status
       FROM clientesProjetos cp
       JOIN clientes c ON c.id = cp.idCliente
      WHERE cp.idProjeto = ? AND c.status <> 'excluido'
      ORDER BY c.nome ASC, c.id ASC`,
    [id],
  )

  const [contasReceber] = await pool.query<(RowDataPacket & ContaDoProjeto)[]>(
    `SELECT cr.id, cr.descricao, cr.valor, cr.valorRecebido,
            ROUND(cr.valor - cr.valorRecebido, 2) AS saldo, cr.dataVencimento, cr.dataRecebimento,
            CASE WHEN cr.status IN ('pendente', 'parcial') AND cr.dataVencimento < ? THEN 'atrasado'
                 ELSE cr.status END AS status,
            cr.status AS statusGravado,
            cr.idCliente, cli.nome AS clienteNome
       FROM contasReceber cr
       LEFT JOIN clientes cli ON cli.id = cr.idCliente
      WHERE cr.idProjeto = ?
      ORDER BY cr.dataVencimento ASC, cr.id ASC`,
    [dataHoje, id],
  )

  return {
    ...projeto,
    clientes,
    contasReceber,
    financeiro: resumirFinanceiro(contasReceber, dataHoje),
    transicoesPermitidas: transicoesPermitidas(projeto.status),
  }
}

/**
 * Todos os clientes informados precisam existir e não estar excluídos. O
 * original ignorava em silêncio os inválidos (INSERT ... WHERE EXISTS), e o
 * usuário salvava achando que o vínculo existia.
 */
async function garantirClientes(conn: PoolConnection, ids: number[]) {
  if (!ids.length) return
  const [linhas] = await conn.query<RowDataPacket[]>(
    'SELECT id, status FROM clientes WHERE id IN (?) FOR SHARE',
    [ids],
  )
  const porId = new Map(linhas.map(l => [Number(l.id), String(l.status)]))
  const inexistente = ids.find(id => !porId.has(id))
  if (inexistente) throw new AppError(`Cliente ${inexistente} não encontrado.`, 404)
  const excluido = ids.find(id => porId.get(id) === 'excluido')
  if (excluido) throw new AppError(`O cliente ${excluido} foi excluído e não pode ser vinculado.`, 400)
}

async function sincronizarClientes(conn: PoolConnection, idProjeto: number, ids: number[]) {
  await garantirClientes(conn, ids)
  if (ids.length) {
    await conn.query('DELETE FROM clientesProjetos WHERE idProjeto = ? AND idCliente NOT IN (?)', [idProjeto, ids])
    await conn.query(
      'INSERT IGNORE INTO clientesProjetos (idCliente, idProjeto) VALUES ?',
      [ids.map(idCliente => [idCliente, idProjeto])],
    )
  } else {
    await conn.query('DELETE FROM clientesProjetos WHERE idProjeto = ?', [idProjeto])
  }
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

export async function criar(dados: ProjetoCriar) {
  const { idClientes, ...projeto } = dados
  validarDatas({ dataInicio: projeto.dataInicio ?? null, dataPrevistaFim: projeto.dataPrevistaFim ?? null })
  const id = await emTransacao(async conn => {
    const [r] = await conn.query<ResultSetHeader>('INSERT INTO projetos SET ?', [projeto])
    await sincronizarClientes(conn, r.insertId, idClientes)
    return r.insertId
  })
  return buscarPorId(id)
}

export async function atualizar(id: number, dados: ProjetoAtualizar) {
  const { idClientes, ...projeto } = dados
  await emTransacao(async conn => {
    const atual = await buscarProjeto(id, conn, true)
    // A regra vale para o resultado final: mudar só uma das datas também conta
    validarDatas({
      dataInicio: projeto.dataInicio !== undefined ? projeto.dataInicio ?? null : atual.dataInicio,
      dataPrevistaFim: projeto.dataPrevistaFim !== undefined ? projeto.dataPrevistaFim ?? null : atual.dataPrevistaFim,
    })
    if (Object.keys(projeto).length) {
      await conn.query('UPDATE projetos SET ? WHERE id = ?', [projeto, id])
    }
    if (idClientes) await sincronizarClientes(conn, id, idClientes)
  })
  return buscarPorId(id)
}

export async function alterarStatus(id: number, novo: StatusProjeto) {
  await emTransacao(async conn => {
    const atual = await buscarProjeto(id, conn, true)
    const plano = planejarStatus(atual.status, novo, atual, hoje())
    await conn.query(
      'UPDATE projetos SET status = ?, dataInicio = ?, dataFim = ? WHERE id = ?',
      [plano.status, plano.dataInicio, plano.dataFim, id],
    )
  })
  return buscarPorId(id)
}

/**
 * Exclusão lógica. Bloqueada enquanto houver contas a receber com saldo em
 * aberto: o projeto sumiria das telas com dinheiro ainda a cobrar. Os
 * vínculos com clientes são mantidos (o original os apagava fisicamente,
 * perdendo o histórico).
 */
export async function excluir(id: number) {
  await emTransacao(async conn => {
    await buscarProjeto(id, conn, true)
    const [[aberto]] = await conn.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS n FROM contasReceber
        WHERE idProjeto = ? AND status IN ('pendente', 'parcial') AND valor > valorRecebido`,
      [id],
    )
    if (Number(aberto?.n ?? 0) > 0) {
      throw new AppError(
        'Este projeto tem contas a receber em aberto. Receba ou cancele essas contas antes de excluir.',
        400,
      )
    }
    await conn.query(`UPDATE projetos SET status = 'excluido' WHERE id = ?`, [id])
  })
}

/** Garante que o projeto existe e não foi excluído (usado por contas a receber). */
export async function garantirProjetoValido(idProjeto: number | null | undefined) {
  if (!idProjeto) return
  const [[projeto]] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM projetos WHERE id = ? AND status <> 'excluido'`,
    [idProjeto],
  )
  if (!projeto) throw new AppError('Projeto não encontrado.', 404)
}
