/** Data de hoje ('YYYY-MM-DD') no fuso informado, independente do fuso do servidor. */
export function hojeNoFuso(timeZone: string, agora: Date = new Date()): string {
  // en-CA formata como AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora)
}
