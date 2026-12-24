import { useEffect, useState } from 'react'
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

export default function NovoUsuario() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const isEdit = Boolean(id)

  const [loading, setLoading] = useState(isEdit)
  const [salvando, setSalvando] = useState(false)
  const [errors, setErrors] = useState({})
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [status, setStatus] = useState('ativo')

  useEffect(() => {
    if (!isEdit) return

    api.get(`/usuarios/${id}`)
      .then(({ data }) => {
        setNome(data.nome ?? '')
        setEmail(data.email ?? '')
        setStatus(data.status ?? 'ativo')
      })
      .catch(() => {
        toast({ title: 'Usuário não encontrado.', variant: 'destructive' })
        navigate('/usuarios')
      })
      .finally(() => setLoading(false))
  }, [id, isEdit, navigate, toast])

  function validar() {
    const e = {}
    if (!nome.trim()) e.nome = 'Obrigatório'
    if (!email.trim()) e.email = 'Obrigatório'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = 'E-mail inválido'
    if (!isEdit && !senha.trim()) e.senha = 'Obrigatório'
    else if (senha && senha.length < 8) e.senha = 'Mínimo de 8 caracteres'
    if (senha && senha !== confirmarSenha) e.confirmarSenha = 'As senhas não conferem'
    setErrors(e)
    return !Object.keys(e).length
  }

  async function handleSalvar() {
    if (!validar()) return

    setSalvando(true)
    try {
      const payload = { nome, email, status }
      if (senha) payload.senha = senha

      if (isEdit) {
        await api.put(`/usuarios/${id}`, payload)
        toast({ title: 'Usuário atualizado!' })
        navigate(`/usuarios/${id}`)
      } else {
        const { data } = await api.post('/usuarios', payload)
        toast({ title: 'Usuário criado!' })
        navigate(`/usuarios/${data.id}`)
      }
    } catch (err) {
      toast({ title: 'Erro ao salvar', description: err.response?.data?.erro, variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  )

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/usuarios')}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h1 className="text-sm font-semibold">
              {isEdit ? 'Editando usuário' : 'Criando usuário'}
            </h1>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate('/usuarios')}>Cancelar</Button>
            <Button onClick={handleSalvar} disabled={salvando}>
              {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-brand-600" />
              Dados do usuário
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Nome *</Label>
                <Input
                  value={nome}
                  onChange={e => { setNome(e.target.value); setErrors(v => ({ ...v, nome: null })) }}
                  className={errors.nome ? 'border-destructive' : ''}
                  placeholder="Nome completo"
                />
                {errors.nome && <p className="text-xs text-destructive">{errors.nome}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ativo">Ativo</SelectItem>
                    <SelectItem value="inativo">Inativo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>E-mail *</Label>
              <Input
                type="email"
                value={email}
                onChange={e => { setEmail(e.target.value); setErrors(v => ({ ...v, email: null })) }}
                className={errors.email ? 'border-destructive' : ''}
                placeholder="email@exemplo.com"
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>{isEdit ? 'Nova senha (opcional)' : 'Senha *'}</Label>
                <Input
                  type="password"
                  value={senha}
                  onChange={e => { setSenha(e.target.value); setErrors(v => ({ ...v, senha: null, confirmarSenha: null })) }}
                  className={errors.senha ? 'border-destructive' : ''}
                  placeholder="••••••••"
                />
                {errors.senha && <p className="text-xs text-destructive">{errors.senha}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Confirmar senha</Label>
                <Input
                  type="password"
                  value={confirmarSenha}
                  onChange={e => { setConfirmarSenha(e.target.value); setErrors(v => ({ ...v, confirmarSenha: null })) }}
                  className={errors.confirmarSenha ? 'border-destructive' : ''}
                  placeholder="••••••••"
                />
                {errors.confirmarSenha && <p className="text-xs text-destructive">{errors.confirmarSenha}</p>}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
