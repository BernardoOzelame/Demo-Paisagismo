import { AlertCircle, AlertTriangle, Info } from 'lucide-react'

// ─── Estilo por severidade (sino e página) ────────────────────
export const SEVERIDADE = {
  critico: { label: 'Crítico', icon: AlertCircle, cor: 'text-red-600', bg: 'bg-red-50', variant: 'destructive' },
  alerta: { label: 'Alerta', icon: AlertTriangle, cor: 'text-amber-600', bg: 'bg-amber-50', variant: 'warning' },
  info: { label: 'Informativo', icon: Info, cor: 'text-brand-600', bg: 'bg-brand-50', variant: 'default' },
}

export const TIPOS = {
  contaPagarVencendo: 'Conta a pagar vencendo',
  contaPagarAtrasada: 'Conta a pagar atrasada',
  contaReceberAtrasada: 'Conta a receber atrasada',
  estoqueBaixo: 'Estoque baixo',
}

/** Aceita ISO ou 'AAAA-MM-DD HH:mm:ss' (tratado como horário local). */
function paraData(valor) {
  if (!valor) return null
  if (valor instanceof Date) return valor
  const texto = String(valor)
  const data = new Date(/^\d{4}-\d{2}-\d{2} /.test(texto) ? texto.replace(' ', 'T') : texto)
  return Number.isNaN(data.getTime()) ? null : data
}

/** "agora", "há 5 min", "há 3h", "há 2d" ou a data, para itens antigos. */
export function tempoRelativo(valor) {
  const data = paraData(valor)
  if (!data) return ''
  const min = Math.floor((Date.now() - data.getTime()) / 60_000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const horas = Math.floor(min / 60)
  if (horas < 24) return `há ${horas}h`
  const dias = Math.floor(horas / 24)
  if (dias < 30) return `há ${dias}d`
  return new Intl.DateTimeFormat('pt-BR').format(data)
}

/** Data e hora completas (para tooltip). */
export function dataHora(valor) {
  const data = paraData(valor)
  if (!data) return ''
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(data)
}
