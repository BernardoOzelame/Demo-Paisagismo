import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import type { Db } from '../../config/db'
import type { NovaContaRecorrente, Recorrencia, RepositorioGeracao } from './gerador'

export function criarRepositorioMysql(db: Db): RepositorioGeracao {
  return {
    async ultimoVencimento(idRecorrencia) {
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT MAX(dataVencimento) AS ultimo FROM contasPagar WHERE idRecorrencia = ?',
        [idRecorrencia],
      )
      return (rows[0]?.ultimo as string | null) ?? null
    },

    // Não usar INSERT IGNORE (engole qualquer erro) nem ON DUPLICATE KEY (affectedRows não distingue duplicata)
    async inserirSeNaoExistir(conta: NovaContaRecorrente) {
      try {
        const [r] = await db.query<ResultSetHeader>(
          `INSERT INTO contasPagar (idRecorrencia, idCategoria, descricao, valor, dataVencimento, observacao, status)
           VALUES (?, ?, ?, ?, ?, ?, 'pendente')`,
          [conta.idRecorrencia, conta.idCategoria, conta.descricao, conta.valor, conta.dataVencimento, conta.observacao],
        )
        return r.insertId
      } catch (err) {
        if ((err as { code?: string }).code === 'ER_DUP_ENTRY') return null
        throw err
      }
    },
  }
}

export async function buscarRecorrenciasAtivas(db: Db, id?: number): Promise<Recorrencia[]> {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT id, descricao, valor, idCategoria, observacao, frequencia, diaVencimento, mesVencimento,
            diasAntecedencia, dataInicio, dataFim
       FROM contasPagarRecorrencias
      WHERE status = 'ativo' ${id ? 'AND id = ?' : ''}`,
    id ? [id] : [],
  )
  return rows as Recorrencia[]
}
