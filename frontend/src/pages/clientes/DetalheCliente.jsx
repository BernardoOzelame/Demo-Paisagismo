import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
    ChevronLeft, Pencil, Phone, Mail, MapPin, Loader2,
    User,
    FileText,
    FolderKanban,
    Plus,
    ShoppingCart,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/components/ui/toast'
import { formatCurrency, formatDate, formatTelefone } from '@/lib/utils'
import { statusPedidoConfig } from '@/lib/pedidoStatus'
import api from '@/services/api'
import { statusProjeto } from '@/pages/projetos/statusProjeto'

const AVATAR_COLORS = [
    { bg: 'bg-brand-100', text: 'text-brand-700' },
    { bg: 'bg-purple-100', text: 'text-purple-700' },
    { bg: 'bg-rose-100', text: 'text-rose-700' },
    { bg: 'bg-blue-100', text: 'text-blue-700' },
    { bg: 'bg-amber-100', text: 'text-amber-700' },
    { bg: 'bg-green-100', text: 'text-green-700' },
    { bg: 'bg-cyan-100', text: 'text-cyan-700' },
    { bg: 'bg-indigo-100', text: 'text-indigo-700' },
]

function getColorForId(id) {
    const hash = Number(id) || 0
    return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

function formatCpfCnpj(cpfcnpj) {
    if (!cpfcnpj) return ''
    const digits = cpfcnpj.replace(/\D/g, '')
    if (digits.length === 11) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`
    if (digits.length === 14) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`
    return cpfcnpj
}


export default function DetalheCliente() {
    const { id } = useParams()
    const navigate = useNavigate()
    const toast = useToast()

    const [cliente, setCliente] = useState(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        api.get(`/clientes/${id}`)
            .then(({ data }) => setCliente(data))
            .catch(() => {
                toast({ title: 'Cliente não encontrado.', variant: 'destructive' })
                navigate('/clientes')
            })
            .finally(() => setLoading(false))
    // Recarrega só quando o id muda (toast/navigate não precisam disparar nova busca)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id])

    if (loading) return (
        <div className="flex items-center justify-center h-64">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
    )

    if (!cliente) return null


    return (
        <div className="min-h-screen bg-background">
            {/* Header */}
            <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
                <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
                    <div className="flex items-center gap-3">
                        <Button variant="ghost" size="icon" onClick={() => navigate('/clientes')}>
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <div>
                            <h1 className="text-sm font-semibold leading-none">{cliente.nome}</h1>
                            <p className="text-xs text-muted-foreground mt-1">
                                {cliente.tipo === 'juridica' ? 'Pessoa jurídica' : 'Pessoa física'}
                            </p>
                        </div>
                        <Badge variant={cliente.status === 'ativo' ? 'default' : 'secondary'}>
                            {cliente.status === 'ativo' ? 'Ativo' : 'Inativo'}
                        </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" onClick={() => navigate(`/clientes/${id}/editar`)}>
                            <Pencil className="h-4 w-4 mr-1.5" />
                            Editar
                        </Button>
                    </div>
                </div>
            </div>

            <div className="max-w-6xl mx-auto px-6 py-6 grid grid-cols-3 gap-5">

                {/* ── Coluna principal ── */}
                <div className="col-span-2 space-y-5">

                    {/* Contatos */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <User className="h-4 w-4 text-brand-600" />
                                Contatos
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            {cliente.cpfcnpj && (
                                <p className="text-sm text-muted-foreground">
                                    <span className="font-medium text-foreground">
                                        {cliente.tipo === 'juridica' ? 'CNPJ' : 'CPF'}:
                                    </span>{' '}{formatCpfCnpj(cliente.cpfcnpj)}
                                </p>
                            )}
                            {cliente.telefone && (
                                <div className="flex items-center gap-2 text-sm">
                                    <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                                    {formatTelefone(cliente.telefone)}
                                </div>
                            )}
                            {cliente.whatsapp && (
                                <div className="flex items-center gap-2 text-sm">
                                    <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                                    {formatTelefone(cliente.whatsapp)} <span className="text-xs text-muted-foreground">(WhatsApp)</span>
                                </div>
                            )}
                            {cliente.email && (
                                <div className="flex items-center gap-2 text-sm">
                                    <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                                    {cliente.email}
                                </div>
                            )}
                            {!cliente.telefone && !cliente.email && !cliente.whatsapp && (
                                <p className="text-sm text-muted-foreground italic">Nenhum contato cadastrado</p>
                            )}
                        </CardContent>
                    </Card>

                    {/* Projetos */}
                    <Card>
                        <CardHeader>
                            <div className="flex items-center justify-between">
                                <CardTitle className="flex items-center gap-2">
                                    <FolderKanban className="h-4 w-4 text-brand-600" />
                                    Projetos
                                </CardTitle>
                                <Button size="sm" variant="outline" onClick={() => navigate(`/projetos/novo?idCliente=${cliente.id}`)}>
                                    <Plus className="h-3.5 w-3.5 mr-1" />
                                    Novo projeto
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent>
                            {!cliente.projetos?.length
                                ? <p className="text-sm text-muted-foreground italic">Nenhum projeto vinculado</p>
                                : (
                                    <div className="divide-y divide-border">
                                        {cliente.projetos.map(p => {
                                            const cfg = statusProjeto(p.status)
                                            return (
                                                <div key={p.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                                    <button type="button" className="text-sm font-medium text-brand-700 hover:underline truncate text-left"
                                                        onClick={() => navigate(`/projetos/${p.id}`)}>
                                                        {p.nome}
                                                    </button>
                                                    <Badge variant={cfg.variant} className="shrink-0">{cfg.label}</Badge>
                                                </div>
                                            )
                                        })}
                                    </div>
                                )}
                        </CardContent>
                    </Card>

                    {/* Endereços */}
                    {cliente.enderecos?.length > 0 && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <MapPin className="h-4 w-4 text-brand-600" />
                                    {cliente.enderecos?.length === 1 ? 'Endereço' : 'Endereços'}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {cliente.enderecos.map((e, i) => (
                                    <div key={e.id ?? i} className="flex items-start gap-3 pl-1">
                                        <div>
                                            <p className="text-sm">
                                                {e.logradouro}, {e.numero}
                                                {e.complemento ? `, ${e.complemento}` : ''} — {e.bairro}
                                            </p>
                                            <p className="text-xs text-muted-foreground">{e.cidade}/{e.uf} · {e.cep}</p>
                                            {e.referencia && <p className="text-xs text-muted-foreground">{e.referencia}</p>}
                                            {e.principal === 1 && (
                                                <Badge variant="secondary" className="text-[10px] mt-1">Principal</Badge>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    )}

                    {/* Observação */}
                    {cliente.observacao && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <FileText className="h-4 w-4 text-brand-600" />
                                    Observações
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{cliente.observacao}</p>
                            </CardContent>
                        </Card>
                    )}
                </div>

                {/* ── Sidebar ── */}
                <div className="space-y-5">
                    <Card>
                        <CardContent className="pt-5 space-y-3">
                            <div className="text-center">
                                <div className={`h-14 w-14 rounded-full flex items-center justify-center text-xl font-semibold mx-auto mb-2 ${getColorForId(cliente.id).bg} ${getColorForId(cliente.id).text}`}>
                                    {cliente.nome.charAt(0).toUpperCase()}
                                </div>
                                <p className="font-semibold text-sm">{cliente.nome}</p>
                                <p className="text-xs text-muted-foreground">
                                    Cliente desde {formatDate(cliente.created_at)}
                                </p>
                            </div>

                        </CardContent>
                    </Card>

                    <PedidosCliente idCliente={cliente.id} />
                </div>
            </div>
        </div>
    )
}

// Últimos pedidos do cliente (card compacto da sidebar)
function PedidosCliente({ idCliente }) {
    const navigate = useNavigate()
    const [pedidos, setPedidos] = useState(null)
    const [total, setTotal] = useState(0)

    useEffect(() => {
        api.get('/pedidos', { params: { idCliente, limit: 5 } })
            .then(({ data }) => { setPedidos(data.dados ?? []); setTotal(data.total ?? 0) })
            .catch(() => setPedidos([]))
    }, [idCliente])

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <ShoppingCart className="h-4 w-4 text-brand-600" />
                    Pedidos
                    {total > 0 && <span className="text-xs font-normal text-muted-foreground">({total})</span>}
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
                {pedidos === null
                    ? <div className="h-4 rounded bg-muted animate-pulse" />
                    : pedidos.length === 0
                        ? <p className="text-sm text-muted-foreground italic">Nenhum pedido</p>
                        : pedidos.map(p => {
                            const cfg = statusPedidoConfig(p.status)
                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => navigate(`/pedidos/${p.id}`)}
                                    className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 -mx-2 text-left hover:bg-accent transition-colors"
                                >
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium">Pedido #{p.id}</p>
                                        <p className="text-xs text-muted-foreground">{formatDate(p.data)} · {formatCurrency(p.total)}</p>
                                    </div>
                                    <Badge variant={cfg.variant} className="shrink-0">{cfg.label}</Badge>
                                </button>
                            )
                        })}
            </CardContent>
        </Card>
    )
}