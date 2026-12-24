import { useEffect, useRef, useState } from 'react'
import { ArrowDownCircle, ArrowUpCircle, Package, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Modal } from '@/components/ui/modal'
import { NumberInput } from '@/components/ui/number-input'
import { formatQuantity } from '@/lib/utils'

const TIPOS = [
  {
    value: 'entrada',
    label: 'Entrada',
    icon: ArrowUpCircle,
    color: 'text-brand-600',
    borderColor: 'border-brand-600',
    bgColor: 'bg-brand-50',
  },
  {
    value: 'saida',
    label: 'Saída',
    icon: ArrowDownCircle,
    color: 'text-red-500',
    borderColor: 'border-red-500',
    bgColor: 'bg-red-50',
  },
  {
    value: 'ajuste',
    label: 'Balanço',
    icon: SlidersHorizontal,
    color: 'text-amber-500',
    borderColor: 'border-amber-500',
    bgColor: 'bg-amber-50',
  },
]

function AjusteEstoqueModal({ produto, onSalvar, onClose }) {
  const [tipo, setTipo] = useState('entrada')
  const [qtd, setQtd] = useState('')
  const [motivo, setMotivo] = useState('')
  const [salvando, setSalvando] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const saldoAtual = Number(produto?.quantidade ?? 0)
  const qtdNumero = qtd === '' ? null : Number(qtd)
  const qtdValida = qtdNumero !== null && Number.isFinite(qtdNumero)
    // No balanço, 0 é um saldo final legítimo.
    && (tipo === 'ajuste' ? qtdNumero >= 0 : qtdNumero > 0)

  const saldoPrevisto = qtdValida
    ? tipo === 'entrada'
      ? saldoAtual + qtdNumero
      : tipo === 'saida'
        ? saldoAtual - qtdNumero
        : qtdNumero
    : null

  // O backend recusa saída acima do saldo; avisamos antes de enviar.
  const saidaAcimaDoSaldo = tipo === 'saida' && saldoPrevisto !== null && saldoPrevisto < 0

  async function handleSalvar() {
    if (!qtdValida || saidaAcimaDoSaldo) return
    setSalvando(true)
    try {
      await onSalvar({ tipo, quantidade: qtdNumero, motivo: motivo.trim() || undefined })
    } finally {
      setSalvando(false)
    }
  }

  const subtitle = produto?.codigo ? `${produto.nome} · ${produto.codigo}` : produto?.nome ?? 'Produto'
  const unidade = produto?.unidadeMedida ?? ''

  return (
    <Modal title="Ajustar estoque" subtitle={subtitle} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-3 p-3 bg-secondary/50 rounded-lg text-sm">
          <Package className="h-4 w-4 text-muted-foreground" />
          <span className="text-muted-foreground">Estoque atual:</span>
          <span className="font-semibold">
            {formatQuantity(saldoAtual)} {unidade}
          </span>
        </div>

        <div className="space-y-1.5">
          <Label>Tipo</Label>
          <div className="grid grid-cols-3 gap-2">
            {TIPOS.map((t) => {
              const Icon = t.icon
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setTipo(t.value)}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border text-sm transition-all ${tipo === t.value
                    ? `${t.borderColor} ${t.bgColor}`
                    : 'border-border hover:bg-accent'
                    }`}
                >
                  <Icon className={`h-4 w-4 ${tipo === t.value ? t.color : 'text-muted-foreground'}`} />
                  {t.label}
                </button>
              )
            })}
          </div>
          {tipo === 'ajuste' && (
            <p className="text-xs text-muted-foreground">
              Informe o saldo contado no inventário. O sistema registra a diferença.
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label>{tipo === 'ajuste' ? 'Saldo contado' : 'Quantidade'} ({unidade}) *</Label>
          <NumberInput
            ref={inputRef}
            placeholder="0"
            value={qtd}
            onValueChange={setQtd}
            decimals={3}
          />
          {saidaAcimaDoSaldo ? (
            <p className="text-xs text-destructive">
              A saída é maior que o saldo disponível. Use &quot;Balanço&quot; para corrigir o saldo.
            </p>
          ) : saldoPrevisto !== null && (
            <p className="text-xs text-muted-foreground">
              {tipo === 'ajuste' ? 'Saldo final' : 'Novo saldo'}:{' '}
              <span className="font-medium text-foreground">
                {formatQuantity(saldoPrevisto)} {unidade}
              </span>
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label>Motivo</Label>
          <Input
            placeholder="Ex: Compra de fornecedor, Perda, Inventário..."
            value={motivo}
            maxLength={150}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={handleSalvar} disabled={salvando || !qtdValida || saidaAcimaDoSaldo}>
            {salvando ? 'Salvando...' : 'Confirmar'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default AjusteEstoqueModal
