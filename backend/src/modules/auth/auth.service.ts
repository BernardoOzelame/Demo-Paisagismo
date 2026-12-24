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

// Hash de uma senha aleatória, usado quando o e-mail não existe. Comparar
// contra ele mantém o tempo de resposta parecido nos dois casos e evita que
// um atacante descubra quais e-mails estão cadastrados medindo a latência.
const HASH_FICTICIO = bcrypt.hashSync(`nao-existe-${Date.now()}`, 10)

export async function login(email: string, senha: string) {
  const [rows] = await pool.query<UsuarioRow[]>(
    `SELECT id, nome, email, senha FROM usuarios WHERE email = ? AND status = 'ativo' LIMIT 1`,
    [email],
  )
  const usuario = rows[0]
  const senhaOk = await bcrypt.compare(senha, usuario?.senha ?? HASH_FICTICIO)

  if (!usuario || !senhaOk) {
    // Nunca logar a senha (o original fazia console.log da senha em texto puro).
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

/** Chamado ao desativar um usuário ou trocar a senha: o efeito é imediato. */
export function invalidarCacheUsuario(id: number) {
  cacheStatus.delete(id)
}

/** Confere se o usuário do token continua ativo (com cache curto). */
export async function usuarioAtivo(id: number): Promise<boolean> {
  const agora = Date.now()
  const cacheado = cacheStatus.get(id)
  if (cacheado && cacheado.expiraEm > agora) return cacheado.ativo

  const [rows] = await pool.query<StatusRow[]>('SELECT status FROM usuarios WHERE id = ?', [id])
  const ativo = rows[0]?.status === 'ativo'
  cacheStatus.set(id, { ativo, expiraEm: agora + TTL_CACHE_MS })
  return ativo
}
