import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    Plus, ChevronLeft, Repeat, Loader2, Play, Trash2, Pencil,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Modal } from '@/components/ui/modal'
import { Textarea } from '@/components/ui/textarea'
import { NumberInput } from '@/components/ui/number-input'
import { DatePicker } from '@/components/ui/date-picker'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { CategoriaSelect } from '@/components/ui/categoria-select'
import {
    Select, SelectTrigger, SelectValue,
    SelectContent, SelectItem,
} from '@/components/ui/select'
import { formatCurrency, formatDate } from '@/lib/utils'
import { useToast } from '@/components/ui/toast'
import api from '@/services/api'

const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const MESES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

function descreverFrequencia(r) {
    if (r.frequencia === 'semanal') return `Semanal · Toda ${DIAS_SEMANA[r.diaVencimento]}`
    if (r.frequencia === 'anual') return `Anual · ${r.diaVencimento} de ${MESES[r.mesVencimento - 1]}`
    return `Mensal · Todo dia ${r.diaVencimento}`
}

// ─── Modal de criação/edição ────────────────────────────────────
function ModalRecorrencia({ recorrencia, onSalvar, onClose }) {
    const isEdit = Boolean(recorrencia)
    const [descricao, setDescricao] = useState(recorrencia?.descricao ?? '')
    const [valor, setValor] = useState(recorrencia?.valor ?? '')
    const [frequencia, setFrequencia] = useState(recorrencia?.frequencia ?? 'mensal')
    const [diaVencimento, setDiaVencimento] = useState(
        recorrencia?.diaVencimento != null ? String(recorrencia.diaVencimento) : ''
    )
    const [mesVencimento, setMesVencimento] = useState(
        recorrencia?.mesVencimento != null ? String(recorrencia.mesVencimento) : ''
    )
    const [diasAntecedencia, setDiasAntecedencia] = useState(recorrencia?.diasAntecedencia ?? 0)
    const [dataInicio, setDataInicio] = useState(
        recorrencia?.dataInicio ? String(recorrencia.dataInicio).slice(0, 10) : ''
    )
    const [dataFim, setDataFim] = useState(
        recorrencia?.dataFim ? String(recorrencia.dataFim).slice(0, 10) : ''
    )
    const [observacao, setObservacao] = useState(recorrencia?.observacao ?? '')
    const [status, setStatus] = useState(recorrencia?.status ?? 'ativo')
    const [idCategoria, setIdCategoria] = useState(recorrencia?.idCategoria ?? null)
    const [salvando, setSalvando] = useState(false)
    const [errors, setErrors] = useState({})

    async function handleSalvar() {
        const e = {}
        if (!descricao.trim()) e.descricao = 'Obrigatório'
        if (!valor) e.valor = 'Obrigatório'
        if (diaVencimento === '') e.diaVencimento = 'Obrigatório'
        if (frequencia === 'anual' && !mesVencimento) e.mesVencimento = 'Obrigatório'
        if (!dataInicio) e.dataInicio = 'Obrigatório'
        setErrors(e)
        if (Object.keys(e).length) return

        setSalvando(true)
        await onSalvar({
            descricao,
            valor: Number(valor),
            frequencia,
            diaVencimento: Number(diaVencimento),
            mesVencimento: frequencia === 'anual' ? Number(mesVencimento) : null,
            diasAntecedencia: Number(diasAntecedencia) || 0,
            dataInicio,
            dataFim: dataFim || null,
            observacao: observacao || null,
            idCategoria,
            status,
        })
        setSalvando(false)
    }

    return (
        <Modal title={isEdit ? 'Editar recorrência' : 'Nova recorrência'} onClose={onClose}>
            <div className="space-y-4">
                <div className="space-y-1.5">
                    <Label>Descrição *</Label>
                    <Input
                        placeholder="Ex: Aluguel, assinatura, fornecedor mensal..."
                        value={descricao}
                        onChange={e => { setDescricao(e.target.value); setErrors(v => ({ ...v, descricao: null })) }}
                        className={errors.descricao ? 'border-destructive' : ''}
                    />
                    {errors.descricao && <p className="text-xs text-destructive">{errors.descricao}</p>}
                </div>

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
                    <Label>Frequência</Label>
                    <Select value={frequencia} onValueChange={v => { setFrequencia(v); setDiaVencimento('') }}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="semanal">Semanal</SelectItem>
                            <SelectItem value="mensal">Mensal</SelectItem>
                            <SelectItem value="anual">Anual</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    {frequencia === 'semanal' ? (
                        <div className="space-y-1.5 col-span-2">
                            <Label>Dia da semana *</Label>
                            <Select
                                value={diaVencimento}
                                onValueChange={v => { setDiaVencimento(v); setErrors(e => ({ ...e, diaVencimento: null })) }}
                            >
                                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                                <SelectContent>
                                    {DIAS_SEMANA.map((nome, i) => (
                                        <SelectItem key={i} value={String(i)}>{nome}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {errors.diaVencimento && <p className="text-xs text-destructive">{errors.diaVencimento}</p>}
                        </div>
                    ) : (
                        <>
                            {frequencia === 'anual' && (
                                <div className="space-y-1.5">
                                    <Label>Mês *</Label>
                                    <Select
                                        value={mesVencimento}
                                        onValueChange={v => { setMesVencimento(v); setErrors(e => ({ ...e, mesVencimento: null })) }}
                                    >
                                        <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                                        <SelectContent>
                                            {MESES.map((nome, i) => (
                                                <SelectItem key={i} value={String(i + 1)}>{nome}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    {errors.mesVencimento && <p className="text-xs text-destructive">{errors.mesVencimento}</p>}
                                </div>
                            )}
                            <div className="space-y-1.5">
                                <Label>Dia do mês *</Label>
                                <NumberInput
                                    placeholder="1 a 31"
                                    value={diaVencimento}
                                    onValueChange={v => { setDiaVencimento(v); setErrors(e => ({ ...e, diaVencimento: null })) }}
                                    decimals={0}
                                    className={errors.diaVencimento ? 'border-destructive' : ''}
                                />
                                {errors.diaVencimento && <p className="text-xs text-destructive">{errors.diaVencimento}</p>}
                                <p className="text-[11px] text-muted-foreground">
                                    Em meses mais curtos, ajusta automaticamente para o último dia.
                                </p>
                            </div>
                        </>
                    )}
                </div>

                <div className="space-y-1.5">
                    <Label>Gerar com antecedência</Label>
                    <NumberInput
                        placeholder="0"
                        value={diasAntecedencia}
                        onValueChange={setDiasAntecedencia}
                        decimals={0}
                        suffix="dias"
                    />
                    <p className="text-[11px] text-muted-foreground">
                        A conta é criada com esse número de dias de antecedência em relação ao vencimento.
                    </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <Label>Início *</Label>
                        <DatePicker
                            value={dataInicio}
                            onChange={v => { setDataInicio(v); setErrors(e => ({ ...e, dataInicio: null })) }}
                        />
                        {errors.dataInicio && <p className="text-xs text-destructive">{errors.dataInicio}</p>}
                    </div>
                    <div className="space-y-1.5">
                        <Label>Fim (opcional)</Label>
                        <DatePicker value={dataFim} onChange={setDataFim} />
                    </div>
                </div>

                {isEdit && (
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
                )}

                <div className="space-y-1.5">
                    <Label>Categoria</Label>
                    <CategoriaSelect value={idCategoria} onChange={setIdCategoria} />
                </div>

                <div className="space-y-1.5">
                    <Label>Observação</Label>
                    <Textarea placeholder="Detalhes adicionais..." value={observacao}
                        onChange={e => setObservacao(e.target.value)} />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                    <Button variant="outline" onClick={onClose}>Cancelar</Button>
                    <Button onClick={handleSalvar} disabled={salvando}>
                        {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
                    </Button>
                </div>
            </div>
        </Modal>
    )
}

// ─── Componente principal ────────────────────────────────────────
export default function ContasPagarRecorrencias() {
    const navigate = useNavigate()
    const toast = useToast()

    const [recorrencias, setRecorrencias] = useState([])
    const [loading, setLoading] = useState(true)
    const [modalAberto, setModalAberto] = useState(false)
    const [editando, setEditando] = useState(null)
    const [excluirAlvo, setExcluirAlvo] = useState(null)
    const [gerandoId, setGerandoId] = useState(null) // null | 'todas' | id

    const carregar = useCallback(async () => {
        setLoading(true)
        try {
            const { data } = await api.get('/contas-pagar-recorrencias', { params: { limit: 100 } })
            setRecorrencias(data.dados ?? [])
        } catch {
            setRecorrencias([])
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => { carregar() }, [carregar])

    async function handleSalvar(dados) {
        try {
            if (editando) {
                await api.put(`/contas-pagar-recorrencias/${editando.id}`, dados)
                toast({ title: 'Recorrência atualizada!' })
            } else {
                await api.post('/contas-pagar-recorrencias', dados)
                toast({ title: 'Recorrência criada!' })
            }
            setModalAberto(false)
            setEditando(null)
            carregar()
        } catch (err) {
            toast({ title: 'Erro', description: err.response?.data?.erro, variant: 'destructive' })
        }
    }

    async function handleGerar(id = null) {
        setGerandoId(id ?? 'todas')
        try {
            const url = id ? `/contas-pagar-recorrencias/${id}/gerar` : '/contas-pagar-recorrencias/gerar'
            const { data } = await api.post(url)
            if (data.erros?.length) {
                toast({
                title: `${data.totalGeradas} conta(s) gerada(s), ${data.erros.length} recorrência(s) com erro.`,
                description: data.erros.map(e => `${e.descricao}: ${e.erro}`).join(' · '),
                variant: 'destructive',
                })
                carregar(); return
            }

            toast({
                title: data.totalGeradas == 1
                    ? `1 conta gerada!`
                    : (data.totalGeradas > 1
                    ? `${data.totalGeradas} contas geradas!`
                    : 'Nenhuma conta pendente de geração no momento.'),
            })
            carregar()
        } catch (err) {
            toast({ title: 'Erro', description: err.response?.data?.erro, variant: 'destructive' })
        } finally {
            setGerandoId(null)
        }
    }

    async function handleExcluir() {
        if (!excluirAlvo) return
        try {
            await api.delete(`/contas-pagar-recorrencias/${excluirAlvo.id}`)
            toast({ title: 'Recorrência excluída!' })
            carregar()
        } catch (err) {
            toast({ title: 'Erro', description: err.response?.data?.erro, variant: 'destructive' })
        } finally {
            setExcluirAlvo(null)
        }
    }

    return (
        <div className="flex flex-col h-full overflow-hidden">
            {modalAberto && (
                <ModalRecorrencia
                    recorrencia={editando}
                    onSalvar={handleSalvar}
                    onClose={() => { setModalAberto(false); setEditando(null) }}
                />
            )}

            <ConfirmDialog
                open={Boolean(excluirAlvo)}
                title="Excluir esta recorrência?"
                description={
                    <>
                        As contas já geradas por ela permanecem intactas, apenas a configuração de
                        geração automática é removida.
                    </>
                }
                confirmLabel="Excluir"
                variant="destructive"
                onConfirm={handleExcluir}
                onClose={() => setExcluirAlvo(null)}
            />

            <div className="flex items-center justify-between px-6 py-5 border-b border-border" style={{ height: '79px' }}>
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" onClick={() => navigate('/contas-pagar')}>
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <div>
                        <h1 className="text-lg font-semibold leading-none">Contas a pagar recorrentes</h1>
                        <p className="text-xs text-muted-foreground mt-1">
                            {recorrencias.length} {recorrencias.length !== 1 ? 'recorrências configuradas' : 'recorrência configurada'}
                        </p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" disabled={gerandoId !== null} onClick={() => handleGerar(null)}>
                        {gerandoId === 'todas' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                        Gerar agora
                    </Button>
                    <Button onClick={() => setModalAberto(true)}>
                        <Plus className="h-4 w-4" />
                        Nova recorrência
                    </Button>
                </div>
            </div>

            <div className="flex-1 min-h-0 overflow-auto px-6 py-5">
                {loading ? (
                    <div className="flex items-center justify-center py-16">
                        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                ) : recorrencias.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                        <Repeat className="h-8 w-8 mb-3 opacity-25" />
                        <p className="text-sm">Nenhuma recorrência configurada</p>
                        <p className="text-xs mt-1">Crie uma para gerar contas a pagar automaticamente</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {recorrencias.map(r => (
                            <div key={r.id} className="flex items-center justify-between gap-4 rounded-lg border border-border p-4 bg-card">
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <p className="font-medium truncate">{r.descricao}</p>
                                        <Badge variant={r.status === 'ativo' ? 'default' : 'secondary'}>
                                            {r.status === 'ativo' ? 'Ativa' : 'Inativa'}
                                        </Badge>
                                    </div>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        {descreverFrequencia(r)} · {formatCurrency(r.valor)}
                                        {r.diasAntecedencia > 0 && ` · Gerada ${r.diasAntecedencia}d antes`}
                                    </p>
                                    <p className="text-[11px] text-muted-foreground mt-0.5">
                                        Início em {formatDate(r.dataInicio)}
                                        {r.dataFim && ` · até ${formatDate(r.dataFim)}`}
                                        {' · '}
                                        {r.contasGeradasCount == 1
                                            ? `1 conta gerada, em ${formatDate(r.ultimaGeracao)}`
                                            :  r.contasGeradasCount > 1
                                                ? `${r.contasGeradasCount} contas geradas, última em ${formatDate(r.ultimaGeracao)}`
                                                : 'Nenhuma conta gerada ainda'}
                                    </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    <Button
                                        size="sm" variant="outline" className="h-8 text-xs"
                                        disabled={gerandoId !== null || r.status !== 'ativo'}
                                        onClick={() => handleGerar(r.id)}
                                        title={r.status !== 'ativo' ? 'Recorrência inativa' : 'Gerar agora'}
                                    >
                                        {gerandoId === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                                    </Button>
                                    <Button
                                        size="sm" variant="outline" className="h-8 text-xs"
                                        onClick={() => { setEditando(r); setModalAberto(true) }}
                                    >
                                        <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                        size="sm" variant="outline" className="h-8 text-xs text-destructive hover:text-destructive"
                                        onClick={() => setExcluirAlvo(r)}
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}