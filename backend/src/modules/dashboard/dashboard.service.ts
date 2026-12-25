/**
 * Resumo da tela inicial: tudo agregado no banco (COUNT/SUM), numa única
 * chamada. O original fazia 11 listagens no navegador, com listas cortadas
 * em 100 itens (números errados com mais registros) e "hoje" no fuso do
 * navegador.
 *
 * As condições repetem as das listagens de cada módulo com o filtro que o
 * card devolve (ver dashboard.filtros.ts); o teste de integração confere
 * que os totais batem com o `listar` de cada módulo. Dinheiro sai em
 * centavos inteiros.
 */
import type { RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { env } from '../../config/env'
import { hojeNoFuso } from '../../utils/datas'
import { BASE_PEDIDO } from '../pedidos/pedidos.service'
import { BASE_PRODUTO, comSituacao } from '../produtos/produtos.service'
import { centavos, filtrosDashboard, TAMANHO_LISTA } from './dashboard.filtros'

const hoje = () => hojeNoFuso(env().APP_TIMEZONE)

const SALDO_CR_CENTAVOS = 'ROUND((cr.valor - cr.valorRecebido) * 100)'

/** Produtos vendáveis (simples e variações) ativos com estoque zerado ou crítico. */
const SQL_ESTOQUE_ATENCAO = `
  SELECT * FROM (${comSituacao(`${BASE_PRODUTO}
     WHERE p.status <> 'excluido' AND p.status = 'ativo' AND COALESCE(f.filhosCount, 0) = 0`)}) s
   WHERE situacaoEstoque IN ('zerado', 'critico')`

async function linha(sql: string, params: unknown[] = []): Promise<Record<string, unknown>> {
  const [[r]] = await pool.query<RowDataPacket[]>(sql, params)
  return r ?? {}
}

async function lista<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [linhas] = await pool.query<RowDataPacket[]>(sql, params)
  return linhas as T[]
}

export interface PedidoRecente {
  id: number
  clienteNome: string
  data: string
  totalCentavos: number
  status: 'emAberto' | 'aguardandoPagamento' | 'atendido' | 'cancelado'
  statusPagamento: 'pendente' | 'parcial' | 'pago' | 'atrasado' | 'cancelado'
}

export interface ProdutoAtencao {
  id: number
  nome: string
  codigo: string | null
  produtoMasterNome: string | null
  unidadeMedida: string
  quantidade: number
  quantidadeMin: number | null
  situacaoEstoque: 'zerado' | 'critico'
}

export interface ContaEmAlerta {
  id: number
  descricao: string
  clienteNome: string | null
  dataVencimento: string
  valorCentavos: number
  saldoCentavos: number
  status: 'pendente' | 'parcial' | 'atrasado'
}

/** `dataHoje` é injetável para teste; em produção vem do fuso APP_TIMEZONE. */
export async function resumo(dataHoje: string = hoje()) {
  const filtros = filtrosDashboard(dataHoje)
  const { limiteAlerta } = filtros

  const [pedidos, receber, pagar, estoque, projetos, orcamentos, ultimosPedidos, produtosAtencao, contasReceberAlerta] =
    await Promise.all([
      linha(
        `SELECT COUNT(*) AS quantidade, SUM(ROUND(t.total * 100)) AS valor
           FROM (${BASE_PEDIDO}) t WHERE t.status = 'emAberto'`,
        [dataHoje],
      ),
      linha(
        `SELECT COUNT(*) AS quantidade,
                SUM(${SALDO_CR_CENTAVOS}) AS valor,
                SUM(cr.dataVencimento < ?) AS vencidas,
                SUM(CASE WHEN cr.dataVencimento < ? THEN ${SALDO_CR_CENTAVOS} END) AS valorVencidas
           FROM contasReceber cr
          WHERE cr.status IN ('pendente', 'parcial') AND cr.dataVencimento <= ?`,
        [dataHoje, dataHoje, limiteAlerta],
      ),
      linha(
        `SELECT COUNT(*) AS quantidade,
                SUM(ROUND(cp.valor * 100)) AS valor,
                SUM(cp.dataVencimento < ?) AS vencidas,
                SUM(CASE WHEN cp.dataVencimento < ? THEN ROUND(cp.valor * 100) END) AS valorVencidas
           FROM contasPagar cp
          WHERE cp.status = 'pendente' AND cp.dataVencimento <= ?`,
        [dataHoje, dataHoje, limiteAlerta],
      ),
      linha(
        `SELECT COUNT(*) AS quantidade, SUM(situacaoEstoque = 'zerado') AS zerados
           FROM (${SQL_ESTOQUE_ATENCAO}) e`,
      ),
      linha(`SELECT COUNT(*) AS quantidade FROM projetos p WHERE p.status = 'emAndamento'`),
      linha(
        `SELECT COUNT(*) AS quantidade, SUM(ROUND(o.total * 100)) AS valor
           FROM orcamentos o JOIN clientes cli ON cli.id = o.idCliente
          WHERE o.status = 'enviado'`,
      ),
      lista<PedidoRecente>(
        `SELECT t.id, t.clienteNome, t.data, ROUND(t.total * 100) AS totalCentavos, t.status, t.statusPagamento
           FROM (${BASE_PEDIDO}) t
          ORDER BY t.data DESC, t.id DESC
          LIMIT ?`,
        [dataHoje, TAMANHO_LISTA],
      ),
      // Zerados primeiro (mais urgente), depois os abaixo do mínimo
      lista<ProdutoAtencao>(
        `SELECT e.id, e.nome, e.codigo, e.produtoMasterNome, e.unidadeMedida,
                e.quantidade, e.quantidadeMin, e.situacaoEstoque
           FROM (${SQL_ESTOQUE_ATENCAO}) e
          ORDER BY (e.situacaoEstoque = 'zerado') DESC, e.nome ASC, e.id ASC
          LIMIT ?`,
        [TAMANHO_LISTA],
      ),
      // Mais atrasadas primeiro
      lista<ContaEmAlerta>(
        `SELECT cr.id, cr.descricao, cli.nome AS clienteNome, cr.dataVencimento,
                ROUND(cr.valor * 100) AS valorCentavos, ${SALDO_CR_CENTAVOS} AS saldoCentavos,
                CASE WHEN cr.dataVencimento < ? THEN 'atrasado' ELSE cr.status END AS status
           FROM contasReceber cr
           LEFT JOIN clientes cli ON cli.id = cr.idCliente
          WHERE cr.status IN ('pendente', 'parcial') AND cr.dataVencimento <= ?
          ORDER BY cr.dataVencimento ASC, cr.id ASC
          LIMIT ?`,
        [dataHoje, limiteAlerta, TAMANHO_LISTA],
      ),
    ])

  const contas = (r: Record<string, unknown>) => ({
    quantidade: Number(r.quantidade ?? 0),
    valorCentavos: centavos(r.valor),
    vencidas: Number(r.vencidas ?? 0),
    valorVencidasCentavos: centavos(r.valorVencidas),
  })

  return {
    hoje: dataHoje,
    limiteAlerta,
    kpis: {
      pedidosEmAberto: {
        quantidade: Number(pedidos.quantidade ?? 0),
        valorCentavos: centavos(pedidos.valor),
        filtro: filtros.pedidosEmAberto,
      },
      contasReceberAlerta: { ...contas(receber), filtro: filtros.contasReceberAlerta },
      contasPagarAlerta: { ...contas(pagar), filtro: filtros.contasPagarAlerta },
      estoqueAtencao: {
        quantidade: Number(estoque.quantidade ?? 0),
        zerados: Number(estoque.zerados ?? 0),
        filtro: filtros.estoqueAtencao,
      },
      projetosEmAndamento: {
        quantidade: Number(projetos.quantidade ?? 0),
        filtro: filtros.projetosEmAndamento,
      },
      orcamentosAguardando: {
        quantidade: Number(orcamentos.quantidade ?? 0),
        valorCentavos: centavos(orcamentos.valor),
        filtro: filtros.orcamentosAguardando,
      },
    },
    listas: {
      ultimosPedidos: ultimosPedidos.map(p => ({ ...p, totalCentavos: centavos(p.totalCentavos) })),
      produtosAtencao,
      contasReceberAlerta: contasReceberAlerta.map(c => ({
        ...c,
        valorCentavos: centavos(c.valorCentavos),
        saldoCentavos: centavos(c.saldoCentavos),
      })),
    },
  }
}

export type ResumoDashboard = Awaited<ReturnType<typeof resumo>>
