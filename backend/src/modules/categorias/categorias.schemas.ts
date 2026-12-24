import { z } from 'zod'
import { idOpcional, textoObrigatorio } from '../../utils/validacao'

const campos = {
  nome: textoObrigatorio(100, 'Nome'),
  idPai: idOpcional,
  status: z.enum(['ativo', 'inativo'], { error: 'Status inválido. Use ativo ou inativo.' }),
}

export const categoriaCriarSchema = z.object({ ...campos, status: campos.status.default('ativo') })
export const categoriaAtualizarSchema = z.object(campos).partial()

export const categoriaListarSchema = z.object({
  busca: z.string().optional(),
  status: z.enum(['ativo', 'inativo']).optional().catch(undefined),
  // 'null' = só categorias raiz
  idPai: z.union([z.literal('null'), z.coerce.number().int().positive()]).optional().catch(undefined),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
})

export type CategoriaCriar = z.infer<typeof categoriaCriarSchema>
export type CategoriaAtualizar = z.infer<typeof categoriaAtualizarSchema>
export type CategoriaListar = z.infer<typeof categoriaListarSchema>
