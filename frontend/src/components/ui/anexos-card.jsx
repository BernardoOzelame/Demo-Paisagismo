/**
 * AnexosCard — componente genérico de anexos (imagens, PDFs e planilhas).
 *
 * As imagens e PDFs são carregadas via Axios (com JWT) e exibidas como blob URLs,
 * resolvendo o problema de autenticação em tags <img> e <iframe>.
 */

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ImagePlus, Loader2, Trash2, ZoomIn, X, FileSpreadsheet, FileText, Download, ImageIcon, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/components/ui/toast'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import api from '@/services/api'

const MAX_ANEXOS_PADRAO = 5

// Espelha as regras do middleware de upload do backend (middlewares/upload.js)
// para validar localmente os anexos pendentes antes de existir um registro salvo.
const MIME_IMAGENS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MIME_PERMITIDOS = [
    ...MIME_IMAGENS,
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/csv',
]
const ACCEPT_IMAGENS = MIME_IMAGENS.join(',')
const ACCEPT_TODOS = MIME_PERMITIDOS.join(',')
const TAMANHO_MAX = 10 * 1024 * 1024 // 10 MB

// ── Utilitário ────────────────────────────────────────────────────────────────
function tipoAnexo(nomeOriginal = '') {
    const ext = nomeOriginal.split('.').pop().toLowerCase()
    if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return 'imagem'
    if (ext === 'pdf') return 'pdf'
    if (['csv', 'xlsx', 'xls'].includes(ext)) return 'planilha'
    return 'outro'
}

// ── Lightbox ──────────────────────────────────────────────────────────────────
function Lightbox({ src, alt, tipo, onClose }) {
    useEffect(() => {
        const handler = e => { if (e.key === 'Escape') onClose() }
        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [onClose])

    return createPortal(
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm"
            onClick={onClose}
        >
            <button
                className="absolute top-4 right-4 text-white/80 hover:text-white"
                onClick={onClose}
                aria-label="Fechar"
            >
                <X className="h-6 w-6" />
            </button>

            {tipo === 'pdf' ? (
                <iframe
                    src={src}
                    title={alt}
                    className="w-[90vw] h-[90vh] rounded-lg shadow-2xl bg-white"
                    onClick={e => e.stopPropagation()}
                />
            ) : (
                <img
                    src={src}
                    alt={alt}
                    className="max-h-[90vh] max-w-[90vw] rounded-lg shadow-2xl object-contain"
                    onClick={e => e.stopPropagation()}
                />
            )}
        </div>,
        document.body
    )
}

// ── Hook: carrega imagem ou PDF autenticado e retorna blob URL ────────────────
function useAnexoBlob(id, tipo) {
    const [src, setSrc] = useState(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        // Para planilhas/outros não há preview útil — não faz request
        if (!id || !['imagem', 'pdf'].includes(tipo)) {
            setLoading(false)
            return
        }
        let blobUrl = null

        api.get(`/anexos/${id}/imagem`, { responseType: 'blob' })
            .then(res => {
                blobUrl = URL.createObjectURL(res.data)
                setSrc(blobUrl)
            })
            .catch(() => setSrc(null))
            .finally(() => setLoading(false))

        // Libera memória ao desmontar
        return () => { if (blobUrl) URL.revokeObjectURL(blobUrl) }
    }, [id, tipo])

    return { src, loading }
}

// ── Ícones para tipos sem preview visual ──────────────────────────────────────
const ICONES = {
    planilha: <FileSpreadsheet className="h-8 w-8 text-green-600" />,
    outro: <FileText className="h-8 w-8 text-muted-foreground" />,
}

// ── Conteúdo do preview por tipo ──────────────────────────────────────────────
function PreviewConteudo({ tipo, src, loading, nomeOriginal }) {
    if (loading) {
        return (
            <div className="w-full h-full flex items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
        )
    }

    if (tipo === 'imagem' && src) {
        return (
            <img
                src={src}
                alt={nomeOriginal}
                className="w-full h-full object-cover transition-transform group-hover:scale-105"
            />
        )
    }

    if (tipo === 'pdf' && src) {
        return (
            <iframe
                src={`${src}#toolbar=0&navpanes=0&scrollbar=0`}
                title={nomeOriginal}
                className="w-full h-full border-0 pointer-events-none"
            />
        )
    }

    // Planilha / outro — ícone centralizado
    return (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1 px-2">
            {ICONES[tipo] ?? ICONES.outro}
            <span className="text-[10px] text-muted-foreground text-center truncate w-full">
                {nomeOriginal}
            </span>
        </div>
    )
}

// ── Tile de anexo individual ──────────────────────────────────────────────────
function ImageTile({ anexo, readOnly, onZoom, onDelete }) {
    const tipo = tipoAnexo(anexo.nomeOriginal)
    const { src, loading } = useAnexoBlob(anexo.id, tipo)
    const [downloading, setDownloading] = useState(false)

    function handleZoom() {
        if (tipo === 'imagem' || tipo === 'pdf') onZoom(src, anexo.nomeOriginal, tipo)
    }

    async function handleDownload() {
        setDownloading(true)
        try {
            // Reutiliza o blob já carregado (imagem/pdf); faz request pontual para planilhas/outros
            let blobUrl = src
            let tempUrl = false

            if (!blobUrl) {
                const res = await api.get(`/anexos/${anexo.id}/imagem`, { responseType: 'blob' })
                blobUrl = URL.createObjectURL(res.data)
                tempUrl = true
            }

            const a = document.createElement('a')
            a.href = blobUrl
            a.download = anexo.nomeOriginal
            a.click()

            if (tempUrl) URL.revokeObjectURL(blobUrl)
        } catch {
            // falha silenciosa — o toast de erro ficaria fora do escopo aqui
        } finally {
            setDownloading(false)
        }
    }

    const podeZoom = (tipo === 'imagem' || tipo === 'pdf') && !!src

    return (
        <div className="group relative aspect-square rounded-lg overflow-hidden border border-border bg-secondary/30">
            <PreviewConteudo
                tipo={tipo}
                src={src}
                loading={loading}
                nomeOriginal={anexo.nomeOriginal}
            />

            {/* Overlay com ações */}
            {!loading && (
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
                    {podeZoom && (
                        <button
                            type="button"
                            className="h-8 w-8 rounded-full bg-white/90 flex items-center justify-center text-foreground hover:bg-white transition-colors"
                            onClick={handleZoom}
                            aria-label={tipo === 'pdf' ? 'Abrir PDF' : 'Ver imagem'}
                        >
                            <ZoomIn className="h-4 w-4" />
                        </button>
                    )}

                    <button
                        type="button"
                        className="h-8 w-8 rounded-full bg-white/90 flex items-center justify-center text-foreground hover:bg-white transition-colors"
                        onClick={handleDownload}
                        disabled={downloading}
                        aria-label="Baixar anexo"
                    >
                        {downloading
                            ? <Loader2 className="h-4 w-4 animate-spin" />
                            : <Download className="h-4 w-4" />
                        }
                    </button>

                    {!readOnly && (
                        <button
                            type="button"
                            className="h-8 w-8 rounded-full bg-white/90 flex items-center justify-center text-red-600 hover:bg-white transition-colors"
                            onClick={() => onDelete(anexo)}
                            aria-label="Remover anexo"
                        >
                            <Trash2 className="h-4 w-4" />
                        </button>
                    )}
                </div>
            )}

            {/* Nome no rodapé */}
            <div className="absolute bottom-0 inset-x-0 bg-black/50 px-2 py-1 translate-y-full group-hover:translate-y-0 transition-transform">
                <p className="text-[10px] text-white truncate">{anexo.nomeOriginal}</p>
            </div>
        </div>
    )
}

// ── Tile de anexo pendente (selecionado antes de o registro existir) ──────────
function PendingTile({ pendente, onRemover, onZoom }) {
    const tipo = tipoAnexo(pendente.nomeOriginal)
    const [localSrc, setLocalSrc] = useState(null)

    useEffect(() => {
        if (!['imagem', 'pdf'].includes(tipo)) return
        const url = URL.createObjectURL(pendente.file)
        setLocalSrc(url)
        return () => URL.revokeObjectURL(url)
    }, [pendente.file, tipo])

    const podeZoom = (tipo === 'imagem' || tipo === 'pdf') && !!localSrc

    function handleZoom() {
        if (podeZoom) onZoom(localSrc, pendente.nomeOriginal, tipo)
    }

    return (
        <div className="group relative aspect-square rounded-lg overflow-hidden border-2 border-dashed border-brand-300 bg-secondary/30">
            <PreviewConteudo tipo={tipo} src={localSrc} loading={false} nomeOriginal={pendente.nomeOriginal} />

            <div className="absolute top-1 left-1 flex items-center gap-1 rounded-full bg-brand-600 px-1.5 py-0.5 text-white">
                <Clock className="h-2.5 w-2.5" />
                <span className="text-[9px] leading-none">Pendente</span>
            </div>

            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
                {podeZoom && (
                    <button
                        type="button"
                        className="h-8 w-8 rounded-full bg-white/90 flex items-center justify-center text-foreground hover:bg-white transition-colors"
                        onClick={handleZoom}
                        aria-label={tipo === 'pdf' ? 'Abrir PDF' : 'Ver imagem'}
                    >
                        <ZoomIn className="h-4 w-4" />
                    </button>
                )}

                <button
                    type="button"
                    className="h-8 w-8 rounded-full bg-white/90 flex items-center justify-center text-red-600 hover:bg-white transition-colors"
                    onClick={() => onRemover(pendente.tempId)}
                    aria-label="Remover arquivo"
                >
                    <Trash2 className="h-4 w-4" />
                </button>
            </div>

            <div className="absolute bottom-0 inset-x-0 bg-black/50 px-2 py-1 translate-y-full group-hover:translate-y-0 transition-transform">
                <p className="text-[10px] text-white truncate">{pendente.nomeOriginal}</p>
            </div>
        </div>
    )
}

// ── Componente principal ──────────────────────────────────────────────────────
// Novos arquivos nunca são enviados no momento da seleção — ficam retidos
// localmente ("pendentes") e só são efetivamente enviados quando o componente
// pai chamar `ref.current.uploadPendentes(endpoint)`, ao salvar o registro.
// Isso vale tanto para criação (endpoint ainda não existe) quanto para edição
// (endpoint já existe, mas o upload continua adiado até o clique em Salvar).
// `anexos` (vindos da API) só existem em modo edição e são exibidos junto aos
// pendentes; sua exclusão continua imediata, pois já existem no servidor.
// `maxAnexos` ajusta o limite exibido e validado; deve espelhar o `max` do dono
// no backend (DONOS em anexos.service).
export const AnexosCard = forwardRef(function AnexosCard({ endpoint, readOnly = false, apenasImagens = false, maxAnexos = MAX_ANEXOS_PADRAO, onBuscarImagemWikipedia = null }, ref) {
    const toast = useToast()
    const inputRef = useRef(null)

    const [anexos, setAnexos] = useState([])
    const [pendentes, setPendentes] = useState([])
    const [loading, setLoading] = useState(Boolean(endpoint))
    const [lightbox, setLightbox] = useState(null)
    const [deleteTarget, setDeleteTarget] = useState(null)

    const totalAtual = anexos.length + pendentes.length

    const carregar = useCallback(async () => {
        if (!endpoint) {
            setAnexos([])
            setLoading(false)
            return
        }
        setLoading(true)
        try {
            const { data } = await api.get(endpoint)
            setAnexos(Array.isArray(data) ? data : [])
        } catch {
            setAnexos([])
        } finally {
            setLoading(false)
        }
    }, [endpoint])

    useEffect(() => { carregar() }, [carregar])

    // Novos arquivos nunca são enviados na hora — ficam retidos ("pendentes")
    // até o componente pai chamar uploadPendentes() ao salvar o registro.
    // Isso vale tanto para a criação (endpoint ainda não existe) quanto para
    // a edição (endpoint já existe, mas o envio real só ocorre ao clicar em Salvar).
    function handleFiles(files) {
        if (!files?.length) return
        const file = files[0]

        if (totalAtual >= maxAnexos) {
            toast({ title: 'Limite de anexos atingido.', variant: 'destructive' })
            return
        }
        const mimesPermitidos = apenasImagens ? MIME_IMAGENS : MIME_PERMITIDOS
        if (!mimesPermitidos.includes(file.type)) {
            toast({
                title: 'Tipo de arquivo não permitido.',
                description: apenasImagens
                    ? 'Aceitos: apenas imagens (JPG, PNG, WEBP, GIF).'
                    : 'Aceitos: imagens, PDF e planilhas.',
                variant: 'destructive',
            })
            return
        }
        if (file.size > TAMANHO_MAX) {
            toast({ title: 'Arquivo muito grande.', description: 'Máximo: 10 MB.', variant: 'destructive' })
            return
        }

        const tempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        setPendentes(prev => [...prev, { tempId, file, nomeOriginal: file.name }])
        if (inputRef.current) inputRef.current.value = ''
    }

    function removerPendente(tempId) {
        setPendentes(prev => prev.filter(p => p.tempId !== tempId))
    }

    // Exposto ao componente pai: após criar o registro e obter seu ID real,
    // ele chama isto para efetivamente enviar os arquivos retidos localmente.
    useImperativeHandle(ref, () => ({
        temPendentes: pendentes.length > 0,
        async uploadPendentes(endpointFinal) {
            if (!pendentes.length) return { sucesso: 0, falhas: [] }
            let sucesso = 0
            const falhas = []
            for (const pendente of pendentes) {
                const formData = new FormData()
                formData.append('arquivo', pendente.file)
                try {
                    await api.post(endpointFinal, formData, {
                        headers: { 'Content-Type': 'multipart/form-data' },
                    })
                    sucesso++
                } catch {
                    falhas.push(pendente.nomeOriginal)
                }
            }
            setPendentes([])
            return { sucesso, falhas }
        },
    }), [pendentes])

    function handleDrop(e) {
        e.preventDefault()
        if (readOnly) return
        handleFiles(e.dataTransfer.files)
    }

    async function confirmarExclusao() {
        if (!deleteTarget) return
        try {
            await api.delete(`${endpoint}/${deleteTarget.id}`)
            toast({ title: 'Anexo removido.' })
            await carregar()
        } catch (err) {
            toast({
                title: 'Erro ao remover',
                description: err.response?.data?.erro,
                variant: 'destructive',
            })
        } finally {
            setDeleteTarget(null)
        }
    }

    return (
        <>
            {lightbox && (
                <Lightbox src={lightbox.src} alt={lightbox.alt} tipo={lightbox.tipo} onClose={() => setLightbox(null)} />
            )}

            <ConfirmDialog
                open={!!deleteTarget}
                title="Remover anexo?"
                description={
                    <>Deseja remover <strong>{deleteTarget?.nomeOriginal}</strong>? Esta ação não pode ser desfeita.</>
                }
                confirmLabel="Remover"
                variant="destructive"
                onConfirm={confirmarExclusao}
                onClose={() => setDeleteTarget(null)}
            />

            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2">
                            <ImageIcon className="h-4 w-4 text-brand-600" />
                            Anexos
                        </CardTitle>
                        {!readOnly && (
                            <div className="flex items-center gap-2 flex-wrap justify-end">
                                <div className="text-sm text-muted-foreground">
                                    <b>Limite:</b> {maxAnexos} anexos
                                </div>
                            </div>
                        )}
                    </div>
                    {pendentes.length > 0 && !readOnly && (
                        <p className="text-xs text-muted-foreground">
                            {pendentes.length === 1
                                ? 'Há 1 arquivo selecionado que será enviado ao salvar.'
                                : `Há ${pendentes.length} arquivos selecionados que serão enviados ao salvar.`}
                        </p>
                    )}
                </CardHeader>

                <CardContent>
                    {!readOnly && (
                        <input
                            ref={inputRef}
                            type="file"
                            accept={apenasImagens ? ACCEPT_IMAGENS : ACCEPT_TODOS}
                            className="hidden"
                            onChange={e => handleFiles(e.target.files)}
                        />
                    )}

                    {loading ? (
                        <div className="flex items-center justify-center py-10">
                            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                        </div>
                    ) : totalAtual === 0 ? (
                        !readOnly ? (
                            <div
                                className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border py-10 text-muted-foreground cursor-pointer hover:border-brand-400 hover:bg-brand-50/50 transition-colors"
                                onDragOver={e => e.preventDefault()}
                                onDrop={handleDrop}
                                onClick={() => inputRef.current?.click()}
                            >
                                <ImagePlus className="h-8 w-8 opacity-30" />
                                <p className="text-sm">Arraste anexos aqui ou clique para selecionar</p>
                                <p className="text-xs opacity-60">{apenasImagens ? 'Imagens · Até 10 MB' : 'Imagens, PDF e planilhas · Até 10 MB'}</p>
                            </div>
                        ) : (
                            <p className="text-sm text-muted-foreground text-center py-8">Nenhum anexo.</p>
                        )
                    ) : (
                        <div
                            className="grid grid-cols-3 gap-3 sm:grid-cols-4"
                            onDragOver={e => { if (!readOnly) e.preventDefault() }}
                            onDrop={handleDrop}
                        >
                            {anexos.map(anexo => (
                                <ImageTile
                                    key={anexo.id}
                                    anexo={anexo}
                                    readOnly={readOnly}
                                    onZoom={(src, alt, tipo) => setLightbox({ src, alt, tipo })}
                                    onDelete={setDeleteTarget}
                                />
                            ))}

                            {pendentes.map(pendente => (
                                <PendingTile
                                    key={pendente.tempId}
                                    pendente={pendente}
                                    onRemover={removerPendente}
                                    onZoom={(src, alt, tipo) => setLightbox({ src, alt, tipo })}
                                />
                            ))}

                            {!readOnly && (
                                <button
                                    type="button"
                                    className="aspect-square rounded-lg border-2 border-dashed border-border flex flex-col items-center justify-center gap-1.5 text-muted-foreground hover:border-brand-400 hover:bg-brand-50/50 hover:text-brand-600 transition-colors"
                                    onClick={() => inputRef.current?.click()}
                                    disabled={totalAtual >= maxAnexos}
                                >
                                    <ImagePlus className="h-5 w-5" />
                                    <span className="text-[11px]">Adicionar</span>
                                </button>
                            )}
                        </div>
                    )}

                    {onBuscarImagemWikipedia && (
                        <div className="flex items-center justify-end">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={onBuscarImagemWikipedia}
                                className="mt-4 flex items-center justify-center gap-2"
                            >
                                <ImagePlus className="h-4 w-4" />
                                Buscar imagem
                            </Button>
                        </div>
                    )}
                </CardContent>

            </Card>
        </>
    )
})