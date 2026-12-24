export const LIMITE_MAXIMO = 200

/**
 * Valores ausentes ou inválidos ('abc', -2) caem no padrão em vez de chegar
 * crus ao SQL, e `limit` tem teto.
 */
export function normalizarPaginacao(
  { page, limit }: { page?: unknown; limit?: unknown },
  limitPadrao = 20,
) {
  const pagina = Math.max(1, Math.trunc(Number(page)) || 1)
  const porPagina = Math.min(Math.max(1, Math.trunc(Number(limit)) || limitPadrao), LIMITE_MAXIMO)
  return { page: pagina, limit: porPagina, offset: (pagina - 1) * porPagina }
}
