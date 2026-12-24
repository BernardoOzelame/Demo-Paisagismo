import { z } from 'zod'
import { textoObrigatorio, textoOpcional } from '../../utils/validacao'

export const enderecoSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  cep: textoObrigatorio(10, 'CEP'),
  logradouro: textoObrigatorio(255, 'Logradouro'),
  numero: textoObrigatorio(20, 'Número'),
  complemento: textoOpcional(255),
  bairro: textoObrigatorio(150, 'Bairro'),
  cidade: textoObrigatorio(150, 'Cidade'),
  uf: z.string().trim().toUpperCase().length(2, 'UF deve ter 2 letras.'),
  referencia: textoOpcional(255),
})

const emailOpcional = z.preprocess(
  v => (typeof v === 'string' && v.trim() === '' ? null : v),
  z.email('E-mail inválido.').max(255).nullish(),
)

const campos = {
  tipo: z.enum(['fisica', 'juridica']),
  nome: textoObrigatorio(255, 'Nome'),
  cpfcnpj: textoOpcional(20),
  telefone: textoOpcional(20),
  whatsapp: textoOpcional(20),
  email: emailOpcional,
  observacao: textoOpcional(5000),
  status: z.enum(['ativo', 'inativo']),
  enderecos: z.array(enderecoSchema).max(10, 'Máximo de 10 endereços.'),
}

export const clienteCriarSchema = z.object({
  ...campos,
  tipo: campos.tipo.default('fisica'),
  status: campos.status.default('ativo'),
  enderecos: campos.enderecos.default([]),
})

export const clienteAtualizarSchema = z.object(campos).partial()

export const clienteListarSchema = z.object({
  busca: z.string().optional(),
  tipo: z.enum(['fisica', 'juridica']).optional(),
  status: z.enum(['ativo', 'inativo']).optional(),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
})

export type ClienteCriar = z.infer<typeof clienteCriarSchema>
export type ClienteAtualizar = z.infer<typeof clienteAtualizarSchema>
export type Endereco = z.infer<typeof enderecoSchema>
