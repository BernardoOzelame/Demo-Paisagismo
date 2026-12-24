/**
 * Busca de nome científico (Wikipedia + Wikidata, propriedade P225) e de
 * imagem da espécie.
 *
 * Correção de segurança (SSRF): o original baixava QUALQUER URL enviada pelo
 * cliente, seguindo redirects para qualquer host e sem limite de tamanho, o
 * que permitia usar o servidor para acessar serviços internos ou esgotar a
 * memória. Aqui o download só aceita https://upload.wikimedia.org, não segue
 * redirects, tem timeout e teto de bytes.
 */
import { AppError } from '../../utils/AppError'

const USER_AGENT = 'PaisagismoDemo/1.0 (projeto de portfolio)'
const TIMEOUT_MS = 8000
const MAX_BYTES_IMAGEM = 5 * 1024 * 1024
const HOSTS_IMAGEM = new Set(['upload.wikimedia.org'])
const TIPOS_IMAGEM = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

async function json(url: URL): Promise<unknown> {
  let res: Response
  try {
    res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    throw new AppError('Não foi possível consultar a Wikipedia agora.', 502)
  }
  if (!res.ok) throw new AppError('A Wikipedia não respondeu como esperado.', 502)
  return res.json()
}

const apiWikipedia = (lang: string, params: Record<string, string>) => {
  const url = new URL(`https://${lang}.wikipedia.org/w/api.php`)
  url.search = new URLSearchParams({ format: 'json', ...params }).toString()
  return url
}

async function itemWikidata(lang: string, titulo: string): Promise<string | null> {
  const dados = await json(apiWikipedia(lang, {
    action: 'query', prop: 'pageprops', ppprop: 'wikibase_item', redirects: '1', titles: titulo,
  })) as { query?: { pages?: Record<string, { pageprops?: { wikibase_item?: string } }> } }
  for (const page of Object.values(dados.query?.pages ?? {})) {
    if (page.pageprops?.wikibase_item) return page.pageprops.wikibase_item
  }
  return null
}

async function nomeCientificoDoItem(itemId: string): Promise<string | null> {
  if (!/^Q\d+$/.test(itemId)) return null
  const url = new URL('https://www.wikidata.org/w/api.php')
  url.search = new URLSearchParams({ action: 'wbgetentities', ids: itemId, props: 'claims', format: 'json' }).toString()
  const dados = await json(url) as {
    entities?: Record<string, { claims?: { P225?: { mainsnak?: { datavalue?: { value?: unknown } } }[] } }>
  }
  for (const claim of dados.entities?.[itemId]?.claims?.P225 ?? []) {
    const valor = claim.mainsnak?.datavalue?.value
    if (typeof valor === 'string' && valor.trim()) return valor.trim()
  }
  return null
}

export async function buscarNomeCientifico(nomePopular: string): Promise<string> {
  for (const lang of ['pt', 'en']) {
    const busca = await json(apiWikipedia(lang, {
      action: 'query', list: 'search', srsearch: nomePopular, srlimit: '5',
    })) as { query?: { search?: { title: string }[] } }
    for (const r of busca.query?.search ?? []) {
      const item = await itemWikidata(lang, r.title)
      const nome = item && await nomeCientificoDoItem(item)
      if (nome) return nome
    }
  }
  throw new AppError('Nenhum nome científico encontrado.', 404)
}

export async function buscarUrlImagem(nomeCientifico: string): Promise<string> {
  const url = new URL(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(nomeCientifico.trim())}`)
  let dados: { originalimage?: { source?: string }; thumbnail?: { source?: string } }
  try {
    dados = await json(url) as typeof dados
  } catch {
    throw new AppError('Nenhuma imagem encontrada na Wikipedia.', 404)
  }
  const fonte = dados.thumbnail?.source ?? dados.originalimage?.source
  if (!fonte || !urlDeImagemPermitida(fonte)) throw new AppError('Nenhuma imagem encontrada na Wikipedia.', 404)
  return fonte
}

export function urlDeImagemPermitida(bruta: string): boolean {
  try {
    const url = new URL(bruta)
    return url.protocol === 'https:' && HOSTS_IMAGEM.has(url.hostname) && !url.username && !url.password && !url.port
  } catch {
    return false
  }
}

export async function baixarImagem(bruta: string): Promise<{ buffer: Buffer; mimeType: string }> {
  if (!urlDeImagemPermitida(bruta)) throw new AppError('Só são aceitas imagens de upload.wikimedia.org.', 400)

  let res: Response
  try {
    res = await fetch(bruta, {
      headers: { 'User-Agent': USER_AGENT },
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    throw new AppError('Não foi possível baixar a imagem.', 502)
  }
  if (res.status !== 200 || !res.body) throw new AppError('Não foi possível baixar a imagem.', 502)

  const mimeType = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase()
  if (!TIPOS_IMAGEM.has(mimeType)) throw new AppError('O arquivo baixado não é uma imagem suportada.', 502)
  if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES_IMAGEM) {
    throw new AppError('A imagem é grande demais.', 502)
  }

  // Conta os bytes durante a leitura: content-length pode faltar ou mentir
  const partes: Uint8Array[] = []
  let total = 0
  const leitor = res.body.getReader()
  for (;;) {
    const { done, value } = await leitor.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_BYTES_IMAGEM) {
      await leitor.cancel()
      throw new AppError('A imagem é grande demais.', 502)
    }
    partes.push(value)
  }
  return { buffer: Buffer.concat(partes), mimeType }
}

export function nomeArquivo(nomeCientifico: string, mimeType: string) {
  const ext = { 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[mimeType] ?? 'jpg'
  return `${nomeCientifico.trim().replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 120)}.${ext}`
}
