import bcrypt from 'bcryptjs'
import jwt, { type SignOptions } from 'jsonwebtoken'
import type { RowDataPacket } from 'mysql2'
import { pool } from '../../config/db'
import { env } from '../../config/env'
import { AppError } from '../../utils/AppError'

export interface UsuarioToken {
  id: number
  nome: string
  email: string
}

interface UsuarioRow extends RowDataPacket, UsuarioToken {
  senha: string
}

// Hash fictício quando o e-mail não existe: evita enumeração de e-mails pelo tempo de resposta.
const HASH_FICTICIO = bcrypt.hashSync(`nao-existe-${Date.now()}`, 10)

export async function login(email: string, senha: string) {
  const [rows] = await pool.query<UsuarioRow[]>(
    `SELECT id, nome, email, senha FROM usuarios WHERE email = ? AND status = 'ativo' LIMIT 1`,
    [email],
  )
  const usuario = rows[0]
  const senhaOk = await bcrypt.compare(senha, usuario?.senha ?? HASH_FICTICIO)

  if (!usuario || !senhaOk) {
    console.warn(`[auth] login recusado para ${email}`)
    throw new AppError('E-mail ou senha incorretos.', 401)
  }

  const dados: UsuarioToken = { id: usuario.id, nome: usuario.nome, email: usuario.email }
  const token = jwt.sign(dados, env().JWT_SECRET, {
    expiresIn: env().JWT_EXPIRES_IN as SignOptions['expiresIn'],
  })
  return { token, usuario: dados }
}

interface StatusRow extends RowDataPacket {
  status: string
}

const TTL_CACHE_MS = 30_000
const cacheStatus = new Map<number, { ativo: boolean; expiraEm: number }>()

export function invalidarCacheUsuario(id: number) {
  cacheStatus.delete(id)
}

export async function usuarioAtivo(id: number): Promise<boolean> {
  const agora = Date.now()
  const cacheado = cacheStatus.get(id)
  if (cacheado && cacheado.expiraEm > agora) return cacheado.ativo

  const [rows] = await pool.query<StatusRow[]>('SELECT status FROM usuarios WHERE id = ?', [id])
  const ativo = rows[0]?.status === 'ativo'
  cacheStatus.set(id, { ativo, expiraEm: agora + TTL_CACHE_MS })
  return ativo
}
