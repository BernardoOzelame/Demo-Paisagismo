import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value ?? 0)
}

export function formatNumber(value, options = {}) {
  return new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 0,
    ...options,
  }).format(Number(value ?? 0))
}

export function formatQuantity(value) {
  return new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 3,
    minimumFractionDigits: 0,
  }).format(Number(value ?? 0))
}

/**
 * A API devolve datas como texto ('AAAA-MM-DD' ou 'AAAA-MM-DD HH:mm:ss').
 * `new Date('2026-12-30')` é meia-noite UTC — no Brasil, ainda dia 29 —, então
 * a data de calendário é montada no fuso local, sem conversão.
 */
export function parseDataLocal(valor) {
  if (!valor) return null
  if (valor instanceof Date) return valor
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(valor))
  if (!m) return new Date(valor)
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/** Diferença em dias de calendário entre hoje e a data (negativo = passou). */
export function diasAte(valor) {
  const data = parseDataLocal(valor)
  if (!data) return null
  const hoje = new Date()
  const inicioHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  return Math.round((data - inicioHoje) / 86_400_000)
}

export function formatDate(date) {
  const data = parseDataLocal(date)
  if (!data || Number.isNaN(data.getTime())) return '—'
  return new Intl.DateTimeFormat('pt-BR').format(data)
}

export function formatCep(cep) {
  if (!cep) return ''
  const digits = String(cep).replace(/\D/g, '')
  if (digits.length <= 5) return digits
  return `${digits.slice(0, 5)}-${digits.slice(5, 8)}`
}

export function formatTelefone(telefone) {
  if (!telefone) return ''
  const digits = telefone.replace(/\D/g, '')
  if (digits.length === 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  if (digits.length === 11) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
  return telefone
}