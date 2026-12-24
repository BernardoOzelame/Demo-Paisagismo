import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { env } from '../../config/env'
import { AppError } from '../../utils/AppError'
import { hojeNoFuso } from '../../utils/datas'
import { normalizarPaginacao } from '../../utils/paginacao'
import { validar } from '../../utils/validacao'
import { gerarContas, type ResultadoGeracao } from './gerador'
import { buscarRecorrenciasAtivas, criarRepositorioMysql } from './recorrencias.repository'
import { type RecorrenciaAtualizar, type RecorrenciaDados, recorrenciaSchema } from './recorrencias.schemas'

const SELECT_RECORRENCIA = `
  SELECT r.*, cat.nome AS categoriaNome,
         (SELECT COUNT(*) FROM contasPagar cp WHERE cp.idRecorrencia = r.id) AS contasGeradasCount,
         (SELECT MAX(cp.dataVencimento) FROM contasPagar cp WHERE cp.idRecorrencia = r.id) AS ultimaGeracao
    FROM contasPagarRecorrencias r
    LEFT JOIN categorias cat ON cat.id = r.idCategoria`

export async function listar(filtros: { status?: string; page?: unknown; limit?: unknown }) {
  const { page, limit, offset } = normalizarPaginacao(filtros, 50)
  const where = filtros.status ? 'WHERE r.status = ?' : ''
  const params = filtros.status ? [filtros.status] : []

  const [[contagem]] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM contasPagarRecorrencias r ${where}`,
    params,
  )
  const [dados] = await pool.query<RowDataPacket[]>(
    `${SELECT_RECORRENCIA} ${where} ORDER BY r.descricao ASC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  )
  return { dados, total: Number(contagem?.total ?? 0), page, limit }
}

export async function buscarPorId(id: number) {
  const [[row]] = await pool.query<RowDataPacket[]>(`${SELECT_RECORRENCIA} WHERE r.id = ?`, [id])
  if (!row) throw new AppError('Recorrência não encontrada.', 404)
  return row
}

export async function criar(dados: RecorrenciaDados) {
  const [r] = await pool.query<ResultSetHeader>('INSERT INTO contasPagarRecorrencias SET ?', [dados])
  return buscarPorId(r.insertId)
}

const CAMPOS_EDITAVEIS = [
  'descricao', 'valor', 'frequencia', 'diaVencimento', 'mesVencimento', 'diasAntecedencia',
  'dataInicio', 'dataFim', 'idCategoria', 'observacao', 'status',
] as const

export async function atualizar(id: number, alteracoes: RecorrenciaAtualizar) {
  const atual = await buscarPorId(id)
  const base = Object.fromEntries(CAMPOS_EDITAVEIS.map(c => [c, atual[c]]))
  const dados = validar(recorrenciaSchema, { ...base, ...alteracoes })
  await pool.query('UPDATE contasPagarRecorrencias SET ? WHERE id = ?', [dados, id])
  return buscarPorId(id)
}

/** As contas já geradas permanecem (FK com ON DELETE SET NULL). */
export async function excluir(id: number) {
  await buscarPorId(id)
  await pool.query('DELETE FROM contasPagarRecorrencias WHERE id = ?', [id])
}

/** Usado pelo cron, pela inicialização e pelo botão "gerar agora". */
export async function gerarContasPendentes(id?: number): Promise<ResultadoGeracao> {
  const hoje = hojeNoFuso(env().APP_TIMEZONE)
  const recorrencias = await buscarRecorrenciasAtivas(pool, id)
  const resultado = await gerarContas(recorrencias, hoje, criarRepositorioMysql(pool))
  for (const e of resultado.erros) {
    console.error(`[recorrencias] falha na recorrência #${e.idRecorrencia} (${e.descricao}): ${e.erro}`)
  }
  return resultado
}
