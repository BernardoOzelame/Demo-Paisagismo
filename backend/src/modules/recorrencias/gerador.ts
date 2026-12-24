import { type RegraRecorrencia, validarRegra, vencimentosDevidos } from './calendario'

export interface Recorrencia extends RegraRecorrencia {
  id: number
  descricao: string
  valor: number
  idCategoria: number | null
  observacao: string | null
}

export interface NovaContaRecorrente {
  idRecorrencia: number
  idCategoria: number | null
  descricao: string
  valor: number
  dataVencimento: string
  observacao: string | null
}

/**
 * O que o motor precisa do armazenamento. A implementação MySQL fica em
 * recorrencias.repository.ts; os testes usam uma versão em memória.
 */
export interface RepositorioGeracao {
  /** Maior dataVencimento já lançada para a recorrência (qualquer status). */
  ultimoVencimento(idRecorrencia: number): Promise<string | null>
  /**
   * Insere a conta se ainda não existir uma para (idRecorrencia, dataVencimento).
   * Devolve o id criado, ou null se já existia. Precisa ser atômico: é a
   * garantia contra duplicidade quando execuções acontecem ao mesmo tempo.
   */
  inserirSeNaoExistir(conta: NovaContaRecorrente): Promise<number | null>
}

export interface ContaGerada {
  id: number
  descricao: string
  valor: number
  dataVencimento: string
}

export async function gerarParaRecorrencia(
  recorrencia: Recorrencia,
  hoje: string,
  repo: RepositorioGeracao,
): Promise<{ geradas: ContaGerada[]; truncado: boolean }> {
  const erroRegra = validarRegra(recorrencia)
  if (erroRegra) throw new Error(erroRegra)

  const ultimoVencimento = await repo.ultimoVencimento(recorrencia.id)
  const { datas, truncado } = vencimentosDevidos(recorrencia, { ultimoVencimento, hoje })

  const geradas: ContaGerada[] = []
  for (const dataVencimento of datas) {
    const id = await repo.inserirSeNaoExistir({
      idRecorrencia: recorrencia.id,
      idCategoria: recorrencia.idCategoria,
      descricao: recorrencia.descricao,
      valor: recorrencia.valor,
      dataVencimento,
      observacao: recorrencia.observacao,
    })
    if (id !== null) geradas.push({ id, descricao: recorrencia.descricao, valor: recorrencia.valor, dataVencimento })
  }
  return { geradas, truncado }
}

export interface ResultadoGeracao {
  totalGeradas: number
  recorrencias: { idRecorrencia: number; descricao: string; contas: ContaGerada[]; truncado: boolean }[]
  erros: { idRecorrencia: number; descricao: string; erro: string }[]
  truncado: boolean
}

/**
 * Gera as contas devidas de cada recorrência. A falha de uma não impede as
 * outras: o erro é coletado e a execução segue.
 */
export async function gerarContas(
  recorrencias: Recorrencia[],
  hoje: string,
  repo: RepositorioGeracao,
): Promise<ResultadoGeracao> {
  const resultado: ResultadoGeracao = { totalGeradas: 0, recorrencias: [], erros: [], truncado: false }

  for (const recorrencia of recorrencias) {
    try {
      const { geradas, truncado } = await gerarParaRecorrencia(recorrencia, hoje, repo)
      if (geradas.length || truncado) {
        resultado.recorrencias.push({
          idRecorrencia: recorrencia.id,
          descricao: recorrencia.descricao,
          contas: geradas,
          truncado,
        })
      }
      resultado.totalGeradas += geradas.length
      resultado.truncado ||= truncado
    } catch (err) {
      resultado.erros.push({
        idRecorrencia: recorrencia.id,
        descricao: recorrencia.descricao,
        erro: err instanceof Error ? err.message : String(err),
      })
    }
  }
  return resultado
}
