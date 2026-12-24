import { z } from 'zod'
import { textoObrigatorio } from '../../utils/validacao'

const email = z
  .string({ error: 'E-mail é obrigatório.' })
  .trim()
  .toLowerCase()
  .pipe(z.email('E-mail inválido.').max(255))

// O original aceitava qualquer senha não vazia (inclusive "1")
const senha = z
  .string({ error: 'Senha é obrigatória.' })
  .min(8, 'A senha deve ter pelo menos 8 caracteres.')
  .max(72, 'A senha deve ter no máximo 72 caracteres.') // limite do bcrypt

const campos = {
  nome: textoObrigatorio(150, 'Nome'),
  email,
  senha,
  status: z.enum(['ativo', 'inativo'], { error: 'Status inválido. Use ativo ou inativo.' }),
}

export const usuarioCriarSchema = z.object({ ...campos, status: campos.status.default('ativo') })

export const usuarioAtualizarSchema = z
  .object({
    ...campos,
    // Senha vazia na edição significa "não alterar"
    senha: z.preprocess(v => (v === '' || v == null ? undefined : v), senha.optional()),
  })
  .partial()

export const usuarioListarSchema = z.object({
  busca: z.string().optional(),
  status: z.enum(['ativo', 'inativo']).optional().catch(undefined),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
})

export type UsuarioCriar = z.infer<typeof usuarioCriarSchema>
export type UsuarioAtualizar = z.infer<typeof usuarioAtualizarSchema>
