import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { env } from '../../config/env'
import { hojeNoFuso } from '../../utils/datas'
import {
  DIAS_ANTECEDENCIA_PAGAR,
  regraContasPagar,
  regraContasReceber,
  regraEstoqueBaixo,
  somarDias,
  type ContaPagarLinha,
  type ContaReceberLinha,
  type NotificacaoDesejada,
  type ProdutoLinha,
} from './regras'

export interface ResultadoReavaliacao {
  criadas: number
  atualizadas: number
  resolvidas: number
  ativas: number
}

interface NotificacaoAtiva extends RowDataPacket {
  id: number
  chave: string
  tipo: string
  severidade: string
  titulo: string
  mensagem: string | null
  entidade: string | null
  idEntidade: number | null
  link: string | null
}

const CAMPOS_COMPARADOS = ['tipo', 'severidade', 'titulo', 'mensagem', 'entidade', 'idEntidade', 'link'] as const

function mudou(atual: NotificacaoAtiva, desejada: NotificacaoDesejada) {
  return CAMPOS_COMPARADOS.some(c => String(atual[c] ?? '') !== String(desejada[c] ?? ''))
}

/** Consulta só o que pode gerar aviso: itens pendentes e estoque no limite. */
async function coletarDesejadas(hoje: string): Promise<NotificacaoDesejada[]> {
  const [contasPagar] = await pool.query<(ContaPagarLinha & RowDataPacket)[]>(
    `SELECT cp.id, cp.descricao, cp.valor, cp.dataVencimento, cat.nome AS categoriaNome
       FROM contasPagar cp
       LEFT JOIN categorias cat ON cat.id = cp.idCategoria
      WHERE cp.status = 'pendente' AND cp.dataVencimento <= ?`,
    [somarDias(hoje, DIAS_ANTECEDENCIA_PAGAR)],
  )
  const [contasReceber] = await pool.query<(ContaReceberLinha & RowDataPacket)[]>(
    `SELECT cr.id, cr.descricao, cr.valor, cr.valorRecebido, cr.dataVencimento, cli.nome AS clienteNome
       FROM contasReceber cr
       LEFT JOIN clientes cli ON cli.id = cr.idCliente
      WHERE cr.status IN ('pendente', 'parcial') AND cr.dataVencimento < ?`,
    [hoje],
  )
  // Pré-filtro largo (saldo <= mínimo); a classificação fina fica na regra.
  const [produtos] = await pool.query<(ProdutoLinha & RowDataPacket)[]>(
    `SELECT p.id, p.nome, p.codigo, p.unidadeMedida, p.quantidade, p.quantidadeMin,
            p.controlaEstoque, p.status, p.idProdutoMaster,
            (SELECT COUNT(*) FROM produtos f
              WHERE f.idProdutoMaster = p.id AND f.status <> 'excluido') AS filhosCount
       FROM produtos p
      WHERE p.status = 'ativo' AND p.controlaEstoque = 1 AND p.quantidade <= p.quantidadeMin`,
  )
  return [
    ...regraContasPagar(contasPagar, hoje),
    ...regraContasReceber(contasReceber, hoje),
    ...regraEstoqueBaixo(produtos),
  ]
}

const ehDuplicada = (err: unknown) => (err as { code?: string })?.code === 'ER_DUP_ENTRY'

/**
 * Sincroniza as notificações com o estado atual dos dados:
 * - resolve as que não valem mais (conta paga, estoque reposto, item apagado);
 * - atualiza o texto das que mudaram (sem desfazer a leitura);
 * - cria as que passaram a valer.
 *
 * Idempotente: rodar de novo sem mudança nos dados não grava nada.
 *
 * Resolver e atualizar acontecem numa transação, em ordem de id. As
 * inserções vêm depois, uma por instrução (autocommit), e quem garante que
 * rodadas simultâneas (cron + botão, várias réplicas) não duplicam é o
 * UNIQUE em chaveAtiva: a segunda inserção da mesma chave recebe
 * ER_DUP_ENTRY e é ignorada. Inserir dentro da transação longa fazia as
 * rodadas segurarem bloqueios de verificação de duplicidade umas das outras
 * até o commit, e o InnoDB acusava deadlock. Se uma inserção falhar por outro
 * motivo, a rodada seguinte completa o que faltou.
 */
export async function reavaliar(agora: Date = new Date()): Promise<ResultadoReavaliacao> {
  const hoje = hojeNoFuso(env().APP_TIMEZONE, agora)
  const desejadas = new Map((await coletarDesejadas(hoje)).map(n => [n.chave, n]))

  let atualizadas = 0
  let resolvidas = 0
  const chavesAtivas = new Set<string>()

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const [ativas] = await conn.query<NotificacaoAtiva[]>(
      `SELECT id, chave, tipo, severidade, titulo, mensagem, entidade, idEntidade, link
         FROM notificacoes WHERE status = 'ativa' ORDER BY id`,
    )
    for (const atual of ativas) {
      const desejada = desejadas.get(atual.chave)
      if (!desejada) {
        const [r] = await conn.query<ResultSetHeader>(
          `UPDATE notificacoes SET status = 'resolvida', resolvida_em = NOW() WHERE id = ? AND status = 'ativa'`,
          [atual.id],
        )
        resolvidas += r.affectedRows
        continue
      }
      chavesAtivas.add(atual.chave)
      if (mudou(atual, desejada)) {
        const [r] = await conn.query<ResultSetHeader>(
          `UPDATE notificacoes SET tipo = ?, severidade = ?, titulo = ?, mensagem = ?, entidade = ?, idEntidade = ?, link = ?
            WHERE id = ? AND status = 'ativa'`,
          [desejada.tipo, desejada.severidade, desejada.titulo, desejada.mensagem,
            desejada.entidade, desejada.idEntidade, desejada.link, atual.id],
        )
        atualizadas += r.affectedRows ? 1 : 0
      }
    }
    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }

  let criadas = 0
  const novas = [...desejadas.values()]
    .filter(n => !chavesAtivas.has(n.chave))
    .sort((a, b) => a.chave.localeCompare(b.chave))
  for (const n of novas) {
    try {
      await pool.query(
        `INSERT INTO notificacoes (tipo, severidade, titulo, mensagem, entidade, idEntidade, link, chave)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [n.tipo, n.severidade, n.titulo, n.mensagem, n.entidade, n.idEntidade, n.link, n.chave],
      )
      criadas++
    } catch (err) {
      // Outra rodada criou a mesma chave ao mesmo tempo: já está ativa.
      if (!ehDuplicada(err)) throw err
    }
  }

  return { criadas, atualizadas, resolvidas, ativas: desejadas.size }
}
