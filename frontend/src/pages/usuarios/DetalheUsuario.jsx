import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Mail, Pencil, Loader2, UserCircle2, ClipboardList } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/components/ui/toast'
import { formatDate } from '@/lib/utils'
import api from '@/services/api'

const STATUS_CFG = {
  ativo: { label: 'Ativo', variant: 'default' },
  inativo: { label: 'Inativo', variant: 'secondary' },
}

export default function DetalheUsuario() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [usuario, setUsuario] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get(`/usuarios/${id}`)
      .then(({ data }) => setUsuario(data))
      .catch(() => {
        toast({ title: 'Usuário não encontrado.', variant: 'destructive' })
        navigate('/usuarios')
      })
      .finally(() => setLoading(false))
  }, [id, navigate, toast])

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
  if (!usuario) return null

  const cfg = STATUS_CFG[usuario.status] ?? STATUS_CFG.ativo

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/usuarios')}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-sm font-semibold leading-none">{usuario.nome}</h1>
              <p className="text-xs text-muted-foreground mt-1">#{usuario.id}</p>
            </div>
            <Badge variant={cfg.variant}>{cfg.label}</Badge>
          </div>
          <Button variant="outline" onClick={() => navigate(`/usuarios/${id}/editar`)}>
            <Pencil className="h-4 w-4 mr-1.5" />Editar
          </Button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-6 grid grid-cols-3 gap-5">
        <div className="col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-brand-600" />
                Informações
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">E-mail:</span>
                <span className="font-medium">{usuario.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <UserCircle2 className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Status:</span>
                <span className="font-medium">{cfg.label}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Criado em:</span>
                <span className="font-medium">{formatDate(usuario.created_at)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Atualizado em:</span>
                <span className="font-medium">{formatDate(usuario.updated_at)}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <div>
          <Card>
            <CardContent className="pt-5">
              <div className="text-center pb-3 border-b border-border">
                <div className="h-14 w-14 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xl font-semibold mx-auto mb-2">
                  {usuario.nome?.charAt(0).toUpperCase()}
                </div>
                <p className="font-semibold text-sm">{usuario.nome}</p>
                <p className="text-xs text-muted-foreground mt-1">{usuario.email}</p>
              </div>
              <div className="space-y-2 text-sm mt-4">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Perfil</span>
                  <span className="font-medium">Usuário do sistema</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <span className="font-medium">{cfg.label}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
