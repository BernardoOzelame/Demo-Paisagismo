import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, ClipboardList, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select, SelectTrigger, SelectValue,
  SelectContent, SelectItem,
} from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import api from '@/services/api'

export default function NovaCategoria() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const isEdit = Boolean(id)

  const [loading, setLoading] = useState(isEdit)
  const [salvando, setSalvando] = useState(false)
  const [errors, setErrors] = useState({})
  const [categorias, setCategorias] = useState([])

  const [nome, setNome] = useState('')
  const [idPai, setIdPai] = useState('')
  const [status, setStatus] = useState('ativo')

  useEffect(() => {
    api.get('/categorias', { params: { limit: 200, status: 'ativo' } })
      .then(r => setCategorias(r.data.dados ?? []))
      .catch(() => { })
  }, [])

  const categoriasDisponiveisComoPai = categorias.filter(c => !c.idPai && (!isEdit || String(c.id) !== String(id)))

  useEffect(() => {
    if (!isEdit) return
    api.get(`/categorias/${id}`)
      .then(({ data }) => {
        setNome(data.nome ?? '')
        setIdPai(data.idPai ? String(data.idPai) : '')
        setStatus(data.status ?? 'ativo')
      })
      .catch(() => { toast({ title: 'Categoria não encontrada.', variant: 'destructive' }); navigate('/categorias') })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  function validar() {
    const e = {}
    if (!nome.trim()) e.nome = 'Obrigatório'
    setErrors(e)
    return !Object.keys(e).length
  }

  async function handleSalvar() {
    if (!validar()) return
    setSalvando(true)
    try {
      const payload = {
        nome,
        idPai: idPai ? Number(idPai) : null,
        status,
      }

      if (isEdit) {
        await api.put(`/categorias/${id}`, payload)
        toast({ title: 'Categoria atualizada!' })
        navigate(`/categorias/${id}`)
      } else {
        const { data } = await api.post('/categorias', payload)
        toast({ title: 'Categoria criada!' })
        navigate(`/categorias/${data.id}`)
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
            <Button variant="ghost" size="icon" onClick={() => navigate(isEdit ? `/categorias/${id}` : '/categorias')}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h1 className="text-sm font-semibold">{isEdit ? 'Editando categoria...' : 'Criando categoria'}</h1>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate(isEdit ? `/categorias/${id}` : '/categorias')}>Cancelar</Button>
            <Button onClick={handleSalvar} disabled={salvando}>
              {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-brand-600" />
              Informações
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nome *</Label>
              <Input
                value={nome}
                onChange={e => { setNome(e.target.value); setErrors(v => ({ ...v, nome: null })) }}
                className={errors.nome ? 'border-destructive' : ''}
                placeholder="Ex: Plantas, Substratos, Despesas fixas"
              />
              {errors.nome && <p className="text-xs text-destructive">{errors.nome}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Categoria pai</Label>
                <Select value={idPai || 'none-parent'} onValueChange={value => setIdPai(value === 'none-parent' ? '' : value)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sem categoria pai" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none-parent">Sem categoria pai</SelectItem>
                    {categoriasDisponiveisComoPai.map(c => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ativo">Ativa</SelectItem>
                    <SelectItem value="inativo">Inativa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}