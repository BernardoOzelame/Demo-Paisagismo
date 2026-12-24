import { z } from 'zod'
import { dataIsoOpcional, idOpcional, textoObrigatorio, textoOpcional } from '../../utils/validacao'
import { STATUS_PROJETO } from './status'

const dinheiroOpcional = z.preprocess(
  v => (v === '' ? null : v),
  z.coerce
    .number()
    .min(0, 'Orçamento não pode ser negativo.')
    .max(99_999_999.99, 'Orçamento muito alto.')
    .transform(v => Math.round(v * 100) / 100)
    .nullish(),
)

const ufOpcional = z.preprocess(
  v => (typeof v === 'string' ? (v.trim() === '' ? null : v.trim().toUpperCase()) : v),
  z.string().length(2, 'UF deve ter 2 letras.').nullish(),
)

// Sem `status`, `dataFim` e `id`: status só muda por PATCH /:id/status (com
// as regras de transição) e a data de fim acompanha o status. O original
// gravava req.body inteiro (`INSERT ... SET ?`), inclusive status 'excluido'.
const campos = {
  nome: textoObrigatorio(255, 'Nome'),
  descricao: textoOpcional(5000),
  orcamento: dinheiroOpcional,
  dataInicio: dataIsoOpcional('Data de início'),
  dataPrevistaFim: dataIsoOpcional('Previsão de término'),
  cep: textoOpcional(10),
  logradouro: textoOpcional(255),
  numero: textoOpcional(20),
  complemento: textoOpcional(255),
  bairro: textoOpcional(150),
  cidade: textoOpcional(150),
  uf: ufOpcional,
  idClientes: z
    .array(z.coerce.number().int().positive(), { error: 'idClientes deve ser uma lista de IDs.' })
    .max(50, 'Máximo de 50 clientes por projeto.')
    .transform(ids => [...new Set(ids)]),
}

export const projetoCriarSchema = z.object({ ...campos, idClientes: campos.idClientes.default([]) })
export const projetoAtualizarSchema = z.object(campos).partial()

export const projetoStatusSchema = z.object({
  status: z.enum(STATUS_PROJETO, { error: `Status inválido. Use: ${STATUS_PROJETO.join(', ')}.` }),
})

export const projetoListarSchema = z.object({
  busca: z.string().optional(),
  status: z.enum(STATUS_PROJETO).optional().catch(undefined),
  idCliente: idOpcional,
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
})

export type ProjetoCriar = z.infer<typeof projetoCriarSchema>
export type ProjetoAtualizar = z.infer<typeof projetoAtualizarSchema>
export type ProjetoListar = z.infer<typeof projetoListarSchema>
