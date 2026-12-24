import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Plus, Trash2, Loader2, User, Phone, MapPin, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
    Select, SelectTrigger, SelectValue,
    SelectContent, SelectItem,
} from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { formatCep } from '@/lib/utils'
import api from '@/services/api'

const ENDERECO_VAZIO = {
    cep: '', logradouro: '', numero: '', complemento: '',
    bairro: '', cidade: '', uf: '', referencia: '', principal: 1,
}

// ─── Máscaras ─────────────────────────────────────────────────
function maskCpf(v) {
    return v.replace(/\D/g, '').slice(0, 11)
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

function maskCnpj(v) {
    return v.replace(/\D/g, '').slice(0, 14)
        .replace(/(\d{2})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1/$2')
        .replace(/(\d{4})(\d{1,2})$/, '$1-$2')
}

function maskTelefone(v) {
    const d = v.replace(/\D/g, '').slice(0, 11)
    if (d.length <= 10)
        return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2')
    return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2')
}

function stripMask(v) {
    return (v ?? '').replace(/\D/g, '')
}

// ─── Busca de CEP ─────────────────────────────────────────────
async function buscarCep(cep, onSuccess, onError) {
    const limpo = cep.replace(/\D/g, '')
    if (limpo.length !== 8) return
    try {
        const res = await fetch(`https://viacep.com.br/ws/${limpo}/json/`)
        const data = await res.json()
        if (data.erro) { onError('CEP não encontrado.'); return }
        onSuccess({
            logradouro: data.logradouro,
            bairro: data.bairro,
            cidade: data.localidade,
            uf: data.uf,
        })
    } catch {
        onError('Erro ao buscar CEP.')
    }
}

// ─── Componente principal ─────────────────────────────────────
export default function NovoCliente() {
    const { id } = useParams()
    const navigate = useNavigate()
    const toast = useToast()
    const isEdit = Boolean(id)

    const [loading, setLoading] = useState(isEdit)
    const [salvando, setSalvando] = useState(false)

    const [tipo, setTipo] = useState('fisica')
    const [nome, setNome] = useState('')
    const [cpfcnpj, setCpfcnpj] = useState('')
    const [telefone, setTelefone] = useState('')
    const [whatsapp, setWhatsapp] = useState('')
    const [email, setEmail] = useState('')
    const [observacao, setObservacao] = useState('')
    const [status, setStatus] = useState('ativo')
    const [enderecos, setEnderecos] = useState([{ ...ENDERECO_VAZIO }])
    const [errors, setErrors] = useState({})

    // Trocar o tipo limpa o documento (a máscara muda). Isso fica no handler
    // da troca, e não num useEffect([tipo]): o efeito também disparava quando a
    // edição carregava um cliente PJ e apagava o CNPJ recém-carregado (bug do
    // original: salvar em seguida gravava o CNPJ como nulo).
    function trocarTipo(novoTipo) {
        setTipo(novoTipo)
        setCpfcnpj('')
    }

    // Carrega dados se for edição
    useEffect(() => {
        if (!isEdit) return
        api.get(`/clientes/${id}`)
            .then(({ data }) => {
                const tipoCarregado = data.tipo ?? 'fisica'
                setTipo(tipoCarregado)
                setNome(data.nome ?? '')
                setCpfcnpj(
                    data.cpfcnpj
                        ? (tipoCarregado === 'juridica' ? maskCnpj(data.cpfcnpj) : maskCpf(data.cpfcnpj))
                        : ''
                )
                setTelefone(data.telefone ? maskTelefone(data.telefone) : '')
                setWhatsapp(data.whatsapp ? maskTelefone(data.whatsapp) : '')
                setEmail(data.email ?? '')
                setObservacao(data.observacao ?? '')
                setStatus(data.status ?? 'ativo')
                setEnderecos(data.enderecos?.length ? data.enderecos : [{ ...ENDERECO_VAZIO }])
            })
            .catch(() => {
                toast({ title: 'Cliente não encontrado.', variant: 'destructive' })
                navigate('/clientes')
            })
            .finally(() => setLoading(false))
    // Recarrega só quando o id muda (toast/navigate não precisam disparar nova busca)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id])

    // ── Endereços ──────────────────────────────────────────────
    function addEndereco() {
        setEnderecos(prev => [...prev, { ...ENDERECO_VAZIO, principal: 0 }])
    }

    function removeEndereco(idx) {
        setEnderecos(prev => prev.filter((_, i) => i !== idx))
    }

    function updateEndereco(idx, campo, valor) {
        setEnderecos(prev => prev.map((e, i) => i === idx ? { ...e, [campo]: valor } : e))
    }

    function handleCepBlur(idx, cep) {
        buscarCep(
            cep,
            (dados) => setEnderecos(prev => prev.map((e, i) => i === idx ? { ...e, ...dados } : e)),
            (msg) => toast({ title: msg, variant: 'destructive' })
        )
    }

    function handleCepChange(idx, valor) {
        updateEndereco(idx, 'cep', formatCep(valor))
    }

    // ── Validação ─────────────────────────────────────────────
    function validar() {
        const e = {}
        if (!nome.trim()) e.nome = 'Nome é obrigatório.'
        setErrors(e)
        return Object.keys(e).length === 0
    }

    // ── Salvar ────────────────────────────────────────────────
    async function handleSalvar() {
        if (!validar()) return
        setSalvando(true)
        try {
            const payload = {
                tipo,
                nome,
                cpfcnpj: cpfcnpj ? stripMask(cpfcnpj) : null,
                telefone: telefone ? stripMask(telefone) : null,
                whatsapp: whatsapp ? stripMask(whatsapp) : null,
                email: email || null,
                observacao: observacao || null,
                status,
                enderecos: enderecos.filter(e => e.cep || e.logradouro),
            }

            let clienteId = id

            if (isEdit) {
                await api.put(`/clientes/${id}`, payload)
                toast({ title: 'Cliente atualizado!' })
            } else {
                const { data } = await api.post('/clientes', payload)
                clienteId = data.id
                toast({ title: 'Cliente criado!' })
            }

            navigate(`/clientes/${clienteId}`)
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
            {/* Header */}
            <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
                <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
                    <div className="flex items-center gap-3">
                        <Button variant="ghost" size="icon" onClick={() => navigate('/clientes')}>
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <h1 className="text-sm font-semibold">
                            {isEdit ? 'Editando cliente...' : 'Criando cliente'}
                        </h1>
                    </div>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={() => navigate('/clientes')}>Cancelar</Button>
                        <Button onClick={handleSalvar} disabled={salvando}>
                            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
                        </Button>
                    </div>
                </div>
            </div>

            <div className="max-w-6xl mx-auto px-6 py-6 space-y-5">

                {/* Dados pessoais */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <User className="h-4 w-4 text-brand-600" />
                            Dados pessoais
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <Label>Tipo</Label>
                                <Select value={tipo} onValueChange={trocarTipo}>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="fisica">Pessoa física</SelectItem>
                                        <SelectItem value="juridica">Pessoa jurídica</SelectItem>
                                    </SelectContent>
                                </Select>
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
                            <Label>Nome / Razão social *</Label>
                            <Input
                                placeholder={tipo === 'juridica' ? 'Razão social...' : 'Nome completo...'}
                                value={nome}
                                onChange={e => { setNome(e.target.value); setErrors(v => ({ ...v, nome: undefined })) }}
                                className={errors.nome ? 'border-destructive' : ''}
                            />
                            {errors.nome && <p className="text-xs text-destructive">{errors.nome}</p>}
                        </div>

                        <div className="space-y-1.5">
                            <Label>{tipo === 'juridica' ? 'CNPJ' : 'CPF'}</Label>
                            <Input
                                placeholder={tipo === 'juridica' ? '00.000.000/0001-00' : '000.000.000-00'}
                                value={cpfcnpj}
                                onChange={e => {
                                    const fn = tipo === 'juridica' ? maskCnpj : maskCpf
                                    setCpfcnpj(fn(e.target.value))
                                }}
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* Contatos */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Phone className="h-4 w-4 text-brand-600" />
                            Contatos
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <Label>Telefone</Label>
                                <Input
                                    placeholder="(00) 00000-0000"
                                    value={telefone}
                                    onChange={e => setTelefone(maskTelefone(e.target.value))}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label>WhatsApp</Label>
                                <Input
                                    placeholder="(00) 00000-0000"
                                    value={whatsapp}
                                    onChange={e => setWhatsapp(maskTelefone(e.target.value))}
                                />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <Label>E-mail</Label>
                            <Input
                                type="email"
                                placeholder="email@exemplo.com"
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* Endereços */}
                <Card>
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <CardTitle className="flex items-center gap-2">
                                <MapPin className="h-4 w-4 text-brand-600" />
                                Endereços
                            </CardTitle>
                            <Button variant="outline" size="sm" onClick={addEndereco}>
                                <Plus className="h-3.5 w-3.5 mr-1" />
                                Adicionar
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        {enderecos.map((end, idx) => (
                            <div key={idx} className="space-y-3">
                                {idx > 0 && <div className="border-t border-border pt-4" />}
                                <div className="flex items-center justify-between">
                                    <p className="text-xs font-medium text-muted-foreground">
                                        {idx === 0 ? 'Endereço principal' : `Endereço ${idx + 1}`}
                                    </p>
                                    {idx > 0 && (
                                        <Button variant="ghost" size="sm" className="h-7 text-xs text-destructive"
                                            onClick={() => removeEndereco(idx)}>
                                            <Trash2 className="h-3.5 w-3.5 mr-1" />
                                            Remover
                                        </Button>
                                    )}
                                </div>

                                <div className="grid grid-cols-3 gap-3">
                                    <div className="space-y-1.5">
                                        <Label>CEP</Label>
                                        <Input
                                            placeholder="00000-000"
                                            value={end.cep}
                                            onChange={e => handleCepChange(idx, e.target.value)}
                                            onBlur={e => handleCepBlur(idx, e.target.value)}
                                        />
                                    </div>
                                    <div className="col-span-2 space-y-1.5">
                                        <Label>Logradouro</Label>
                                        <Input placeholder="Rua, Avenida..." value={end.logradouro}
                                            onChange={e => updateEndereco(idx, 'logradouro', e.target.value)} />
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 gap-3">
                                    <div className="space-y-1.5">
                                        <Label>Número</Label>
                                        <Input placeholder="123" value={end.numero}
                                            onChange={e => updateEndereco(idx, 'numero', e.target.value)} />
                                    </div>
                                    <div className="col-span-2 space-y-1.5">
                                        <Label>Complemento</Label>
                                        <Input placeholder="Apto, sala..." value={end.complemento}
                                            onChange={e => updateEndereco(idx, 'complemento', e.target.value)} />
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 gap-3">
                                    <div className="space-y-1.5">
                                        <Label>Bairro</Label>
                                        <Input value={end.bairro} onChange={e => updateEndereco(idx, 'bairro', e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Cidade</Label>
                                        <Input value={end.cidade} onChange={e => updateEndereco(idx, 'cidade', e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>UF</Label>
                                        <Input maxLength={2} value={end.uf}
                                            onChange={e => updateEndereco(idx, 'uf', e.target.value.toUpperCase())} />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label>Referência</Label>
                                    <Input placeholder="Próximo a..." value={end.referencia}
                                        onChange={e => updateEndereco(idx, 'referencia', e.target.value)} />
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>

                {/* Observações */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-brand-600" />
                            Observações
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Textarea
                            placeholder="Anotações internas sobre o cliente..."
                            value={observacao}
                            onChange={e => setObservacao(e.target.value)}
                        />
                    </CardContent>
                </Card>

            </div>
        </div>
    )
}