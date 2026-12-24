import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Loader2, FileText, Repeat, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { AnexosCard } from '@/components/ui/anexos-card'
import { useToast } from '@/components/ui/toast'
import { formatCurrency, formatDate } from '@/lib/utils'
import api from '@/services/api'

const STATUS_CONFIG = {
  pendente: { label: 'Pendente', variant: 'secondary' },
  atrasado: { label: 'Atrasado', variant: 'destructive' },
  pago: { label: 'Pago', variant: 'default' },
  cancelado: { label: 'Cancelado', variant: 'destructive' },
}

export default function DetalheContaPagar() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()

  const [conta, setConta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [confirmarCancelamentoAberto, setConfirmarCancelamentoAberto] = useState(false)

  async function carregar() {
    setLoading(true)
    try {
      const { data } = await api.get(`/contas-pagar/${id}`)
      setConta(data)
    } catch {
      toast({ title: 'Erro', description: 'Conta não encontrada.', variant: 'destructive' })
      navigate('/contas-pagar')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  async function pagar() {
    setSalvando(true)
    try {
      const { data } = await api.patch(`/contas-pagar/${id}/quitar`)
      setConta(data)
      toast({ title: 'Conta paga!' })
    } catch (err) {
      toast({ title: 'Erro', description: err.response?.data?.erro, variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function cancelar() {
    setSalvando(true)
    try {
      await api.patch(`/contas-pagar/${id}/cancelar`)
      toast({ title: 'Conta cancelada!' })
      await carregar()
    } catch (err) {
      toast({ title: 'Erro', description: err.response?.data?.erro, variant: 'destructive' })
    } finally {
      setSalvando(false)
      setConfirmarCancelamentoAberto(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!conta) return null

  const cfg = STATUS_CONFIG[conta.status] ?? STATUS_CONFIG.pendente
  const podeEditar = conta.status !== 'pago' && conta.status !== 'cancelado'

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/contas-pagar')}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-sm font-semibold leading-none">Conta a pagar</h1>
              <p className="text-xs text-muted-foreground mt-1">#{conta.id}</p>
            </div>
            <Badge variant={cfg.variant} className="gap-1">
              {cfg.label}
            </Badge>
            {conta.idRecorrencia && (
              <Badge variant="secondary" className="gap-1">
                <Repeat className="h-3 w-3" />
                Gerada automaticamente
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            {podeEditar && (
              <Button variant="outline" onClick={() => navigate(`/contas-pagar/${id}/editar`)}>
                <Pencil className="h-4 w-4 mr-1" />
                
                Editar
              </Button>
            )}
            {(conta.status === 'pendente' || conta.status === 'atrasado') && (
              <Button disabled={salvando} onClick={pagar}>
                {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Pagar'}
              </Button>
            )}
            {conta.status !== 'cancelado' && conta.status !== 'pago' && (
              <Button
                variant="destructive"
                disabled={salvando}
                onClick={() => setConfirmarCancelamentoAberto(true)}
              >
                Cancelar
              </Button>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmarCancelamentoAberto}
        title="Cancelar esta conta?"
        description={
          <>
            Esta conta será marcada como cancelada e deixará de aparecer nas listas de
            contas ativas.
          </>
        }
        confirmLabel="Cancelar conta"
        variant="destructive"
        onConfirm={cancelar}
        onClose={() => setConfirmarCancelamentoAberto(false)}
      />

      <div className="max-w-6xl mx-auto px-6 py-6 space-y-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-brand-600" />
              Dados da conta
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground text-xs">Descrição</p>
                <p className="font-medium">{conta.descricao}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Vencimento</p>
                <p className="font-medium">{formatDate(conta.dataVencimento)}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Valor</p>
                <p className="font-medium">{formatCurrency(conta.valor)}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Data de pagamento</p>
                <p className="font-medium">{conta.dataPagamento ? formatDate(conta.dataPagamento) : '—'}</p>
              </div>
            </div>

            {conta.observacao && (
              <div className="pt-2 border-t border-border">
                <p className="text-xs text-muted-foreground mb-1">Observação</p>
                <p className="text-sm whitespace-pre-wrap">{conta.observacao}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <AnexosCard endpoint={`/contas-pagar/${id}/anexos`} readOnly />
      </div>
    </div>
  )
}