import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ChevronLeft, Loader2, FolderKanban, Users, MapPin, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NumberInput } from '@/components/ui/number-input'
import { DatePicker } from '@/components/ui/date-picker'
import { AnexosCard } from '@/components/ui/anexos-card'
import ClienteSearch from '@/components/ui/cliente-search'
import { useToast } from '@/components/ui/toast'
import { formatCep, formatTelefone } from '@/lib/utils'
import api from '@/services/api'

const ENDERECO_VAZIO = {
    cep: '', logradouro: '', numero: '', complemento: '',
    bairro: '', cidade: '', uf: '',
}

// Mesmas regras do endpoint /projetos/:id/anexos no backend
const MAX_ANEXOS_PROJETO = 10

// ─── Busca de CEP ─────────────────────────────────────────────
async function buscarCep(cep, onSuccess, onError) {
    const limpo = cep.replace(/\D/g, '')
    if (limpo.length !== 8) return
    try {
        const res = await fetch(`https://viacep.com.br/ws/${limpo}/json/`)
        const data = await res.json()
        if (data.erro) { onError('CEP não encontrado.'); return }
        onSuccess({
            logradouro: data.logradouro ?? '',
            bairro: data.bairro ?? '',
            cidade: data.localidade ?? '',
            uf: data.uf ?? '',
        })
    } catch {
        onError('Erro ao buscar CEP.')
    }
}

// ─── Componente principal ─────────────────────────────────────
export default function NovoProjeto() {
    const { id } = useParams()
    const navigate = useNavigate()
    const toast = useToast()
    const isEdit = Boolean(id)
    const anexosRef = useRef(null)
    const [searchParams] = useSearchParams()
    // Vindo da ficha de um cliente (?idCliente=), o projeto já nasce com ele vinculado
    const idClienteInicial = isEdit ? null : (Number(searchParams.get('idCliente')) || null)

    const [loading, setLoading] = useState(isEdit)
    const [salvando, setSalvando] = useState(false)
    const [errors, setErrors] = useState({})

    const [nome, setNome] = useState('')
    const [descricao, setDescricao] = useState('')
    const [orcamento, setOrcamento] = useState('')
    const [dataInicio, setDataInicio] = useState('')
    const [dataPrevistaFim, setDataPrevistaFim] = useState('')
    const [endereco, setEndereco] = useState(ENDERECO_VAZIO)
    const [clientes, setClientes] = useState([])
    // Trocar a key remonta o ClienteSearch, limpando o campo após cada vínculo
    const [buscaKey, setBuscaKey] = useState(0)

    useEffect(() => {
        if (!isEdit) return
        api.get(`/projetos/${id}`)
            .then(({ data }) => {
                setNome(data.nome ?? '')
                setDescricao(data.descricao ?? '')
                setOrcamento(data.orcamento ?? '')
                setDataInicio(data.dataInicio ? String(data.dataInicio).slice(0, 10) : '')
                setDataPrevistaFim(data.dataPrevistaFim ? String(data.dataPrevistaFim).slice(0, 10) : '')
                setEndereco({
                    cep: formatCep(data.cep ?? ''),
                    logradouro: data.logradouro ?? '',
                    numero: data.numero ?? '',
                    complemento: data.complemento ?? '',
                    bairro: data.bairro ?? '',
                    cidade: data.cidade ?? '',
                    uf: data.uf ?? '',
                })
                setClientes(data.clientes ?? [])
            })
            .catch(() => { toast({ title: 'Projeto não encontrado.', variant: 'destructive' }); navigate('/projetos') })
            .finally(() => setLoading(false))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id])

    useEffect(() => {
        if (!idClienteInicial) return
        api.get(`/clientes/${idClienteInicial}`)
            .then(({ data }) => setClientes(prev => (prev.some(c => c.id === data.id) ? prev : [...prev, data])))
            .catch(() => { })
    }, [idClienteInicial])

    function updateEndereco(campo, valor) {
        setEndereco(prev => ({ ...prev, [campo]: valor }))
    }

    function handleCepBlur(cep) {
        buscarCep(
            cep,
            dados => setEndereco(prev => ({ ...prev, ...dados })),
            msg => toast({ title: msg, variant: 'destructive' }),
        )
    }

    function vincularCliente(cliente) {
        if (!cliente) return
        setClientes(prev => (prev.some(c => c.id === cliente.id) ? prev : [...prev, cliente]))
        setBuscaKey(k => k + 1)
    }

    function desvincularCliente(idCliente) {
        setClientes(prev => prev.filter(c => c.id !== idCliente))
    }

    function validar() {
        const e = {}
        if (!nome.trim()) e.nome = 'Obrigatório'
        if (dataInicio && dataPrevistaFim && dataPrevistaFim < dataInicio) {
            e.dataPrevistaFim = 'A previsão de término não pode ser anterior ao início.'
        }
        setErrors(e)
        return !Object.keys(e).length
    }

    async function enviarAnexos(idProjeto) {
        if (!anexosRef.current?.temPendentes) return []
        const resultado = await anexosRef.current.uploadPendentes(`/projetos/${idProjeto}/anexos`)
        return resultado?.falhas ?? []
    }

    async function handleSalvar() {
        if (!validar()) return
        setSalvando(true)
        try {
            // Strings vazias viram null no backend; o CEP vai só com dígitos
            const payload = {
                nome: nome.trim(),
                descricao: descricao || null,
                orcamento: orcamento === '' || orcamento === null ? null : Number(orcamento),
                dataInicio: dataInicio || null,
                dataPrevistaFim: dataPrevistaFim || null,
                ...endereco,
                cep: endereco.cep.replace(/\D/g, '') || null,
                idClientes: clientes.map(c => c.id),
            }

            let idProjeto = id
            if (isEdit) {
                await api.put(`/projetos/${id}`, payload)
            } else {
                const { data } = await api.post('/projetos', payload)
                idProjeto = data.id
            }

            const falhas = await enviarAnexos(idProjeto)
            const acao = isEdit ? 'atualizado' : 'criado'
            if (falhas.length) {
                toast({
                    title: `Projeto ${acao}, mas alguns anexos falharam.`,
                    description: falhas.join(', '),
                    variant: 'destructive',
                })
            } else {
                toast({ title: `Projeto ${acao}!` })
            }
            navigate(`/projetos/${idProjeto}`)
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

    const voltar = () => navigate(isEdit ? `/projetos/${id}` : idClienteInicial ? `/clientes/${idClienteInicial}` : '/projetos')

    return (
        <div className="min-h-screen bg-background">
            <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
                <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
                    <div className="flex items-center gap-3">
                        <Button variant="ghost" size="icon" onClick={voltar}>
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <h1 className="text-sm font-semibold">{isEdit ? 'Editando projeto...' : 'Novo projeto'}</h1>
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
                {/* Dados do projeto */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <FolderKanban className="h-4 w-4 text-brand-600" />
                            Dados do projeto
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-1.5">
                            <Label>Nome *</Label>
                            <Input
                                value={nome}
                                onChange={e => { setNome(e.target.value); setErrors(v => ({ ...v, nome: null })) }}
                                className={errors.nome ? 'border-destructive' : ''}
                                placeholder="Ex: Jardim da área de lazer, reforma do paisagismo da fachada..."
                            />
                            {errors.nome && <p className="text-xs text-destructive">{errors.nome}</p>}
                        </div>

                        <div className="grid grid-cols-3 gap-4">
                            <div className="space-y-1.5">
                                <Label>Orçamento</Label>
                                <NumberInput
                                    prefix="R$"
                                    placeholder="0,00"
                                    value={orcamento}
                                    onValueChange={setOrcamento}
                                    decimals={2}
                                    fixedDecimals
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Início</Label>
                                <DatePicker
                                    value={dataInicio}
                                    onChange={v => { setDataInicio(v); setErrors(e => ({ ...e, dataPrevistaFim: null })) }}
                                    maxDate={dataPrevistaFim ? new Date(dataPrevistaFim + 'T00:00:00') : undefined}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Previsão de término</Label>
                                <DatePicker
                                    value={dataPrevistaFim}
                                    onChange={v => { setDataPrevistaFim(v); setErrors(e => ({ ...e, dataPrevistaFim: null })) }}
                                    minDate={dataInicio ? new Date(dataInicio + 'T00:00:00') : undefined}
                                    className={errors.dataPrevistaFim ? 'border-destructive' : undefined}
                                />
                                {errors.dataPrevistaFim && <p className="text-xs text-destructive">{errors.dataPrevistaFim}</p>}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label>Descrição</Label>
                            <Textarea value={descricao} onChange={e => setDescricao(e.target.value)}
                                placeholder="Escopo, espécies previstas, observações..." />
                        </div>
                    </CardContent>
                </Card>

                {/* Clientes */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-brand-600" />
                            Clientes
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <ClienteSearch key={buscaKey} value={null} onChange={vincularCliente} />

                        {clientes.length === 0
                            ? <p className="text-sm text-muted-foreground italic">Nenhum cliente vinculado</p>
                            : (
                                <div className="divide-y divide-border rounded-lg border border-border">
                                    {clientes.map(c => (
                                        <div key={c.id} className="flex items-center justify-between px-3 py-2.5">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="h-7 w-7 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-semibold shrink-0">
                                                    {c.nome?.charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-medium truncate">{c.nome}</p>
                                                    <p className="text-xs text-muted-foreground truncate">
                                                        {formatTelefone(c.telefone) || c.email || '—'}
                                                    </p>
                                                </div>
                                            </div>
                                            <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                                onClick={() => desvincularCliente(c.id)} title="Desvincular cliente">
                                                <X className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                    </CardContent>
                </Card>

                {/* Endereço da obra */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-brand-600" />
                            Endereço da obra
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="grid grid-cols-3 gap-3">
                            <div className="space-y-1.5">
                                <Label>CEP</Label>
                                <Input
                                    placeholder="00000-000"
                                    value={endereco.cep}
                                    onChange={e => updateEndereco('cep', formatCep(e.target.value))}
                                    onBlur={e => handleCepBlur(e.target.value)}
                                />
                            </div>
                            <div className="col-span-2 space-y-1.5">
                                <Label>Logradouro</Label>
                                <Input placeholder="Rua, Avenida..." value={endereco.logradouro}
                                    onChange={e => updateEndereco('logradouro', e.target.value)} />
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3">
                            <div className="space-y-1.5">
                                <Label>Número</Label>
                                <Input placeholder="123" value={endereco.numero}
                                    onChange={e => updateEndereco('numero', e.target.value)} />
                            </div>
                            <div className="col-span-2 space-y-1.5">
                                <Label>Complemento</Label>
                                <Input placeholder="Bloco, lote, quadra..." value={endereco.complemento}
                                    onChange={e => updateEndereco('complemento', e.target.value)} />
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3">
                            <div className="space-y-1.5">
                                <Label>Bairro</Label>
                                <Input value={endereco.bairro} onChange={e => updateEndereco('bairro', e.target.value)} />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Cidade</Label>
                                <Input value={endereco.cidade} onChange={e => updateEndereco('cidade', e.target.value)} />
                            </div>
                            <div className="space-y-1.5">
                                <Label>UF</Label>
                                <Input maxLength={2} value={endereco.uf}
                                    onChange={e => updateEndereco('uf', e.target.value.toUpperCase())} />
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <AnexosCard
                    ref={anexosRef}
                    endpoint={isEdit ? `/projetos/${id}/anexos` : null}
                    maxAnexos={MAX_ANEXOS_PROJETO}
                />
            </div>
        </div>
    )
}
