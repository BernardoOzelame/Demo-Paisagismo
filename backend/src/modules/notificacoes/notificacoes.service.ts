import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { AppError } from '../../utils/AppError'
import { normalizarPaginacao } from '../../utils/paginacao'
import type { NotificacaoListar } from './notificacoes.schemas'

// UNIX_TIMESTAMP usa o fuso da sessão, o mesmo do NOW() que gravou: o instante sai exato.
const iso = (segundos: unknown) => (segundos == null ? null : new Date(Number(segundos) * 1000).toISOString())

interface LinhaNotificacao extends RowDataPacket {
  id: number
  lida: number
  criadoTs: string | null
  resolvidaTs: string | null
  lidaTs: string | null
}

export async function listar(idUsuario: number, filtros: NotificacaoListar) {
  const { page, limit, offset } = normalizarPaginacao(filtros, 20)
  const where: string[] = []
  const params: unknown[] = [idUsuario]

  if (filtros.status !== 'todas') { where.push('n.status = ?'); params.push(filtros.status) }
  if (filtros.lida === true) where.push('l.idNotificacao IS NOT NULL')
  if (filtros.lida === false) where.push('l.idNotificacao IS NULL')
  const clausula = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const de = `
    FROM notificacoes n
    LEFT JOIN notificacoesLeituras l ON l.idNotificacao = n.id AND l.idUsuario = ?`

  const [[contagem]] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total ${de} ${clausula}`, params)
  const [linhas] = await pool.query<LinhaNotificacao[]>(
    `SELECT n.id, n.tipo, n.severidade, n.titulo, n.mensagem, n.entidade, n.idEntidade, n.link, n.status,
            UNIX_TIMESTAMP(n.created_at) AS criadoTs,
            UNIX_TIMESTAMP(n.resolvida_em) AS resolvidaTs,
            UNIX_TIMESTAMP(l.lida_em) AS lidaTs,
            (l.idNotificacao IS NOT NULL) AS lida
       ${de} ${clausula}
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  )
  const dados = linhas.map(({ criadoTs, resolvidaTs, lidaTs, lida, ...n }) => ({
    ...n,
    created_at: iso(criadoTs),
    resolvida_em: iso(resolvidaTs),
    lida: Boolean(Number(lida)),
    lida_em: iso(lidaTs),
  }))
  return { dados, total: Number(contagem?.total ?? 0), page, limit }
}

export async function resumo(idUsuario: number) {
  const [[r]] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS totalAtivas,
            COALESCE(SUM(l.idNotificacao IS NULL), 0) AS naoLidas,
            COALESCE(SUM(l.idNotificacao IS NULL AND n.severidade = 'critico'), 0) AS criticasNaoLidas
       FROM notificacoes n
       LEFT JOIN notificacoesLeituras l ON l.idNotificacao = n.id AND l.idUsuario = ?
      WHERE n.status = 'ativa'`,
    [idUsuario],
  )
  return {
    naoLidas: Number(r?.naoLidas ?? 0),
    criticasNaoLidas: Number(r?.criticasNaoLidas ?? 0),
    totalAtivas: Number(r?.totalAtivas ?? 0),
  }
}

export async function marcarComoLida(id: number, idUsuario: number) {
  const [r] = await pool.query<ResultSetHeader>(
    `INSERT INTO notificacoesLeituras (idNotificacao, idUsuario, lida_em)
     SELECT n.id, ?, NOW() FROM notificacoes n WHERE n.id = ?
     ON DUPLICATE KEY UPDATE lida_em = notificacoesLeituras.lida_em`,
    [idUsuario, id],
  )
  if (!r.affectedRows) {
    const [[existe]] = await pool.query<RowDataPacket[]>('SELECT id FROM notificacoes WHERE id = ?', [id])
    if (!existe) throw new AppError('Notificação não encontrada.', 404)
  }
  return { id, lida: true }
}

export async function marcarTodasComoLidas(idUsuario: number) {
  const [r] = await pool.query<ResultSetHeader>(
    `INSERT INTO notificacoesLeituras (idNotificacao, idUsuario, lida_em)
     SELECT n.id, ?, NOW()
       FROM notificacoes n
       LEFT JOIN notificacoesLeituras l ON l.idNotificacao = n.id AND l.idUsuario = ?
      WHERE n.status = 'ativa' AND l.idNotificacao IS NULL
     ON DUPLICATE KEY UPDATE lida_em = notificacoesLeituras.lida_em`,
    [idUsuario, idUsuario],
  )
  return { marcadas: r.affectedRows }
}
