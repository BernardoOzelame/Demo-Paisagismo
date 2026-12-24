import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, CircleDollarSign, ClipboardList, ImageIcon, Loader2, Search, Warehouse, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Modal } from '@/components/ui/modal'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select, SelectTrigger, SelectValue,
  SelectContent, SelectItem,
} from '@/components/ui/select'
import { NumberInput } from '@/components/ui/number-input'
import { AnexosCard } from '@/components/ui/anexos-card'
import { CategoriaSelect } from '@/components/ui/categoria-select'
import { useToast } from '@/components/ui/toast'
import api from '@/services/api'

const UNIDADES = [
  { value: 'UN', label: 'UN' },
  { value: 'KG', label: 'KG' },
  { value: 'CX', label: 'CX' },
  { value: 'L', label: 'L' },
  { value: 'M', label: 'M' },
  { value: 'M2', label: 'M²' },
  { value: 'Saco', label: 'Saco' },
]

// O Radix Select não aceita item com valor vazio.
const SEM_PAI = 'sem-pai'

export default function NovoProduto() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const isEdit = Boolean(id)

  const [loading, setLoading] = useState(isEdit)
  const [salvando, setSalvando] = useState(false)
  const [buscandoNomeCientifico, setBuscandoNomeCientifico] = useState(false)
  const [buscandoImagem, setBuscandoImagem] = useState(false)
  const [anexandoImagem, setAnexandoImagem] = useState(false)
  const [errors, setErrors] = useState({})
  const [produtosPai, setProdutosPai] = useState([]) // opções para "Produto pai"
  const [isPai, setIsPai] = useState(false)
  const [paiAtual, setPaiAtual] = useState(null) // { id, nome } do pai carregado na edição

  // Campos
  const [nome, setNome] = useState('')
  const [nomeCientifico, setNomeCientifico] = useState('')
  const [codigo, setCodigo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [idCategoria, setIdCategoria] = useState(null)
  const [idProdutoMaster, setIdProdutoMaster] = useState('')
  const [unidadeMedida, setUnidadeMedida] = useState('UN')
  const [precoCusto, setPrecoCusto] = useState('')
  const [precoVenda, setPrecoVenda] = useState('')
  const [controlaEstoque, setControlaEstoque] = useState(true)
  const [status, setStatus] = useState('ativo')
  const [qtdInicial, setQtdInicial] = useState('') // só na criação
  const [qtdMin, setQtdMin] = useState('')
  const [qtdMax, setQtdMax] = useState('')

  const [imagemPreview, setImagemPreview] = useState(null)
  const [imagemWikiPendente, setImagemWikiPendente] = useState(null)
  const [anexosRefreshKey, setAnexosRefreshKey] = useState(0)
  const anexosRef = useRef(null)

  // Candidatos a produto pai: a listagem padrão já traz só produtos de topo.
  useEffect(() => {
    api.get('/produtos', { params: { limit: 200, status: 'ativo' } })
      .then(r => setProdutosPai(r.data.dados ?? []))
      .catch(() => setProdutosPai([]))
  }, [])

  // Carrega dados para edição
  useEffect(() => {
    if (!isEdit) return
    api.get(`/produtos/${id}`)
      .then(({ data }) => {
        setNome(data.nome ?? '')
        setNomeCientifico(data.nomeCientifico ?? '')
        setCodigo(data.codigo ?? '')
        setDescricao(data.descricao ?? '')
        setIdCategoria(data.idCategoria ?? null)
        setIdProdutoMaster(data.idProdutoMaster ? String(data.idProdutoMaster) : '')
        setPaiAtual(data.idProdutoMaster ? { id: data.idProdutoMaster, nome: data.produtoMasterNome } : null)
        setIsPai(Number(data.filhosCount ?? 0) > 0)
        setUnidadeMedida(data.unidadeMedida ?? 'UN')
        setPrecoCusto(data.precoCusto ?? '')
        setPrecoVenda(data.precoVenda ?? '')
        setControlaEstoque(Boolean(data.controlaEstoque))
        setStatus(data.status ?? 'ativo')
        setQtdMin(data.quantidadeMin ?? '')
        setQtdMax(data.quantidadeMax ?? '')
      })
      .catch(() => { toast({ title: 'Produto não encontrado.', variant: 'destructive' }); navigate('/produtos') })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // O pai atual pode estar inativo (fora da lista); mantém ele como opção.
  const opcoesPai = produtosPai.filter(p => p.id !== Number(id))
  if (paiAtual && !opcoesPai.some(p => p.id === paiAtual.id)) {
    opcoesPai.unshift({ id: paiAtual.id, nome: paiAtual.nome ?? `Produto #${paiAtual.id}` })
  }

  function validar() {
    const e = {}
    if (!nome.trim()) e.nome = 'Obrigatório'
    if (controlaEstoque && !isPai && qtdMax !== '' && qtdMax !== null && Number(qtdMax) < (Number(qtdMin) || 0)) {
      e.qtdMax = 'Deve ser maior ou igual ao mínimo'
    }
    setErrors(e)
    return !Object.keys(e).length
  }

  function montarPayload() {
    const payload = {
      nome: nome.trim(),
      codigo: codigo.trim() || null,
      descricao: descricao.trim() || null,
      nomeCientifico: nomeCientifico.trim() || null,
      idCategoria: idCategoria ?? null,
      idProdutoMaster: idProdutoMaster ? Number(idProdutoMaster) : null,
      unidadeMedida,
      status,
    }
    // Num pai, preço e estoque ficam nas variações; não mexemos nesses campos.
    if (!isPai) {
      Object.assign(payload, {
        precoCusto: Number(precoCusto) || 0,
        precoVenda: Number(precoVenda) || 0,
        controlaEstoque,
      })
      if (controlaEstoque) {
        payload.quantidadeMin = Number(qtdMin) || 0
        payload.quantidadeMax = qtdMax === '' || qtdMax === null ? null : Number(qtdMax)
        if (!isEdit) payload.quantidadeInicial = Number(qtdInicial) || 0
      }
    }
    return payload
  }

  async function enviarAnexosPendentes(produtoId) {
    if (!anexosRef.current?.temPendentes) return []
    const resultado = await anexosRef.current.uploadPendentes(`/produtos/${produtoId}/anexos`)
    return resultado?.falhas ?? []
  }

  async function handleSalvar() {
    if (!validar()) return
    setSalvando(true)
    try {
      const payload = montarPayload()

      if (isEdit) {
        await api.put(`/produtos/${id}`, payload)
        const falhas = await enviarAnexosPendentes(id)
        toast(falhas.length
          ? { title: 'Produto atualizado, mas alguns anexos falharam.', description: falhas.join(', '), variant: 'destructive' }
          : { title: 'Produto atualizado!' })
        navigate(`/produtos/${id}`)
      } else {
        const { data } = await api.post('/produtos', payload)
        let falhas = await enviarAnexosPendentes(data.id)

        // Imagem da Wikipédia escolhida antes de salvar. Vai depois dos anexos
        // manuais de propósito: a miniatura é a primeira imagem anexada, então
        // uma foto enviada pelo usuário tem prioridade sobre a da Wikipédia.
        if (imagemWikiPendente) {
          try {
            await enviarImagemWiki(data.id, imagemWikiPendente)
          } catch (err) {
            falhas = [...falhas, `Imagem da Wikipédia (${err.response?.data?.erro || 'falha ao anexar'})`]
          }
        }

        toast(falhas.length
          ? { title: 'Produto criado, mas alguns anexos falharam.', description: falhas.join(', '), variant: 'destructive' }
          : { title: 'Produto criado!' })
        navigate(`/produtos/${data.id}`)
      }
    } catch (err) {
      toast({ title: 'Erro ao salvar', description: err.response?.data?.erro, variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function buscarNomeCientifico() {
    const nomePopular = nome.trim()
    if (!nomePopular) {
      toast({ title: 'Informe o nome do produto para buscar.', variant: 'destructive' })
      return
    }

    setBuscandoNomeCientifico(true)
    try {
      const { data } = await api.get('/produtos/wikipedia/nome-cientifico', { params: { nomePopular } })
      if (!data?.nomeCientifico) throw Object.assign(new Error(), { response: { status: 404 } })
      setNomeCientifico(data.nomeCientifico)
      toast({ title: 'Nome científico preenchido.', description: data.nomeCientifico })
    } catch (err) {
      toast(err.response?.status === 404
        ? { title: 'Nenhum nome científico encontrado.', description: 'Tente outro nome popular.', variant: 'destructive' }
        : {
          title: 'Erro ao buscar nome científico.',
          description: err.response?.data?.erro || 'Tente novamente em instantes.',
          variant: 'destructive',
        })
    } finally {
      setBuscandoNomeCientifico(false)
    }
  }

  async function buscarImagemWikipedia() {
    if (buscandoImagem) return
    const termo = nomeCientifico.trim() || nome.trim()
    if (!termo) {
      toast({ title: 'Informe o nome científico ou o nome popular antes de buscar a imagem.', variant: 'destructive' })
      return
    }

    setBuscandoImagem(true)
    try {
      const { data } = await api.get('/produtos/wikipedia/imagem', { params: { nomeCientifico: termo } })
      if (!data?.imageUrl) throw Object.assign(new Error(), { response: { status: 404 } })
      setImagemPreview({ nomeCientifico: data.nomeCientifico || termo, imageUrl: data.imageUrl })
    } catch (err) {
      toast(err.response?.status === 404
        ? { title: 'Nenhuma imagem encontrada.', description: 'Tente outro nome científico.', variant: 'destructive' }
        : {
          title: 'Erro ao buscar imagem.',
          description: err.response?.data?.erro || 'Tente novamente em instantes.',
          variant: 'destructive',
        })
    } finally {
      setBuscandoImagem(false)
    }
  }

  // Recebe o id porque, na criação, ele só existe depois do POST.
  async function enviarImagemWiki(produtoId, dados) {
    await api.post(`/produtos/${produtoId}/imagem-wikipedia`, {
      nomeCientifico: dados.nomeCientifico,
      imageUrl: dados.imageUrl,
    })
  }

  async function usarImagemWikipedia() {
    if (!imagemPreview?.imageUrl) return

    // Criação: ainda não há id; guarda e anexa depois do POST.
    if (!isEdit) {
      setImagemWikiPendente(imagemPreview)
      setImagemPreview(null)
      toast({ title: 'Imagem selecionada.', description: 'Ela será anexada assim que você salvar o produto.' })
      return
    }

    setAnexandoImagem(true)
    try {
      await enviarImagemWiki(id, imagemPreview)
      setAnexosRefreshKey(k => k + 1)
      setImagemPreview(null)
      toast({ title: 'Imagem anexada!' })
    } catch (err) {
      toast({
        title: 'Erro ao anexar imagem.',
        description: err.response?.data?.erro || 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setAnexandoImagem(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const margem = Number(precoCusto) > 0 && Number(precoVenda) > 0
    ? (((Number(precoVenda) - Number(precoCusto)) / Number(precoVenda)) * 100).toFixed(1)
    : null

  const voltar = () => navigate(isEdit ? `/produtos/${id}` : '/produtos')

  return (
    <div className="min-h-screen bg-background">
      {imagemPreview && (
        <Modal
          title="Imagem encontrada"
          subtitle={imagemPreview.nomeCientifico}
          onClose={() => setImagemPreview(null)}
          width="max-w-3xl"
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-muted/30 overflow-hidden">
              <img
                src={imagemPreview.imageUrl}
                alt={imagemPreview.nomeCientifico}
                className="w-full max-h-[60vh] object-contain bg-black/5"
                referrerPolicy="no-referrer"
              />
            </div>

            <p className="text-xs text-muted-foreground">
              Imagem da Wikimedia Commons. Revise antes de anexar ao produto.
              {!isEdit && ' Ela será anexada quando você salvar o produto.'}
            </p>

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setImagemPreview(null)} disabled={anexandoImagem}>
                Não usar
              </Button>
              <Button onClick={usarImagemWikipedia} disabled={anexandoImagem}>
                {anexandoImagem
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : (isEdit ? 'Usar imagem' : 'Usar ao salvar')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6" style={{ height: '78px' }}>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={voltar}><ChevronLeft className="h-4 w-4" /></Button>
            <h1 className="text-sm font-semibold">{isEdit ? 'Editar produto' : 'Novo produto'}</h1>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={voltar}>Cancelar</Button>
            <Button onClick={handleSalvar} disabled={salvando}>
              {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
            </Button>
          </div>
        </div>
      </div>

      {isPai && (
        <div className="max-w-6xl mx-auto px-6 pt-6">
          <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
            Este produto possui variações. Preços e estoque são definidos em cada variação.
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-6 py-6 grid grid-cols-3 gap-5">
        <div className="col-span-2 space-y-5">
          {/* Identificação */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-brand-600" />
                Identificação
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Nome *</Label>
                <Input
                  value={nome}
                  onChange={e => { setNome(e.target.value); setErrors(v => ({ ...v, nome: null })) }}
                  className={errors.nome ? 'border-destructive' : ''}
                  placeholder="Nome do produto"
                />
                {errors.nome && <p className="text-xs text-destructive">{errors.nome}</p>}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Nome científico</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={buscarNomeCientifico}
                    disabled={buscandoNomeCientifico}
                    title="Busca na Wikipédia pelo nome do produto"
                  >
                    {buscandoNomeCientifico ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                    Buscar na Wikipédia
                  </Button>
                </div>
                <Input
                  value={nomeCientifico}
                  onChange={e => setNomeCientifico(e.target.value)}
                  placeholder="Ex: Rosa gallica"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Código</Label>
                  <Input value={codigo} onChange={e => setCodigo(e.target.value)} placeholder="Ex: ROSA-VM-01" />
                </div>
                <div className="space-y-1.5">
                  <Label>Unidade de medida</Label>
                  <Select value={unidadeMedida} onValueChange={setUnidadeMedida}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {UNIDADES.map(u => (
                        <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Categoria</Label>
                  <CategoriaSelect value={idCategoria} onChange={setIdCategoria} />
                </div>
                <div className="space-y-1.5">
                  <Label>Produto pai</Label>
                  <Select
                    value={idProdutoMaster || SEM_PAI}
                    onValueChange={value => setIdProdutoMaster(value === SEM_PAI ? '' : value)}
                    disabled={isPai}
                  >
                    <SelectTrigger><SelectValue placeholder="Nenhum" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SEM_PAI}>Nenhum</SelectItem>
                      {opcoesPai.map(p => (
                        <SelectItem key={p.id} value={String(p.id)}>{p.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    {isPai
                      ? 'Este produto já possui variações e não pode virar variação de outro.'
                      : 'Escolha um pai para cadastrar este produto como variação (ex.: tamanho, cor).'}
                  </p>
                </div>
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

              <div className="space-y-1.5">
                <Label>Descrição</Label>
                <Textarea value={descricao} onChange={e => setDescricao(e.target.value)}
                  placeholder="Detalhes, especificações..." />
              </div>
            </CardContent>
          </Card>

          {/* Imagem da Wikipédia escolhida antes de o produto existir. */}
          {imagemWikiPendente && (
            <div className="flex items-center gap-3 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2.5">
              <div className="h-10 w-10 rounded-md overflow-hidden border border-brand-200 bg-white shrink-0">
                <img
                  src={imagemWikiPendente.imageUrl}
                  alt={imagemWikiPendente.nomeCientifico}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-brand-800 flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5" />
                  Imagem da Wikipédia selecionada
                </p>
                <p className="text-[11px] text-brand-700 truncate">
                  {imagemWikiPendente.nomeCientifico} · será anexada ao salvar
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setImagemWikiPendente(null)}
                aria-label="Remover imagem selecionada"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}

          <AnexosCard
            key={anexosRefreshKey}
            ref={anexosRef}
            endpoint={isEdit ? `/produtos/${id}/anexos` : null}
            apenasImagens
            maxAnexos={10}
            onBuscarImagemWikipedia={buscarImagemWikipedia}
          />

          {/* Estoque */}
          {!isPai && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <Warehouse className="h-4 w-4 text-brand-600" />
                    Estoque
                  </CardTitle>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={controlaEstoque}
                      onChange={e => setControlaEstoque(e.target.checked)}
                      className="accent-brand-600 h-4 w-4"
                    />
                    Controla estoque
                  </label>
                </div>
              </CardHeader>
              {controlaEstoque && (
                <CardContent className="space-y-4">
                  {!isEdit && (
                    <div className="space-y-1.5">
                      <Label>Quantidade inicial ({unidadeMedida})</Label>
                      <NumberInput placeholder="0" value={qtdInicial} onValueChange={setQtdInicial} decimals={3} />
                      <p className="text-[11px] text-muted-foreground">
                        Lançada como uma entrada &quot;Estoque inicial&quot; no histórico.
                      </p>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label>Quantidade mínima (alerta)</Label>
                      <NumberInput placeholder="0" value={qtdMin} onValueChange={setQtdMin} decimals={3} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Quantidade máxima</Label>
                      <NumberInput
                        placeholder="Sem limite"
                        value={qtdMax}
                        onValueChange={v => { setQtdMax(v); setErrors(e => ({ ...e, qtdMax: null })) }}
                        decimals={3}
                        className={errors.qtdMax ? 'border-destructive' : ''}
                      />
                      {errors.qtdMax && <p className="text-xs text-destructive">{errors.qtdMax}</p>}
                    </div>
                  </div>
                  {isEdit && (
                    <p className="text-[11px] text-muted-foreground">
                      O saldo só muda por movimentação. Use &quot;Ajustar estoque&quot; na tela do produto.
                    </p>
                  )}
                </CardContent>
              )}
            </Card>
          )}
        </div>

        {/* Lateral: preços */}
        <div className="space-y-5">
          {!isPai && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CircleDollarSign className="h-4 w-4 text-brand-600" />
                  Preços
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Custo</Label>
                  <NumberInput prefix="R$" placeholder="0,00" value={precoCusto} onValueChange={setPrecoCusto} decimals={2} fixedDecimals />
                </div>
                <div className="space-y-1.5">
                  <Label>Venda</Label>
                  <NumberInput prefix="R$" placeholder="0,00" value={precoVenda} onValueChange={setPrecoVenda} decimals={2} fixedDecimals />
                  <p className="text-[11px] text-muted-foreground">Em branco, será salvo como R$ 0,00.</p>
                </div>
                {margem !== null && (
                  <div className="p-3 bg-brand-50 rounded-lg text-center">
                    <p className="text-xs text-brand-700 font-medium">Margem de lucro</p>
                    <p className="text-2xl font-semibold text-brand-600 mt-1">{margem}%</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
