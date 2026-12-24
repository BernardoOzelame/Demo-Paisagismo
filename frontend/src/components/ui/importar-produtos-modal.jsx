import { useRef, useState } from 'react'
import { AlertCircle, Download, FileSpreadsheet, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { useToast } from '@/components/ui/toast'
import api from '@/services/api'

function formatarTamanho(bytes) {
  if (!bytes) return ''
  const kb = bytes / 1024
  return kb < 1024 ? `${kb.toFixed(0)} KB` : `${(kb / 1024).toFixed(1)} MB`
}

function ImportarProdutosModal({ onClose, onImportado }) {
  const toast = useToast()
  const inputRef = useRef(null)
  const [arquivo, setArquivo] = useState(null)
  const [baixando, setBaixando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [mensagemErro, setMensagemErro] = useState('')
  const [erros, setErros] = useState([])

  function limparErros() {
    setMensagemErro('')
    setErros([])
  }

  async function baixarModelo() {
    setBaixando(true)
    try {
      // O modelo é gerado no backend já com as categorias cadastradas nos
      // dropdowns; por isso não é um arquivo estático.
      const { data } = await api.get('/produtos/importar/modelo', { responseType: 'blob' })
      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = 'modelo-importacao-produtos.xlsx'
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch {
      toast({ title: 'Não foi possível baixar o modelo.', variant: 'destructive' })
    } finally {
      setBaixando(false)
    }
  }

  function selecionarArquivo(evento) {
    setArquivo(evento.target.files?.[0] ?? null)
    limparErros()
    // Permite escolher o mesmo arquivo de novo depois de corrigi-lo.
    evento.target.value = ''
  }

  async function importar() {
    if (!arquivo) return
    setEnviando(true)
    limparErros()
    try {
      const form = new FormData()
      form.append('arquivo', arquivo)
      const { data } = await api.post('/produtos/importar', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })

      toast({
        title: `${data.importados} produto${data.importados === 1 ? '' : 's'} importado${data.importados === 1 ? '' : 's'}!`,
        description: 'A listagem já está atualizada.',
      })
      onImportado?.()
    } catch (err) {
      // 422: planilha com erros de validação. Vem { total, importados: 0, erros: [...] },
      // sem o campo `erro`; nada foi importado.
      const resposta = err.response?.data
      const listaErros = Array.isArray(resposta?.erros) ? resposta.erros : []
      setErros(listaErros)
      setMensagemErro(
        resposta?.erro
        || (listaErros.length
          ? `A planilha tem ${listaErros.length} erro${listaErros.length === 1 ? '' : 's'}. Nenhum produto foi importado; corrija e envie de novo.`
          : 'Não foi possível importar a planilha.')
      )
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Modal
      title="Importar produtos"
      subtitle="Cadastre vários produtos de uma vez a partir de uma planilha"
      onClose={onClose}
      width="max-w-xl"
    >
      <div className="space-y-4">
        {/* Passo 1: modelo */}
        <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-secondary/40">
          <FileSpreadsheet className="h-4 w-4 text-brand-600 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium leading-none">1. Baixe o modelo</p>
            <p className="text-xs text-muted-foreground mt-1">
              Já vem com as colunas certas e com as suas categorias nas listas.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={baixarModelo} disabled={baixando}>
            <Download className="h-3.5 w-3.5" />
            {baixando ? 'Gerando...' : 'Modelo .xlsx'}
          </Button>
        </div>

        {/* Passo 2: arquivo */}
        <div className="space-y-2">
          <p className="text-sm font-medium">2. Envie a planilha preenchida</p>

          <input
            ref={inputRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={selecionarArquivo}
          />

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full flex items-center gap-3 p-4 rounded-lg border border-dashed border-border hover:border-brand-600 hover:bg-brand-50/50 transition-colors text-left"
          >
            <Upload className="h-4 w-4 text-muted-foreground shrink-0" />
            <div className="min-w-0">
              {arquivo ? (
                <>
                  <p className="text-sm font-medium truncate">{arquivo.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {formatarTamanho(arquivo.size)} · clique para trocar
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm">Clique para escolher o arquivo</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Somente .xlsx, até 10 MB</p>
                </>
              )}
            </div>
          </button>

          <p className="text-xs text-muted-foreground">
            Só o nome é obrigatório. A importação é tudo ou nada: se alguma linha tiver erro,
            nenhum produto é cadastrado.
          </p>
        </div>

        {/* Erros de validação, linha a linha */}
        {mensagemErro && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
              <p className="text-sm text-red-900">{mensagemErro}</p>
            </div>
            {erros.length > 0 && (
              <ul className="mt-2 max-h-48 overflow-y-auto space-y-1 pl-6 list-disc marker:text-red-400">
                {erros.map((erro, indice) => (
                  <li key={indice} className="text-xs text-red-900/90">{erro}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={enviando}>
            Cancelar
          </Button>
          <Button onClick={importar} disabled={!arquivo || enviando}>
            {enviando ? 'Importando...' : 'Importar'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default ImportarProdutosModal
