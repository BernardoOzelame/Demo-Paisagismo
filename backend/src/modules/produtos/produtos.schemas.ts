import { z } from 'zod'
import { idOpcional, textoObrigatorio, textoOpcional } from '../../utils/validacao'

export const UNIDADES = ['UN', 'KG', 'CX', 'L', 'M', 'M2', 'Saco'] as const

const preco = (rotulo: string) => z.coerce
  .number({ error: `${rotulo} inválido.` })
  .min(0, `${rotulo} não pode ser negativo.`)
  .max(99_999_999.99, `${rotulo} muito alto.`)
  .transform(v => Math.round(v * 100) / 100)

const quantidade = (rotulo: string) => z.coerce
  .number({ error: `${rotulo} inválido(a).` })
  .min(0, `${rotulo} não pode ser negativo(a).`)
  .max(999_999_999.999, `${rotulo} muito alto(a).`)
  .transform(v => Math.round(v * 1000) / 1000)

// z.coerce.boolean() transformaria a string "false" em true
const booleano = z.union([z.boolean(), z.literal(0), z.literal(1), z.literal('0'), z.literal('1')])
  .transform(v => v === true || v === 1 || v === '1')

const campos = {
  nome: textoObrigatorio(255, 'Nome'),
  codigo: textoOpcional(100),
  descricao: textoOpcional(5000),
  nomeCientifico: textoOpcional(255),
  idCategoria: idOpcional,
  idProdutoMaster: idOpcional,
  unidadeMedida: z.enum(UNIDADES, { error: `Unidade inválida. Use: ${UNIDADES.join(', ')}.` }),
  precoCusto: preco('Preço de custo'),
  precoVenda: preco('Preço de venda'),
  controlaEstoque: booleano,
  quantidadeMin: quantidade('Estoque mínimo'),
  quantidadeMax: z.preprocess(v => (v === '' ? null : v), quantidade('Estoque máximo').nullish()),
  status: z.enum(['ativo', 'inativo'], { error: 'Status inválido. Use ativo ou inativo.' }),
}

const minMenorQueMax = (d: { quantidadeMin?: number; quantidadeMax?: number | null }) =>
  d.quantidadeMax == null || d.quantidadeMin == null || d.quantidadeMax >= d.quantidadeMin

// Note a ausência de `quantidade`: o saldo só muda por movimentação.
export const produtoCriarSchema = z.object({
  ...campos,
  unidadeMedida: campos.unidadeMedida.default('UN'),
  precoCusto: campos.precoCusto.default(0),
  precoVenda: campos.precoVenda.default(0),
  controlaEstoque: campos.controlaEstoque.default(true),
  quantidadeMin: campos.quantidadeMin.default(0),
  status: campos.status.default('ativo'),
  quantidadeInicial: quantidade('Estoque inicial').default(0),
}).refine(minMenorQueMax, { message: 'O estoque máximo deve ser maior ou igual ao mínimo.', path: ['quantidadeMax'] })

export const produtoAtualizarSchema = z.object(campos).partial()
  .refine(minMenorQueMax, { message: 'O estoque máximo deve ser maior ou igual ao mínimo.', path: ['quantidadeMax'] })

export const movimentacaoSchema = z.object({
  tipo: z.enum(['entrada', 'saida', 'ajuste'], { error: 'Tipo deve ser entrada, saida ou ajuste.' }),
  quantidade: z.coerce.number({ error: 'Quantidade é obrigatória.' }).refine(Number.isFinite, 'Quantidade inválida.'),
  motivo: textoOpcional(150),
})

export const duplicarSchema = z.object({ manterEstoque: booleano.default(false) })

export const SITUACOES = ['zerado', 'critico', 'ok'] as const

export const produtoListarSchema = z.object({
  busca: z.string().optional(),
  idCategoria: idOpcional,
  status: z.enum(['ativo', 'inativo']).optional().catch(undefined),
  idProdutoMaster: idOpcional,
  // "critico,zerado": lista separada por vírgula (atalhos do dashboard)
  situacaoEstoque: z.string().optional()
    .transform(s => (s ?? '').split(',').map(x => x.trim()).filter((x): x is (typeof SITUACOES)[number] =>
      (SITUACOES as readonly string[]).includes(x))),
  // Busca para venda: produtos simples e variações (o pai é só agrupador)
  vendaveis: booleano.optional(),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
})

export type ProdutoCriar = z.infer<typeof produtoCriarSchema>
export type ProdutoAtualizar = z.infer<typeof produtoAtualizarSchema>
export type Movimentacao = z.infer<typeof movimentacaoSchema>
export type ProdutoListar = z.infer<typeof produtoListarSchema>
