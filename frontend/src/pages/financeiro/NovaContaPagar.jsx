import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NumberInput } from '@/components/ui/number-input'
import { DatePicker } from '@/components/ui/date-picker'
import { AnexosCard } from '@/components/ui/anexos-card'
import { CategoriaSelect } from '@/components/ui/categoria-select'
import { useToast } from '@/components/ui/toast'
import api from '@/services/api'

export default function NovaContaPagar() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const isEdit = Boolean(id)

  const [loading, setLoading] = useState(isEdit)
  const [salvando, setSalvando] = useState(false)
  const [errors, setErrors] = useState({})
  const anexosRef = useRef(null)

  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [dataVencimento, setDataVencimento] = useState('')
  const [observacao, setObservacao] = useState('')
  const [idCategoria, setIdCategoria] = useState(null)

  // Carrega dados para edição
  useEffect(() => {
    if (!isEdit) return
    api.get(`/contas-pagar/${id}`)
      .then(({ data }) => {
        setDescricao(data.descricao ?? '')
        setValor(data.valor ?? '')
        setDataVencimento(data.dataVencimento ? String(data.dataVencimento).slice(0, 10) : '')
        setObservacao(data.observacao ?? '')
        setIdCategoria(data.idCategoria ?? null)
      })
      .catch(() => { toast({ title: 'Conta não encontrada.', variant: 'destructive' }); navigate('/contas-pagar') })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  function validar() {
    const e = {}
    if (!descricao.trim()) e.descricao = 'Obrigatório'
    if (!valor) e.valor = 'Obrigatório'
    if (!dataVencimento) e.dataVencimento = 'Obrigatório'
    setErrors(e)
    return !Object.keys(e).length
  }

  async function handleSalvar() {
    if (!validar()) return
    setSalvando(true)
    try {
      const payload = {
        descricao,
        valor: Number(valor),
        dataVencimento,
        observacao: observacao || null,
        idCategoria,
      }

      if (isEdit) {
        await api.put(`/contas-pagar/${id}`, payload)

        let falhasAnexos = []
        if (anexosRef.current?.temPendentes) {
          const resultado = await anexosRef.current.uploadPendentes(`/contas-pagar/${id}/anexos`)
          falhasAnexos = resultado?.falhas ?? []
        }

        toast(
          falhasAnexos.length
            ? {
              title: 'Conta atualizada, mas alguns anexos falharam.',
              description: falhasAnexos.join(', '),
              variant: 'destructive',
            }
            : { title: 'Conta atualizada!' }
        )
        navigate('/contas-pagar')
      } else {
        const { data } = await api.post('/contas-pagar', payload)

        let falhasAnexos = []
        if (anexosRef.current?.temPendentes) {
          const resultado = await anexosRef.current.uploadPendentes(`/contas-pagar/${data.id}/anexos`)
          falhasAnexos = resultado?.falhas ?? []
        }

        toast(
          falhasAnexos.length
            ? {
              title: 'Conta criada, mas alguns anexos falharam.',
              description: falhasAnexos.join(', '),
              variant: 'destructive',
            }
            : { title: 'Conta criada!' }
        )
        navigate('/contas-pagar')
      }
    } catch (err) {
      toast({ title: 'Erro ao salvar', description: err.response?.data?.erro, variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/contas-pagar')}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h1 className="text-sm font-semibold">{isEdit ? 'Editando conta...' : 'Criando conta'}</h1>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate('/contas-pagar')}>Cancelar</Button>
            <Button onClick={handleSalvar} disabled={salvando}>
              {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 space-y-5">
        <Card>
          <CardHeader><CardTitle>Dados da conta</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Descrição *</Label>
              <Input
                value={descricao}
                onChange={e => { setDescricao(e.target.value); setErrors(v => ({ ...v, descricao: null })) }}
                className={errors.descricao ? 'border-destructive' : ''}
                placeholder="Ex: Fornecedor, aluguel, insumos..."
              />
              {errors.descricao && <p className="text-xs text-destructive">{errors.descricao}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Valor *</Label>
                <NumberInput
                  prefix="R$"
                  placeholder="0,00"
                  value={valor}
                  onValueChange={v => { setValor(v); setErrors(e => ({ ...e, valor: null })) }}
                  decimals={2}
                  fixedDecimals
                  className={errors.valor ? 'border-destructive' : ''}
                />
                {errors.valor && <p className="text-xs text-destructive">{errors.valor}</p>}
              </div>

              <div className="space-y-1.5">
                <Label>Vencimento *</Label>
                <DatePicker
                  value={dataVencimento}
                  onChange={v => { setDataVencimento(v); setErrors(e => ({ ...e, dataVencimento: null })) }}
                />
                {errors.dataVencimento && <p className="text-xs text-destructive">{errors.dataVencimento}</p>}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Categoria</Label>
              <CategoriaSelect value={idCategoria} onChange={setIdCategoria} />
            </div>

            <div className="space-y-1.5">
              <Label>Observação</Label>
              <Textarea value={observacao} onChange={e => setObservacao(e.target.value)}
                placeholder="Detalhes adicionais..." />
            </div>
          </CardContent>
        </Card>
        <div className="col-span-2 space-y-5">
          <AnexosCard
            ref={anexosRef}
            endpoint={isEdit ? `/contas-pagar/${id}/anexos` : null}
          />
        </div>
      </div>
    </div>
  )
}