import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
    ChevronLeft, Loader2, Pencil, Trash2, FolderKanban, Users, MapPin, Wallet,
    ArrowDownCircle, Plus, Play, CheckCircle2, RotateCcw, XCircle, Undo2, Phone, Mail,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { AnexosCard } from '@/components/ui/anexos-card'
import { useToast } from '@/components/ui/toast'
import { formatCurrency, formatDate, formatCep, formatTelefone } from '@/lib/utils'
import api from '@/services/api'
import { statusProjeto } from './statusProjeto'

const STATUS_CONTA = {
    pendente: { label: 'Pendente', variant: 'secondary' },
    parcial: { label: 'Parcial', variant: 'warning' },
    atrasado: { label: 'Atrasado', variant: 'destructive' },
    recebido: { label: 'Recebido', variant: 'default' },
    cancelado: { label: 'Cancelado', variant: 'destructive' },
}

// Botão de cada transição de status. "Reabrir" é a volta de concluído/cancelado para em andamento.
function acaoTransicao(atual, destino) {
    if (destino === 'emAndamento' && (atual === 'concluido' || atual === 'cancelado')) {
        return { label: 'Reabrir', icon: RotateCcw, variant: 'outline' }
    }
    switch (destino) {
        case 'emAndamento': return { label: 'Iniciar', icon: Play, variant: 'default' }
        case 'aFazer': return { label: 'Voltar para a fazer', icon: Undo2, variant: 'outline' }
        case 'concluido': return { label: 'Concluir', icon: CheckCircle2, variant: 'default' }
        case 'cancelado': return { label: 'Cancelar', icon: XCircle, variant: 'destructive' }
        default: return { label: statusProjeto(destino).label, icon: null, variant: 'outline' }
    }
}

const MENSAGEM_STATUS = {
    aFazer: 'Projeto voltou para a fazer.',
    emAndamento: 'Projeto em andamento.',
    concluido: 'Projeto concluído!',
    cancelado: 'Projeto cancelado.',
}

function Campo({ label, children }) {
    return (
        <div>
            <p className="text-muted-foreground text-xs">{label}</p>
            <div className="font-medium">{children}</div>
        </div>
    )
}

export default function DetalheProjeto() {
    const { id } = useParams()
    const navigate = useNavigate()
    const toast = useToast()

    const [projeto, setProjeto] = useState(null)
    const [loading, setLoading] = useState(true)
    const [salvando, setSalvando] = useState(false)
    const [confirmarCancelamento, setConfirmarCancelamento] = useState(false)
    const [confirmarExclusao, setConfirmarExclusao] = useState(false)

    useEffect(() => {
        setLoading(true)
        api.get(`/projetos/${id}`)
            .then(({ data }) => setProjeto(data))
            .catch(() => {
                toast({ title: 'Projeto não encontrado.', variant: 'destructive' })
                navigate('/projetos')
            })
            .finally(() => setLoading(false))
        // Recarrega só quando o id muda (toast/navigate não precisam disparar nova busca)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id])

    async function mudarStatus(status) {
        setSalvando(true)
        try {
            const { data } = await api.patch(`/projetos/${id}/status`, { status })
            setProjeto(data)
            toast({ title: MENSAGEM_STATUS[status] ?? 'Status atualizado.' })
        } catch (err) {
            toast({ title: 'Erro', description: err.response?.data?.erro, variant: 'destructive' })
        } finally {
            setSalvando(false)
        }
    }

    async function excluir() {
        try {
            await api.delete(`/projetos/${id}`)
            toast({ title: 'Projeto excluído.' })
            navigate('/projetos')
        } catch (err) {
            toast({ title: 'Não foi possível excluir', description: err.response?.data?.erro, variant: 'destructive' })
        }
    }

    function handleTransicao(destino) {
        if (destino === 'cancelado') setConfirmarCancelamento(true)
        else mudarStatus(destino)
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
        )
    }

    if (!projeto) return null

    const cfg = statusProjeto(projeto.status)
    const transicoes = projeto.transicoesPermitidas ?? []
    const clientes = projeto.clientes ?? []
    const contas = projeto.contasReceber ?? []
    const fin = projeto.financeiro ?? { total: 0, recebido: 0, aReceber: 0, atrasado: 0 }
    const progresso = fin.total > 0 ? Math.min(100, (fin.recebido / fin.total) * 100) : 0

    const linhaEndereco = [
        [projeto.logradouro, projeto.numero].filter(Boolean).join(', '),
        projeto.complemento,
        projeto.bairro,
    ].filter(Boolean).join(' — ')
    const linhaCidade = [
        [projeto.cidade, projeto.uf].filter(Boolean).join('/'),
        projeto.cep ? formatCep(projeto.cep) : null,
    ].filter(Boolean).join(' · ')

    return (
        <div className="min-h-screen bg-background">
            <ConfirmDialog
                open={confirmarCancelamento}
                title="Cancelar este projeto?"
                description="O projeto será marcado como cancelado. Ele pode ser reaberto depois, se necessário."
                confirmLabel="Cancelar projeto"
                cancelLabel="Voltar"
                variant="destructive"
                onConfirm={() => mudarStatus('cancelado')}
                onClose={() => setConfirmarCancelamento(false)}
            />

            <ConfirmDialog
                open={confirmarExclusao}
                title="Excluir projeto?"
                description={<>O projeto <strong>{projeto.nome}</strong> será excluído e deixa de aparecer nas listagens.</>}
                confirmLabel="Excluir"
                variant="destructive"
                onConfirm={excluir}
                onClose={() => setConfirmarExclusao(false)}
            />

            {/* Header */}
            <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
                <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
                    <div className="flex items-center gap-3 min-w-0">
                        <Button variant="ghost" size="icon" onClick={() => navigate('/projetos')}>
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <div className="min-w-0">
                            <h1 className="text-sm font-semibold leading-none truncate">{projeto.nome}</h1>
                            <p className="text-xs text-muted-foreground mt-1">Projeto #{projeto.id}</p>
                        </div>
                        <Badge variant={cfg.variant}>{cfg.label}</Badge>
                    </div>
                    <div className="flex items-center gap-2">
                        {transicoes.map(destino => {
                            const acao = acaoTransicao(projeto.status, destino)
                            const Icon = acao.icon
                            return (
                                <Button key={destino} variant={acao.variant} disabled={salvando} onClick={() => handleTransicao(destino)}>
                                    {Icon && <Icon className="h-4 w-4 mr-1" />}
                                    {acao.label}
                                </Button>
                            )
                        })}
                        <Button variant="outline" onClick={() => navigate(`/projetos/${id}/editar`)}>
                            <Pencil className="h-4 w-4 mr-1" />
                            Editar
                        </Button>
                        <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive"
                            title="Excluir projeto" onClick={() => setConfirmarExclusao(true)}>
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </div>

            <div className="max-w-6xl mx-auto px-6 py-6 space-y-5">
                <div className="grid grid-cols-3 gap-5">
                    {/* Dados do projeto */}
                    <Card className="col-span-2">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <FolderKanban className="h-4 w-4 text-brand-600" />
                                Dados do projeto
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div className="grid grid-cols-2 gap-4 text-sm">
                                <Campo label="Orçamento">
                                    {projeto.orcamento != null ? formatCurrency(projeto.orcamento) : '—'}
                                </Campo>
                                <Campo label="Início">{formatDate(projeto.dataInicio)}</Campo>
                                <Campo label="Previsão de término">{formatDate(projeto.dataPrevistaFim)}</Campo>
                                <Campo label="Término">{formatDate(projeto.dataFim)}</Campo>
                            </div>
                            {projeto.descricao && (
                                <div className="pt-2 border-t border-border">
                                    <p className="text-xs text-muted-foreground mb-1">Descrição</p>
                                    <p className="text-sm whitespace-pre-wrap">{projeto.descricao}</p>
                                </div>
                            )}
                            <div className="pt-2 border-t border-border">
                                <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                                    <MapPin className="h-3 w-3" />
                                    Endereço da obra
                                </p>
                                {linhaEndereco || linhaCidade
                                    ? (
                                        <>
                                            {linhaEndereco && <p className="text-sm">{linhaEndereco}</p>}
                                            {linhaCidade && <p className="text-xs text-muted-foreground">{linhaCidade}</p>}
                                        </>
                                    )
                                    : <p className="text-sm text-muted-foreground italic">Nenhum endereço cadastrado</p>}
                            </div>
                        </CardContent>
                    </Card>

                    {/* Financeiro */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Wallet className="h-4 w-4 text-brand-600" />
                                Financeiro
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3 text-sm">
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Total</span>
                                <span className="font-medium tabular-nums">{formatCurrency(fin.total)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Recebido</span>
                                <span className="font-medium tabular-nums text-brand-700">{formatCurrency(fin.recebido)}</span>
                            </div>
                            <div className="h-2 rounded-full bg-muted overflow-hidden" aria-hidden>
                                <div className="h-full bg-brand-600 transition-all" style={{ width: `${progresso}%` }} />
                            </div>
                            <div className="flex justify-between pt-1 border-t border-border">
                                <span className="text-muted-foreground">A receber</span>
                                <span className="font-semibold tabular-nums">{formatCurrency(fin.aReceber)}</span>
                            </div>
                            {fin.atrasado > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-red-600">Em atraso</span>
                                    <span className="font-medium tabular-nums text-red-600">{formatCurrency(fin.atrasado)}</span>
                                </div>
                            )}
                            {projeto.orcamento != null && projeto.orcamento > 0 && (
                                <p className="text-xs text-muted-foreground">
                                    {fin.total > projeto.orcamento
                                        ? `Lançado ${formatCurrency(fin.total - projeto.orcamento)} acima do orçamento.`
                                        : `${formatCurrency(projeto.orcamento - fin.total)} do orçamento ainda sem conta lançada.`}
                                </p>
                            )}
                        </CardContent>
                    </Card>
                </div>

                {/* Clientes */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-brand-600" />
                            {clientes.length === 1 ? 'Cliente' : 'Clientes'}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {clientes.length === 0
                            ? <p className="text-sm text-muted-foreground italic">Nenhum cliente vinculado</p>
                            : (
                                <div className="divide-y divide-border">
                                    {clientes.map(c => (
                                        <div key={c.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="h-7 w-7 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-semibold shrink-0">
                                                    {c.nome?.charAt(0).toUpperCase()}
                                                </div>
                                                <button type="button" className="text-sm font-medium text-brand-700 hover:underline truncate"
                                                    onClick={() => navigate(`/clientes/${c.id}`)}>
                                                    {c.nome}
                                                </button>
                                                {c.status && c.status !== 'ativo' && (
                                                    <Badge variant="secondary">Inativo</Badge>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-4 text-xs text-muted-foreground shrink-0">
                                                {(c.whatsapp || c.telefone) && (
                                                    <span className="flex items-center gap-1">
                                                        <Phone className="h-3 w-3" />
                                                        {formatTelefone(c.whatsapp || c.telefone)}
                                                    </span>
                                                )}
                                                {c.email && (
                                                    <span className="flex items-center gap-1">
                                                        <Mail className="h-3 w-3" />
                                                        {c.email}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                    </CardContent>
                </Card>

                {/* Contas a receber */}
                <Card>
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <CardTitle className="flex items-center gap-2">
                                <ArrowDownCircle className="h-4 w-4 text-brand-600" />
                                Contas a receber
                            </CardTitle>
                            <Button size="sm" variant="outline" onClick={() => navigate(`/contas-receber/novo?idProjeto=${projeto.id}`)}>
                                <Plus className="h-3.5 w-3.5 mr-1" />
                                Nova conta
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {contas.length === 0
                            ? <p className="text-sm text-muted-foreground">Nenhuma conta a receber vinculada a este projeto.</p>
                            : (
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b-2 border-border">
                                            {['Descrição', 'Cliente', 'Vencimento', 'Valor', 'Saldo', 'Status'].map(h => (
                                                <th key={h} className="text-left py-2 text-xs font-medium text-muted-foreground">{h}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {contas.map(c => {
                                            const st = STATUS_CONTA[c.status] ?? STATUS_CONTA.pendente
                                            return (
                                                <tr key={c.id} onClick={() => navigate(`/contas-receber/${c.id}`)}
                                                    className="border-b border-border last:border-0 hover:bg-accent/40 transition-colors cursor-pointer">
                                                    <td className="py-2.5 pr-3 font-medium">{c.descricao}</td>
                                                    <td className="py-2.5 pr-3 text-muted-foreground">{c.clienteNome ?? '—'}</td>
                                                    <td className={`py-2.5 pr-3 ${c.status === 'atrasado' ? 'text-red-600 font-medium' : 'text-muted-foreground'}`}>
                                                        {formatDate(c.dataVencimento)}
                                                    </td>
                                                    <td className="py-2.5 pr-3 tabular-nums font-medium">{formatCurrency(c.valor)}</td>
                                                    <td className="py-2.5 pr-3 tabular-nums">
                                                        {c.status === 'cancelado'
                                                            ? <span className="text-muted-foreground">—</span>
                                                            : <span className={c.saldo > 0 ? '' : 'text-muted-foreground'}>{formatCurrency(c.saldo)}</span>}
                                                    </td>
                                                    <td className="py-2.5"><Badge variant={st.variant}>{st.label}</Badge></td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            )}
                    </CardContent>
                </Card>

                {/* Anexos são enviados pela tela de edição, como nas contas a pagar */}
                <AnexosCard endpoint={`/projetos/${id}/anexos`} readOnly />
            </div>
        </div>
    )
}
