import bcrypt from 'bcryptjs'
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { AppError } from '../../utils/AppError'
import { normalizarPaginacao } from '../../utils/paginacao'
import { invalidarCacheUsuario } from '../auth/auth.service'
import type { UsuarioAtualizar, UsuarioCriar } from './usuarios.schemas'

// Nunca selecionar a coluna `senha` para devolver ao cliente
const COLUNAS = 'id, nome, email, status, created_at, updated_at'

export async function listar(filtros: { busca?: string; status?: string; page?: unknown; limit?: unknown }) {
  const { page, limit, offset } = normalizarPaginacao(filtros, 20)
  const where: string[] = []
  const params: unknown[] = []

  if (filtros.status) { where.push('status = ?'); params.push(filtros.status) }
  const busca = String(filtros.busca ?? '').trim()
  if (busca) {
    where.push('(nome LIKE ? OR email LIKE ?)')
    params.push(`%${busca}%`, `%${busca}%`)
  }
  const clausula = where.length ? `WHERE ${where.join(' AND ')}` : ''

  const [[contagem]] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM usuarios ${clausula}`, params)
  const [dados] = await pool.query<RowDataPacket[]>(
    `SELECT ${COLUNAS} FROM usuarios ${clausula} ORDER BY nome ASC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  )
  return { dados, total: Number(contagem?.total ?? 0), page, limit }
}

export async function buscarPorId(id: number) {
  const [[usuario]] = await pool.query<RowDataPacket[]>(`SELECT ${COLUNAS} FROM usuarios WHERE id = ?`, [id])
  if (!usuario) throw new AppError('Usuário não encontrado.', 404)
  return usuario
}

async function garantirEmailLivre(email: string, ignorarId?: number) {
  const [[existe]] = await pool.query<RowDataPacket[]>(
    'SELECT id FROM usuarios WHERE email = ? AND id <> ? LIMIT 1',
    [email, ignorarId ?? 0],
  )
  if (existe) throw new AppError('E-mail já cadastrado.', 409)
}

export async function criar(dados: UsuarioCriar) {
  await garantirEmailLivre(dados.email)
  const [r] = await pool.query<ResultSetHeader>('INSERT INTO usuarios SET ?', [
    { ...dados, senha: await bcrypt.hash(dados.senha, 10) },
  ])
  return buscarPorId(r.insertId)
}

export async function atualizar(id: number, dados: UsuarioAtualizar, idUsuarioLogado: number) {
  const atual = await buscarPorId(id)

  if (dados.status === 'inativo' && atual.status === 'ativo') {
    if (id === idUsuarioLogado) throw new AppError('Você não pode desativar a própria conta.')
    const [[contagem]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS ativos FROM usuarios WHERE status = 'ativo' AND id <> ?`,
      [id],
    )
    if (Number(contagem?.ativos ?? 0) === 0) throw new AppError('Não é possível desativar o último usuário ativo do sistema.')
  }
  if (dados.email && dados.email !== atual.email) await garantirEmailLivre(dados.email, id)

  const { senha, ...resto } = dados
  const alteracoes = { ...resto, ...(senha ? { senha: await bcrypt.hash(senha, 10) } : {}) }
  if (Object.keys(alteracoes).length) {
    await pool.query('UPDATE usuarios SET ? WHERE id = ?', [alteracoes, id])
    // Desativação ou troca de senha valem na hora, sem esperar o cache expirar
    if (alteracoes.status === 'inativo' || senha) invalidarCacheUsuario(id)
  }
  return buscarPorId(id)
}
