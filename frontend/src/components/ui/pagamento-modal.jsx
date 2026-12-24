import { useState, useMemo } from 'react'
import { CreditCard, Loader2 } from 'lucide-react'
import { Button } from './button'
import { Input } from './input'
import { Label } from './label'
import { Modal } from './modal'
import { NumberInput } from './number-input'
import { DatePicker } from './date-picker'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from './select'
import { FORMAS, dividirEmParcelas, hojeIso } from '@/lib/pedidoStatus'
import { formatCurrency } from '@/lib/utils'

const INTERVALOS = [
  { value: 'mensal', label: 'Mensal', meses: 1 },
  { value: 'quinzenal', label: 'Quinzenal', dias: 15 },
  { value: 'semanal', label: 'Semanal', dias: 7 },
]

const MAX_PARCELAS = 60

function paraIso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Soma `vezes` intervalos à data-base. No mensal o dia é preservado
// (31/01 → 28/02 → 31/03), limitado ao último dia de cada mês.
function somarIntervalo(baseIso, intervalo, vezes) {
  const cfg = INTERVALOS.find(i => i.value === intervalo) ?? INTERVALOS[0]
  const [ano, mes, dia] = baseIso.split('-').map(Number)
  if (cfg.meses) {
    const alvo = new Date(ano, mes - 1 + cfg.meses * vezes, 1)
    const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()
    alvo.setDate(Math.min(dia, ultimoDia))
    return paraIso(alvo)
  }
  return paraIso(new Date(ano, mes - 1, dia + cfg.dias * vezes))
}

function gerarDatas(quantidade, primeiro, intervalo) {
  if (!primeiro) return Array.from({ length: quantidade }, () => '')
  return Array.from({ length: quantidade }, (_, i) => somarIntervalo(primeiro, intervalo, i))
}

/**
 * Modal do plano de pagamento (à vista ou parcelado) usado ao criar um pedido
 * e ao converter um orçamento.
 *
 * Os valores das parcelas são só prévia — o servidor divide o total com a
 * mesma regra (floor por parcela, resto na última). `onConfirm` recebe
 * `{ forma, vencimentos: ['AAAA-MM-DD', ...], receberAgora, observacao }`.
 *
 * @param {number} props.total
 * @param {object} [props.inicial] { forma, numeroParcelas } para pré-preencher
 */
export function PagamentoModal({
  total,
  inicial,
  onConfirm,
  onClose,
  salvando = false,
  title = 'Forma de pagamento',
  subtitle,
  descricao,
  confirmLabel = 'Confirmar',
}) {
  const parcelasIniciais = Math.min(MAX_PARCELAS, Math.max(1, Number(inicial?.numeroParcelas) || 1))
  const hoje = hojeIso()

  const [tipo, setTipo] = useState(parcelasIniciais > 1 ? 'parcelado' : 'avista')
  const [forma, setForma] = useState(inicial?.forma || 'pix')
  const [observacao, setObservacao] = useState('')
  const [dataAvista, setDataAvista] = useState(hoje)
  const [receberAgora, setReceberAgora] = useState(false)
  const [quantidade, setQuantidade] = useState(String(parcelasIniciais > 1 ? parcelasIniciais : 2))
  const [primeiroVencimento, setPrimeiroVencimento] = useState(() => somarIntervalo(hoje, 'mensal', 1))
  const [intervalo, setIntervalo] = useState('mensal')
  // Datas editadas manualmente, por índice; o resto segue o cálculo automático
  const [ajustes, setAjustes] = useState({})

  const quantidadeNum = Math.min(MAX_PARCELAS, Math.max(1, Math.floor(Number(quantidade) || 1)))
  const quantidadeInvalida = !(Number(quantidade) >= 1 && Number(quantidade) <= MAX_PARCELAS)

  const datas = useMemo(() => {
    const geradas = gerarDatas(quantidadeNum, primeiroVencimento, intervalo)
    return geradas.map((d, i) => ajustes[i] ?? d)
  }, [quantidadeNum, primeiroVencimento, intervalo, ajustes])

  const valores = dividirEmParcelas(total, tipo === 'avista' ? 1 : quantidadeNum)
  const podeReceberAgora = Boolean(dataAvista) && dataAvista <= hoje

  let erro = null
  if (!forma) erro = 'Escolha a forma de pagamento.'
  else if (tipo === 'avista' && !dataAvista) erro = 'Informe a data.'
  else if (tipo === 'parcelado') {
    if (quantidadeInvalida) erro = `A quantidade de parcelas deve ser de 1 a ${MAX_PARCELAS}.`
    else if (datas.some(d => !d)) erro = 'Informe o vencimento de todas as parcelas.'
    else if (datas.some((d, i) => i > 0 && d < datas[i - 1])) erro = 'Os vencimentos devem estar em ordem crescente.'
  }

  function mudarBase(setter) {
    return valor => { setter(valor); setAjustes({}) }
  }

  function confirmar() {
    if (erro) return
    const obs = observacao.trim() || null
    if (tipo === 'avista') {
      onConfirm({ forma, vencimentos: [dataAvista], receberAgora: receberAgora && podeReceberAgora, observacao: obs })
    } else {
      onConfirm({ forma, vencimentos: datas, receberAgora: false, observacao: obs })
    }
  }

  return (
    <Modal title={title} subtitle={subtitle} onClose={salvando ? undefined : onClose} width="max-w-2xl">
      <div className="space-y-4">
        {descricao && <div className="text-xs text-muted-foreground">{descricao}</div>}

        <div className="flex items-center justify-between rounded-lg bg-secondary/50 px-3 py-2">
          <span className="flex items-center gap-2 text-sm">
            <CreditCard className="h-4 w-4 text-brand-600" />
            Total
          </span>
          <span className="font-semibold tabular-nums">{formatCurrency(total)}</span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Condição *</Label>
            <Select value={tipo} onValueChange={setTipo}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="avista">À vista</SelectItem>
                <SelectItem value="parcelado">Parcelado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Forma de pagamento *</Label>
            <Select value={forma} onValueChange={setForma}>
              <SelectTrigger><SelectValue placeholder="Selecionar..." /></SelectTrigger>
              <SelectContent>
                {FORMAS.map(f => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {tipo === 'avista' ? (
          <div className="space-y-3">
            <div className="space-y-1.5 max-w-xs">
              <Label>Vencimento *</Label>
              <DatePicker value={dataAvista} onChange={setDataAvista} />
            </div>
            <label className={`flex items-center gap-2 text-sm ${podeReceberAgora ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}>
              <input
                type="checkbox"
                className="h-4 w-4 accent-brand-600"
                checked={receberAgora && podeReceberAgora}
                disabled={!podeReceberAgora}
                onChange={e => setReceberAgora(e.target.checked)}
              />
              Já recebido (registrar recebimento agora)
            </label>
            {!podeReceberAgora && (
              <p className="text-xs text-muted-foreground">
                Só é possível registrar o recebimento quando o vencimento é hoje ou uma data passada.
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Parcelas *</Label>
                <NumberInput
                  value={quantidade}
                  onValueChange={mudarBase(setQuantidade)}
                  decimals={0}
                  className={quantidadeInvalida ? 'border-destructive' : ''}
                />
              </div>
              <div className="space-y-1.5">
                <Label>1º vencimento *</Label>
                <DatePicker value={primeiroVencimento} onChange={mudarBase(setPrimeiroVencimento)} />
              </div>
              <div className="space-y-1.5">
                <Label>Intervalo</Label>
                <Select value={intervalo} onValueChange={mudarBase(setIntervalo)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {INTERVALOS.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {!quantidadeInvalida && (
              <div className="rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border">
                      <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground">Parcela</th>
                      <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground">Vencimento</th>
                      <th className="text-right py-2 px-3 text-xs font-medium text-muted-foreground">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {datas.map((data, i) => (
                      <tr key={i} className="border-b border-border last:border-0">
                        <td className="py-2 px-3 text-muted-foreground">{i + 1}/{quantidadeNum}</td>
                        <td className="py-2 px-3">
                          <DatePicker
                            value={data}
                            onChange={v => setAjustes(prev => ({ ...prev, [i]: v }))}
                            className="h-8"
                          />
                        </td>
                        <td className="py-2 px-3 text-right font-medium tabular-nums">{formatCurrency(valores[i])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              O total é dividido igualmente; a diferença de centavos fica na última parcela.
            </p>
          </>
        )}

        <div className="space-y-1.5">
          <Label>{tipo === 'parcelado' ? 'Observação (vale para todas as parcelas)' : 'Observação'}</Label>
          <Input value={observacao} onChange={e => setObservacao(e.target.value)} placeholder="Opcional" />
        </div>

        {erro && <p className="text-xs text-destructive">{erro}</p>}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button variant="outline" type="button" onClick={onClose} disabled={salvando}>Cancelar</Button>
          <Button type="button" onClick={confirmar} disabled={Boolean(erro) || salvando}>
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
