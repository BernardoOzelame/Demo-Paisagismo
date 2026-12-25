import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { AppError } from '../../utils/AppError'
import { normalizarPaginacao } from '../../utils/paginacao'
import { registrarUsoDeCategoria } from '../categorias/categorias.service'
import { calcularDesfazer, calcularMovimento, type TipoMovimentacao } from './estoque'
import type { ProdutoAtualizar, ProdutoCriar, ProdutoListar } from './produtos.schemas'

registrarUsoDeCategoria('produtos', 'produto(s)', `status <> 'excluido'`)

/**
 * Produto pai (com variações) não tem saldo próprio: mostra a soma das
 * variações. A situação do estoque é calculada na consulta.
 */
export const BASE_PRODUTO = `
  SELECT p.id, p.idProdutoMaster, master.nome AS produtoMasterNome,
         p.idCategoria, cat.nome AS categoriaNome,
         p.nome, p.codigo, p.descricao, p.nomeCientifico, p.unidadeMedida,
         p.precoCusto, p.precoVenda, p.controlaEstoque, p.status, p.created_at, p.updated_at,
         COALESCE(f.filhosCount, 0) AS filhosCount,
         CASE WHEN f.filhosCount > 0 THEN f.quantidadeFilhos ELSE p.quantidade END AS quantidade,
         CASE WHEN f.filhosCount > 0 THEN NULL ELSE p.quantidadeMin END AS quantidadeMin,
         p.quantidadeMax,
         (SELECT a.id FROM anexos a
           WHERE a.idProduto = p.id AND a.mimeType LIKE 'image/%'
           ORDER BY a.id LIMIT 1) AS idAnexoImagem
    FROM produtos p
    LEFT JOIN categorias cat ON cat.id = p.idCategoria
    LEFT JOIN produtos master ON master.id = p.idProdutoMaster
    LEFT JOIN (
      SELECT idProdutoMaster, COUNT(*) AS filhosCount, SUM(quantidade) AS quantidadeFilhos
        FROM produtos
       WHERE status <> 'excluido' AND idProdutoMaster IS NOT NULL
       GROUP BY idProdutoMaster
    ) f ON f.idProdutoMaster = p.id`

export const comSituacao = (sqlBase: string) => `
  SELECT t.*,
         CASE WHEN t.controlaEstoque = 0 THEN NULL
              WHEN t.quantidade <= 0 THEN 'zerado'
              WHEN t.quantidadeMin IS NOT NULL AND t.quantidade < t.quantidadeMin THEN 'critico'
              ELSE 'ok' END AS situacaoEstoque
    FROM (${sqlBase}) t`

export interface Produto extends RowDataPacket {
  id: number
  nome: string
  idProdutoMaster: number | null
  controlaEstoque: number
  quantidade: number
  quantidadeMin: number | null
  quantidadeMax: number | null
  filhosCount: number
  status: 'ativo' | 'inativo'
  descricao: string | null
  nomeCientifico: string | null
  idCategoria: number | null
  unidadeMedida: ProdutoCriar['unidadeMedida']
  precoCusto: number
  precoVenda: number
}

export async function listar(filtros: ProdutoListar) {
  const { page, limit, offset } = normalizarPaginacao(filtros, 50)
  const where = [`p.status <> 'excluido'`]
  const params: unknown[] = []

  if (filtros.status) { where.push('p.status = ?'); params.push(filtros.status) }
  if (filtros.idCategoria) {
    // Categoria raiz inclui as subcategorias
    where.push('(p.idCategoria = ? OR cat.idPai = ?)')
    params.push(filtros.idCategoria, filtros.idCategoria)
  }

  if (filtros.idProdutoMaster) {
    where.push('p.idProdutoMaster = ?')
    params.push(filtros.idProdutoMaster)
  } else if (filtros.vendaveis) {
    where.push(`COALESCE(f.filhosCount, 0) = 0`)
  } else {
    // Listagem geral: produtos de topo; as variações abrem sob o pai
    where.push('p.idProdutoMaster IS NULL')
  }

  const busca = String(filtros.busca ?? '').trim()
  if (busca) {
    where.push('(p.nome LIKE ? OR p.codigo LIKE ? OR p.nomeCientifico LIKE ?)')
    params.push(`%${busca}%`, `%${busca}%`, `%${busca}%`)
  }

  const situacoes = filtros.situacaoEstoque
  const filtroSituacao = situacoes.length ? `WHERE situacaoEstoque IN (${situacoes.map(() => '?').join(', ')})` : ''
  const sql = `SELECT * FROM (${comSituacao(`${BASE_PRODUTO} WHERE ${where.join(' AND ')}`)}) s ${filtroSituacao}`
  const todosParams = [...params, ...situacoes]

  const [[contagem]] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM (${sql}) c`, todosParams)
  const [dados] = await pool.query<Produto[]>(`${sql} ORDER BY nome ASC, id ASC LIMIT ? OFFSET ?`, [...todosParams, limit, offset])
  return { dados, total: Number(contagem?.total ?? 0), page, limit }
}

export async function buscarPorId(id: number) {
  const [[produto]] = await pool.query<Produto[]>(
    `${comSituacao(`${BASE_PRODUTO} WHERE p.id = ? AND p.status <> 'excluido'`)}`,
    [id],
  )
  if (!produto) throw new AppError('Produto não encontrado.', 404)
  const [variacoes] = produto.filhosCount > 0
    ? await pool.query<Produto[]>(
      `${comSituacao(`${BASE_PRODUTO} WHERE p.idProdutoMaster = ? AND p.status <> 'excluido'`)} ORDER BY t.nome`,
      [id],
    )
    : [[]]
  return { ...produto, variacoes }
}

async function garantirCodigoLivre(codigo: string | null | undefined, idIgnorar?: number) {
  if (!codigo) return
  const [[dup]] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM produtos WHERE codigo = ? AND status <> 'excluido' AND id <> ?`,
    [codigo, idIgnorar ?? 0],
  )
  if (dup) throw new AppError(`Já existe um produto com o código "${codigo}".`, 409)
}

/**
 * Variações têm 1 nível: o pai não pode ser variação de outro, e um produto
 * que já tem variações não pode virar variação. O pai também não pode ter
 * saldo próprio, que ficaria escondido atrás da soma das variações.
 */
async function validarMaster(idMaster: number | null | undefined, idProprio?: number) {
  if (!idMaster) return
  if (idProprio && idMaster === idProprio) throw new AppError('Um produto não pode ser variação dele mesmo.')
  const [[master]] = await pool.query<RowDataPacket[]>(
    `SELECT id, idProdutoMaster, quantidade FROM produtos WHERE id = ? AND status <> 'excluido'`,
    [idMaster],
  )
  if (!master) throw new AppError('Produto pai não encontrado.', 404)
  if (master.idProdutoMaster) throw new AppError('O produto pai escolhido já é uma variação (são permitidos 2 níveis).')
  if (Number(master.quantidade) > 0) {
    throw new AppError('O produto pai tem saldo em estoque próprio. Zere o saldo dele antes de criar variações.')
  }
  if (idProprio) {
    const [[filhos]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM produtos WHERE idProdutoMaster = ? AND status <> 'excluido'`,
      [idProprio],
    )
    if (Number(filhos?.total) > 0) throw new AppError('Este produto tem variações e não pode virar variação de outro.')
  }
}

export async function emTransacao<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const r = await fn(conn)
    await conn.commit()
    return r
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

export async function criar(dados: ProdutoCriar, idUsuario?: number) {
  const { quantidadeInicial, ...produto } = dados
  await garantirCodigoLivre(produto.codigo)
  await validarMaster(produto.idProdutoMaster)

  const id = await emTransacao(conn => inserirNaTransacao(conn, { ...produto, quantidadeInicial }, idUsuario))
  return buscarPorId(id)
}

/** INSERT sem validações de unicidade/pai (quem chama já validou). */
export async function inserirNaTransacao(conn: PoolConnection, dados: ProdutoCriar, idUsuario?: number) {
  const { quantidadeInicial, ...produto } = dados
  const [r] = await conn.query<ResultSetHeader>('INSERT INTO produtos SET ?', [produto])
  if (produto.controlaEstoque && quantidadeInicial > 0) {
    await movimentarNaTransacao(conn, r.insertId, 'entrada', quantidadeInicial, { motivo: 'Estoque inicial', idUsuario })
  }
  return r.insertId
}

export async function atualizar(id: number, dados: ProdutoAtualizar) {
  const atual = await buscarPorId(id)
  if (dados.codigo !== undefined) await garantirCodigoLivre(dados.codigo, id)
  if (dados.idProdutoMaster !== undefined && dados.idProdutoMaster !== atual.idProdutoMaster) {
    await validarMaster(dados.idProdutoMaster, id)
  }
  if (dados.quantidadeMin !== undefined || dados.quantidadeMax !== undefined) {
    const min = dados.quantidadeMin ?? Number(atual.quantidadeMin ?? 0)
    const max = dados.quantidadeMax !== undefined ? dados.quantidadeMax : atual.quantidadeMax
    if (max != null && max < min) throw new AppError('O estoque máximo deve ser maior ou igual ao mínimo.')
  }
  if (Object.keys(dados).length) await pool.query('UPDATE produtos SET ? WHERE id = ?', [dados, id])
  return buscarPorId(id)
}

export async function duplicar(id: number, manterEstoque: boolean, idUsuario?: number) {
  const o = await buscarPorId(id)
  if (o.filhosCount > 0) throw new AppError('Produtos com variações não podem ser duplicados; duplique uma variação.')
  return criar({
    nome: `${o.nome} (cópia)`.slice(0, 255),
    // Código é único: a cópia nasce sem código (o original gerava "-COPY",
    // que colidia já na segunda duplicação)
    codigo: null,
    descricao: o.descricao,
    nomeCientifico: o.nomeCientifico,
    idCategoria: o.idCategoria,
    idProdutoMaster: o.idProdutoMaster,
    unidadeMedida: o.unidadeMedida,
    precoCusto: Number(o.precoCusto),
    precoVenda: Number(o.precoVenda),
    controlaEstoque: Boolean(o.controlaEstoque),
    quantidadeMin: Number(o.quantidadeMin ?? 0),
    quantidadeMax: o.quantidadeMax,
    status: o.status,
    quantidadeInicial: manterEstoque ? Number(o.quantidade) : 0,
  }, idUsuario)
}

export async function excluir(id: number) {
  const produto = await buscarPorId(id)
  if (produto.filhosCount > 0) {
    throw new AppError(`Este produto tem ${produto.filhosCount} variação(ões). Exclua as variações antes.`)
  }
  await pool.query(`UPDATE produtos SET status = 'excluido' WHERE id = ?`, [id])
}

// ─── Estoque ────────────────────────────────────────────────────────────────

export interface ExtrasMovimentacao {
  motivo?: string | null
  idUsuario?: number | null
  /** Colunas de referência de outros módulos (ex.: idPedido). */
  referencia?: Record<string, number | null>
}

/**
 * Movimenta o estoque dentro de uma transação já aberta. A linha do produto
 * fica travada (FOR UPDATE) da leitura do saldo até o commit, então duas
 * saídas simultâneas não vendem a mesma unidade. Usada também por pedidos.
 */
export async function movimentarNaTransacao(
  conn: PoolConnection,
  idProduto: number,
  tipo: TipoMovimentacao,
  quantidade: number,
  extras: ExtrasMovimentacao = {},
) {
  const [[produto]] = await conn.query<RowDataPacket[]>(
    `SELECT p.id, p.nome, p.quantidade, p.controlaEstoque,
            (SELECT COUNT(*) FROM produtos f WHERE f.idProdutoMaster = p.id AND f.status <> 'excluido') AS filhos
       FROM produtos p WHERE p.id = ? AND p.status <> 'excluido' FOR UPDATE`,
    [idProduto],
  )
  if (!produto) throw new AppError('Produto não encontrado.', 404)
  if (!produto.controlaEstoque) throw new AppError(`O produto "${produto.nome}" não controla estoque.`)
  if (Number(produto.filhos) > 0) {
    throw new AppError(`"${produto.nome}" é um produto pai; movimente o estoque das variações.`)
  }

  const mov = calcularMovimento(Number(produto.quantidade), tipo, quantidade)
  await conn.query('UPDATE produtos SET quantidade = ? WHERE id = ?', [mov.saldoApos, idProduto])
  await conn.query('INSERT INTO movimentacoesEstoque SET ?', [{
    idProduto,
    tipo,
    quantidade: mov.quantidade,
    saldoAnterior: mov.saldoAnterior,
    saldoApos: mov.saldoApos,
    motivo: extras.motivo ?? null,
    idUsuario: extras.idUsuario ?? null,
    ...extras.referencia,
  }])
  return mov
}

export async function movimentar(
  idProduto: number,
  dados: { tipo: TipoMovimentacao; quantidade: number; motivo?: string | null },
  idUsuario?: number,
) {
  const motivoPadrao = dados.tipo === 'ajuste' ? 'Balanço de estoque' : 'Movimentação manual'
  await emTransacao(conn => movimentarNaTransacao(conn, idProduto, dados.tipo, dados.quantidade, {
    motivo: dados.motivo || motivoPadrao,
    idUsuario,
  }))
  return buscarPorId(idProduto)
}

/**
 * Desfaz a última movimentação manual. Movimentações geradas por pedido não
 * se desfazem aqui: o certo é cancelar o pedido, que devolve o estoque.
 */
export async function desfazerUltima(idProduto: number, idMovimentacao: number) {
  await emTransacao(async conn => {
    const [[produto]] = await conn.query<RowDataPacket[]>(
      `SELECT id, quantidade FROM produtos WHERE id = ? AND status <> 'excluido' FOR UPDATE`,
      [idProduto],
    )
    if (!produto) throw new AppError('Produto não encontrado.', 404)
    const [[ultima]] = await conn.query<RowDataPacket[]>(
      'SELECT * FROM movimentacoesEstoque WHERE idProduto = ? ORDER BY id DESC LIMIT 1',
      [idProduto],
    )
    if (!ultima || ultima.id !== idMovimentacao) throw new AppError('Só é possível desfazer a última movimentação.')
    if (ultima.idPedido != null) {
      throw new AppError(`Esta movimentação foi gerada pelo pedido #${ultima.idPedido}. Para revertê-la, cancele o pedido.`)
    }
    const saldo = calcularDesfazer(Number(produto.quantidade), {
      saldoAnterior: Number(ultima.saldoAnterior),
      saldoApos: Number(ultima.saldoApos),
    })
    await conn.query('DELETE FROM movimentacoesEstoque WHERE id = ?', [idMovimentacao])
    await conn.query('UPDATE produtos SET quantidade = ? WHERE id = ?', [saldo, idProduto])
  })
  return buscarPorId(idProduto)
}

export async function movimentacoes(idProduto: number, filtros: { page?: unknown; limit?: unknown }) {
  await buscarPorId(idProduto)
  const { page, limit, offset } = normalizarPaginacao(filtros, 30)
  const [[contagem]] = await pool.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS total FROM movimentacoesEstoque WHERE idProduto = ?',
    [idProduto],
  )
  const [dados] = await pool.query<RowDataPacket[]>(
    `SELECT m.*, u.nome AS usuarioNome
       FROM movimentacoesEstoque m
       LEFT JOIN usuarios u ON u.id = m.idUsuario
      WHERE m.idProduto = ?
      ORDER BY m.id DESC LIMIT ? OFFSET ?`,
    [idProduto, limit, offset],
  )
  return { dados, total: Number(contagem?.total ?? 0), page, limit }
}
