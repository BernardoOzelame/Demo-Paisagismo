import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { AppError } from '../../utils/AppError'
import { normalizarPaginacao } from '../../utils/paginacao'
import type { CategoriaAtualizar, CategoriaCriar, CategoriaListar } from './categorias.schemas'

const SELECT_CATEGORIA = `
  SELECT c.id, c.nome, c.idPai, c.status, c.created_at, c.updated_at,
         pai.nome AS categoriaPaiNome,
         (SELECT COUNT(*) FROM categorias ch WHERE ch.idPai = c.id AND ch.status <> 'excluido') AS subcategoriasCount,
         (SELECT COUNT(*) FROM produtos pr WHERE pr.idCategoria = c.id AND pr.status <> 'excluido') AS produtosCount
    FROM categorias c
    LEFT JOIN categorias pai ON pai.id = c.idPai`

interface CategoriaRow extends RowDataPacket {
  id: number
  nome: string
  idPai: number | null
}

async function contar(sql: string, params: unknown[]): Promise<number> {
  const [[linha]] = await pool.query<RowDataPacket[]>(sql, params)
  return Number(linha?.total ?? 0)
}

export async function listar(filtros: CategoriaListar) {
  const { page, limit, offset } = normalizarPaginacao(filtros, 50)
  const where = [`c.status <> 'excluido'`]
  const params: unknown[] = []

  if (filtros.status) { where.push('c.status = ?'); params.push(filtros.status) }
  if (filtros.idPai === 'null') where.push('c.idPai IS NULL')
  else if (filtros.idPai) { where.push('c.idPai = ?'); params.push(filtros.idPai) }
  const busca = String(filtros.busca ?? '').trim()
  if (busca) { where.push('(c.nome LIKE ? OR pai.nome LIKE ?)'); params.push(`%${busca}%`, `%${busca}%`) }

  const clausula = where.join(' AND ')
  const total = await contar(
    `SELECT COUNT(*) AS total FROM categorias c LEFT JOIN categorias pai ON pai.id = c.idPai WHERE ${clausula}`,
    params,
  )
  const [dados] = await pool.query<RowDataPacket[]>(
    `${SELECT_CATEGORIA} WHERE ${clausula} ORDER BY COALESCE(pai.nome, c.nome), c.idPai IS NOT NULL, c.nome LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  )
  return { dados, total, page, limit }
}

export async function buscarPorId(id: number) {
  const [[categoria]] = await pool.query<CategoriaRow[]>(
    `${SELECT_CATEGORIA} WHERE c.id = ? AND c.status <> 'excluido'`,
    [id],
  )
  if (!categoria) throw new AppError('Categoria não encontrada.', 404)

  const [subcategorias] = await pool.query<RowDataPacket[]>(
    `SELECT c.id, c.nome, c.status, c.created_at,
            (SELECT COUNT(*) FROM produtos pr WHERE pr.idCategoria = c.id AND pr.status <> 'excluido') AS produtosCount
       FROM categorias c
      WHERE c.idPai = ? AND c.status <> 'excluido' ORDER BY c.nome`,
    [id],
  )
  const [produtos] = await pool.query<RowDataPacket[]>(
    `SELECT id, nome, codigo, quantidade, unidadeMedida, precoVenda, status FROM produtos
      WHERE idCategoria = ? AND status <> 'excluido' ORDER BY nome LIMIT 50`,
    [id],
  )
  return { ...categoria, subcategorias, produtos }
}

/**
 * Regras da hierarquia (2 níveis):
 * - o pai precisa existir e ser raiz;
 * - uma categoria não é pai de si mesma;
 * - quem tem subcategorias não pode virar subcategoria.
 */
async function validarPai(idPai: number | null | undefined, idAtual?: number) {
  if (!idPai) return
  if (idAtual && idPai === idAtual) throw new AppError('Uma categoria não pode ser pai dela mesma.')

  const [[pai]] = await pool.query<RowDataPacket[]>(
    `SELECT id, idPai FROM categorias WHERE id = ? AND status <> 'excluido'`,
    [idPai],
  )
  if (!pai) throw new AppError('Categoria pai não encontrada.', 404)
  if (pai.idPai) throw new AppError('A categoria pai deve ser uma categoria raiz (são permitidos 2 níveis).')

  if (idAtual) {
    const filhas = await contar(
      `SELECT COUNT(*) AS total FROM categorias WHERE idPai = ? AND status <> 'excluido'`,
      [idAtual],
    )
    if (filhas > 0) throw new AppError('Esta categoria tem subcategorias e não pode virar subcategoria de outra.')
  }
}

async function validarNomeUnico(nome: string, idPai: number | null, idAtual?: number) {
  const repetidas = await contar(
    `SELECT COUNT(*) AS total FROM categorias
      WHERE nome = ? AND status <> 'excluido' AND idPai <=> ? AND id <> ?`,
    [nome, idPai, idAtual ?? 0],
  )
  if (repetidas > 0) throw new AppError('Já existe uma categoria com esse nome neste nível.', 409)
}

export async function criar(dados: CategoriaCriar) {
  const idPai = dados.idPai ?? null
  await validarPai(idPai)
  await validarNomeUnico(dados.nome, idPai)
  const [r] = await pool.query<ResultSetHeader>('INSERT INTO categorias SET ?', [{ ...dados, idPai }])
  return buscarPorId(r.insertId)
}

export async function atualizar(id: number, dados: CategoriaAtualizar) {
  const atual = await buscarPorId(id)
  if (dados.idPai !== undefined) await validarPai(dados.idPai, id)
  const idPaiFinal = dados.idPai !== undefined ? (dados.idPai ?? null) : atual.idPai
  if (dados.nome !== undefined || dados.idPai !== undefined) {
    await validarNomeUnico(dados.nome ?? atual.nome, idPaiFinal, id)
  }
  if (Object.keys(dados).length) {
    await pool.query('UPDATE categorias SET ? WHERE id = ?', [{ ...dados, ...(dados.idPai !== undefined ? { idPai: idPaiFinal } : {}) }, id])
  }
  return buscarPorId(id)
}

/** Verificações de uso antes da exclusão; módulos com FK para categorias se registram aqui. */
const verificacoesDeUso: { tabela: string; rotulo: string; filtro: string }[] = [
  { tabela: 'contasPagar', rotulo: 'conta(s) a pagar', filtro: `status <> 'cancelado'` },
  { tabela: 'contasPagarRecorrencias', rotulo: 'recorrência(s)', filtro: '1 = 1' },
]

export function registrarUsoDeCategoria(tabela: string, rotulo: string, filtro: string) {
  verificacoesDeUso.push({ tabela, rotulo, filtro })
}

export async function excluir(id: number) {
  await buscarPorId(id)
  const filhas = await contar(`SELECT COUNT(*) AS total FROM categorias WHERE idPai = ? AND status <> 'excluido'`, [id])
  if (filhas > 0) throw new AppError(`Esta categoria tem ${filhas} subcategoria(s). Exclua-as primeiro.`)

  for (const { tabela, rotulo, filtro } of verificacoesDeUso) {
    const usos = await contar(`SELECT COUNT(*) AS total FROM ${tabela} WHERE idCategoria = ? AND ${filtro}`, [id])
    if (usos > 0) throw new AppError(`Esta categoria está vinculada a ${usos} ${rotulo}.`)
  }
  await pool.query(`UPDATE categorias SET status = 'excluido' WHERE id = ?`, [id])
}
