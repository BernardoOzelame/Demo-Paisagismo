import { useState, useEffect } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ChevronLeft, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NumberInput } from '@/components/ui/number-input'
import { DatePicker } from '@/components/ui/date-picker'
import { CategoriaSelect } from '@/components/ui/categoria-select'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import ClienteSearch from '@/components/ui/cliente-search'
import { useToast } from '@/components/ui/toast'
import { formatCurrency } from '@/lib/utils'
import api from '@/services/api'

// O Select (Radix) não aceita valor vazio; este marca "sem projeto"
const SEM_PROJETO = 'nenhum'

function mesclarProjetos(base, extras) {
  const ids = new Set(base.map(p => p.id))
  return [...base, ...extras.filter(p => p?.id && !ids.has(p.id))]
}

export default function NovaContaReceber() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const isEdit = Boolean(id)
  const [searchParams] = useSearchParams()
  // Vindo do detalhe de um projeto (?idProjeto=), a conta já nasce vinculada a ele
  const idProjetoInicial = isEdit ? null : (Number(searchParams.get('idProjeto')) || null)

  const [loading, setLoading] = useState(isEdit)
  const [salvando, setSalvando] = useState(false)
  const [errors, setErrors] = useState({})

  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [dataVencimento, setDataVencimento] = useState('')
  const [observacao, setObservacao] = useState('')
  const [idCategoria, setIdCategoria] = useState(null)
  const [cliente, setCliente] = useState(null)
  const [idProjeto, setIdProjeto] = useState(idProjetoInicial)
  const [projetos, setProjetos] = useState([])
  // Com recebimentos registrados o backend trava o valor; a tela avisa antes
  const [valorRecebido, setValorRecebido] = useState(0)

  useEffect(() => {
    if (!isEdit) return
    api.get(`/contas-receber/${id}`)
      .then(({ data }) => {
        setDescricao(data.descricao ?? '')
        setValor(data.valor ?? '')
        setDataVencimento(data.dataVencimento ? String(data.dataVencimento).slice(0, 10) : '')
        setObservacao(data.observacao ?? '')
        setIdCategoria(data.idCategoria ?? null)
        setCliente(data.idCliente ? { id: data.idCliente, nome: data.clienteNome } : null)
        setIdProjeto(data.idProjeto ?? null)
        // Garante que o projeto vinculado apareça no select mesmo fora da primeira página
        if (data.idProjeto) setProjetos(prev => mesclarProjetos(prev, [{ id: data.idProjeto, nome: data.projetoNome }]))
        setValorRecebido(data.valorRecebido ?? 0)
      })
      .catch(() => { toast({ title: 'Conta não encontrada.', variant: 'destructive' }); navigate('/contas-receber') })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    api.get('/projetos', { params: { limit: 200 } })
      .then(({ data }) => setProjetos(prev => mesclarProjetos(data.dados ?? [], prev)))
      .catch(() => { })
  }, [])

  useEffect(() => {
    if (!idProjetoInicial) return
    // Sugere o cliente quando o projeto tem um único cliente vinculado
    api.get(`/projetos/${idProjetoInicial}`)
      .then(({ data }) => {
        setProjetos(prev => mesclarProjetos(prev, [{ id: data.id, nome: data.nome }]))
        if (data.clientes?.length === 1) {
          setCliente(atual => atual ?? { id: data.clientes[0].id, nome: data.clientes[0].nome })
        }
      })
      .catch(() => setIdProjeto(null))
  }, [idProjetoInicial])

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
        idCliente: cliente?.id ?? null,
        idProjeto: idProjeto ?? null,
      }
      if (isEdit) {
        await api.put(`/contas-receber/${id}`, payload)
        toast({ title: 'Conta atualizada!' })
        navigate(`/contas-receber/${id}`)
      } else {
        const { data } = await api.post('/contas-receber', payload)
        toast({ title: 'Conta criada!' })
        navigate(`/contas-receber/${data.id}`)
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

  const voltar = () => navigate(isEdit ? `/contas-receber/${id}` : idProjetoInicial ? `/projetos/${idProjetoInicial}` : '/contas-receber')

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={voltar}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h1 className="text-sm font-semibold">{isEdit ? 'Editando conta a receber...' : 'Nova conta a receber'}</h1>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={voltar}>Cancelar</Button>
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
                placeholder="Ex: Parcela do projeto, manutenção mensal..."
              />
              {errors.descricao && <p className="text-xs text-destructive">{errors.descricao}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Cliente</Label>
                <ClienteSearch value={cliente} onChange={setCliente} />
              </div>

              <div className="space-y-1.5">
                <Label>Projeto</Label>
                <Select
                  value={idProjeto ? String(idProjeto) : SEM_PROJETO}
                  onValueChange={v => setIdProjeto(v === SEM_PROJETO ? null : Number(v))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectItem value={SEM_PROJETO}>Nenhum</SelectItem>
                    {projetos.map(p => (
                      <SelectItem key={p.id} value={String(p.id)}>{p.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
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
                  disabled={valorRecebido > 0}
                  className={errors.valor ? 'border-destructive' : ''}
                />
                {valorRecebido > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Já foram recebidos {formatCurrency(valorRecebido)}. Estorne os recebimentos para alterar o valor.
                  </p>
                )}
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
      </div>
    </div>
  )
}
