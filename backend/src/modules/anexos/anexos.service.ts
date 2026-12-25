import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { pool } from '../../config/db'
import { AppError } from '../../utils/AppError'

export interface DonoAnexo {
  coluna: 'idContaPagar' | 'idProduto' | 'idProjeto'
  tabela: string
  rotulo: string
  filtro: string
  max: number
  tipos?: readonly string[]
}

export const DONOS = {
  contaPagar: { coluna: 'idContaPagar', tabela: 'contasPagar', rotulo: 'Conta a pagar', filtro: '1 = 1', max: 5 },
  produto: {
    coluna: 'idProduto', tabela: 'produtos', rotulo: 'Produto', filtro: `status <> 'excluido'`, max: 10,
    tipos: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  },
  projeto: { coluna: 'idProjeto', tabela: 'projetos', rotulo: 'Projeto', filtro: `status <> 'excluido'`, max: 10 },
} satisfies Record<string, DonoAnexo>

export const MAX_ANEXOS_POR_CONTA = DONOS.contaPagar.max

const COLUNAS_META = 'id, idContaPagar, idProduto, idProjeto, nomeOriginal, mimeType, tamanho, created_at'

interface AnexoMeta extends RowDataPacket {
  id: number
  idContaPagar: number | null
  idProduto: number | null
  idProjeto: number | null
  nomeOriginal: string
  mimeType: string
  tamanho: number
  created_at: string
}

interface AnexoDados extends AnexoMeta {
  dados: Buffer
}

// O mimetype vem do navegador e pode ser forjado: confere a assinatura do arquivo.
const ASSINATURAS: Record<string, (b: Buffer) => boolean> = {
  'image/jpeg': b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/gif': b => b.subarray(0, 4).toString('ascii') === 'GIF8',
  'image/webp': b => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP',
  'application/pdf': b => b.subarray(0, 5).toString('ascii') === '%PDF-',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': b => b[0] === 0x50 && b[1] === 0x4b,
}

export function conteudoConfere(mimeType: string, buffer: Buffer): boolean {
  const verificar = ASSINATURAS[mimeType]
  return verificar ? verificar(buffer) : true
}

async function garantirDono(dono: DonoAnexo, idDono: number) {
  const [[linha]] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM ${dono.tabela} WHERE id = ? AND ${dono.filtro}`,
    [idDono],
  )
  if (!linha) throw new AppError(`${dono.rotulo} não encontrado(a).`, 404)
}

export async function listar(dono: DonoAnexo, idDono: number) {
  await garantirDono(dono, idDono)
  const [rows] = await pool.query<AnexoMeta[]>(
    `SELECT ${COLUNAS_META} FROM anexos WHERE ${dono.coluna} = ? ORDER BY created_at ASC, id ASC`,
    [idDono],
  )
  return rows
}

export interface ArquivoRecebido {
  originalname: string
  mimetype: string
  size: number
  buffer: Buffer
}

export async function criar(dono: DonoAnexo, idDono: number, arquivo: ArquivoRecebido) {
  await garantirDono(dono, idDono)
  if (dono.tipos && !dono.tipos.includes(arquivo.mimetype)) {
    throw new AppError(`Tipo de arquivo não permitido aqui. Aceitos: ${dono.tipos.join(', ')}.`, 400)
  }
  if (!conteudoConfere(arquivo.mimetype, arquivo.buffer)) {
    throw new AppError('O conteúdo do arquivo não corresponde ao tipo informado.', 400)
  }

  const [[contagem]] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM anexos WHERE ${dono.coluna} = ?`,
    [idDono],
  )
  if (Number(contagem?.total ?? 0) >= dono.max) {
    throw new AppError(`Limite de ${dono.max} anexos atingido.`, 400)
  }

  const nomeOriginal = arquivo.originalname.slice(0, 255)
  const [r] = await pool.query<ResultSetHeader>(
    `INSERT INTO anexos (${dono.coluna}, nomeOriginal, mimeType, tamanho, dados) VALUES (?, ?, ?, ?, ?)`,
    [idDono, nomeOriginal, arquivo.mimetype, arquivo.size, arquivo.buffer],
  )
  const [[criado]] = await pool.query<AnexoMeta[]>(`SELECT ${COLUNAS_META} FROM anexos WHERE id = ?`, [r.insertId])
  return criado
}

export async function buscarDados(id: number): Promise<AnexoDados> {
  const [[anexo]] = await pool.query<AnexoDados[]>(`SELECT ${COLUNAS_META}, dados FROM anexos WHERE id = ?`, [id])
  if (!anexo) throw new AppError('Anexo não encontrado.', 404)
  return anexo
}

export async function excluir(dono: DonoAnexo, idDono: number, id: number) {
  const [r] = await pool.query<ResultSetHeader>(
    `DELETE FROM anexos WHERE id = ? AND ${dono.coluna} = ?`,
    [id, idDono],
  )
  if (!r.affectedRows) throw new AppError('Anexo não encontrado.', 404)
}

// Nome cru no cabeçalho quebra com aspas/acentos (RFC 6266/5987).
export function contentDisposition(tipo: 'inline' | 'attachment', nome: string): string {
  const ascii = nome.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  return `${tipo}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nome)}`
}
