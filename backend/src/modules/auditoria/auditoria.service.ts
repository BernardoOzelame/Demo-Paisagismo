import type { Request } from 'express'
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool, type Db } from '../../config/db'
import { normalizarPaginacao } from '../../utils/paginacao'
import { RECURSOS } from './rotas'
import {
  diff,
  filtrarCampos,
  limitarJson,
  limparExtras,
  MAX_USER_AGENT,
  rotulo,
  truncar,
} from './sanitizacao'
import type { AuditoriaListar } from './auditoria.schemas'

export interface Contexto {
  idUsuario?: number | null
  ip?: string | null
  userAgent?: string | null
}

export interface Evento extends Contexto {
  acao: string
  entidade: string
  idEntidade?: number | null
  /** Linhas cruas: só os campos da lista branca da entidade são gravados. */
  antes?: Record<string, unknown> | null
  depois?: Record<string, unknown> | null
  /** Escalares extras (ids gerados etc.), truncados. */
  extras?: Record<string, unknown>
  resumo?: string | null
}

/** IP e user agent da requisição. req.ip respeita o `trust proxy` do app (não lê x-forwarded-for cru). */
export function contextoDe(req: Request): Contexto {
  const ua = req.get('user-agent')
  return {
    idUsuario: req.usuario?.id ?? null,
    ip: req.ip ? truncar(req.ip, 45) : null,
    userAgent: ua ? truncar(ua, MAX_USER_AGENT) : null,
  }
}

/** Monta o registro a gravar (puro; exportado para teste). */
export function montarRegistro(e: Evento) {
  const antes = filtrarCampos(e.entidade, e.antes)
  const depois = filtrarCampos(e.entidade, e.depois)
  const d = diff(antes, depois)
  const extras = limparExtras(e.extras)
  // Troca de senha: só o fato, nunca o valor nem o hash.
  const senhaAntes = e.antes?.senha
  const senhaDepois = e.depois?.senha
  if (e.entidade === 'usuario' && senhaAntes && senhaDepois && senhaAntes !== senhaDepois) extras.senhaAlterada = true

  const detalhes = limitarJson({ ...(d ?? {}), ...extras })
  return {
    idUsuario: e.idUsuario ?? null,
    acao: truncar(e.acao, 40),
    entidade: truncar(e.entidade, 40),
    idEntidade: e.idEntidade ?? null,
    resumo: e.resumo !== undefined ? (e.resumo ? truncar(e.resumo, 255) : null) : rotulo(e.depois, e.antes),
    detalhes: detalhes ? JSON.stringify(detalhes) : null,
    ip: e.ip ? truncar(e.ip, 45) : null,
    userAgent: e.userAgent ? truncar(e.userAgent, MAX_USER_AGENT) : null,
  }
}

/**
 * Grava um evento. NUNCA lança: auditoria com problema não pode derrubar a
 * operação que ela descreve (o original lançava depois do commit e o usuário
 * recebia 500 numa operação concluída). Aceita a conexão de uma transação
 * para gravar junto da operação; aí um erro aqui não aborta a transação
 * (o INSERT simplesmente falha e é registrado no log).
 */
export async function registrar(evento: Evento, db: Db = pool): Promise<boolean> {
  try {
    await db.query('INSERT INTO auditoria SET ?', [montarRegistro(evento)])
    return true
  } catch (err) {
    console.error(`[auditoria] falha ao registrar ${evento.acao} ${evento.entidade}#${evento.idEntidade ?? '-'}:`, (err as Error).message)
    return false
  }
}

/** Linha atual de um registro auditável (com `senha` só para detectar troca; nunca é gravada). */
export async function lerInstantaneo(tabela: string, id: number): Promise<Record<string, unknown> | null> {
  if (!Object.values(RECURSOS).some(r => r.tabela === tabela)) return null
  try {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM ?? WHERE id = ?', [tabela, id])
    return rows[0] ?? null
  } catch (err) {
    console.error(`[auditoria] falha ao ler ${tabela}#${id}:`, (err as Error).message)
    return null
  }
}

const SELECT_LISTA = `
  SELECT a.id, a.idUsuario, u.nome AS nomeUsuario, a.acao, a.entidade, a.idEntidade,
         a.resumo, a.detalhes, a.ip, a.userAgent, a.criadoEm
    FROM auditoria a
    LEFT JOIN usuarios u ON u.id = a.idUsuario`

export async function listar(filtros: AuditoriaListar) {
  const { page, limit, offset } = normalizarPaginacao(filtros, 30)
  const where: string[] = []
  const params: unknown[] = []
  if (filtros.entidade) { where.push('a.entidade = ?'); params.push(filtros.entidade) }
  if (filtros.idEntidade) { where.push('a.idEntidade = ?'); params.push(filtros.idEntidade) }
  if (filtros.idUsuario) { where.push('a.idUsuario = ?'); params.push(filtros.idUsuario) }
  if (filtros.acao) { where.push('a.acao = ?'); params.push(filtros.acao) }
  // Faixa semiaberta: usa o índice de criadoEm e inclui o dia final inteiro.
  if (filtros.dataInicio) { where.push('a.criadoEm >= ?'); params.push(filtros.dataInicio) }
  if (filtros.dataFim) { where.push('a.criadoEm < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(filtros.dataFim) }
  const clausula = where.length ? `WHERE ${where.join(' AND ')}` : ''

  const [[contagem]] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM auditoria a ${clausula}`, params)
  const [dados] = await pool.query<RowDataPacket[]>(
    `${SELECT_LISTA} ${clausula} ORDER BY a.criadoEm DESC, a.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  )
  return { dados, total: Number(contagem?.total ?? 0), page, limit }
}

/** Histórico de um registro (mais recentes primeiro). */
export async function historico(entidade: string, idEntidade: number, limite = 100) {
  const [dados] = await pool.query<RowDataPacket[]>(
    `${SELECT_LISTA} WHERE a.entidade = ? AND a.idEntidade = ? ORDER BY a.criadoEm DESC, a.id DESC LIMIT ?`,
    [entidade, idEntidade, limite],
  )
  return dados
}

/**
 * Apaga registros com mais de `dias` dias, em lotes (evita um DELETE enorme
 * travando a tabela). Devolve quantos foram apagados.
 */
export async function expurgar(dias: number, lote = 5000): Promise<number> {
  let total = 0
  for (;;) {
    const [r] = await pool.query<ResultSetHeader>(
      'DELETE FROM auditoria WHERE criadoEm < (NOW() - INTERVAL ? DAY) ORDER BY id LIMIT ?',
      [dias, lote],
    )
    total += r.affectedRows
    if (r.affectedRows < lote) return total
  }
}
