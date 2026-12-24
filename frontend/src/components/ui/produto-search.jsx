import { useState, useEffect, useRef } from 'react'
import { Plus, Package } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useDebounce } from '@/hooks/useDebounce'
import { formatCurrency, formatQuantity } from '@/lib/utils'
import api from '@/services/api'

const corEstoque = situacao =>
  situacao === 'zerado' ? 'destructive' : situacao === 'critico' ? 'warning' : 'default'

/**
 * Busca de produtos vendáveis para adicionar a um pedido/orçamento.
 * `onAdd` recebe o produto como veio da API
 * ({ id, nome, codigo, unidadeMedida, precoVenda, controlaEstoque, quantidade, situacaoEstoque }).
 */
export default function ProdutoSearch({ onAdd, disabled = false }) {
  const [busca, setBusca] = useState('')
  const [sugestoes, setSugestoes] = useState([])
  const [aberto, setAberto] = useState(false)
  const debounced = useDebounce(busca, 350)
  const wrapRef = useRef(null)

  useEffect(() => {
    if (debounced.length < 2) { setSugestoes([]); return }
    api.get('/produtos', {
      params: { busca: debounced, limit: 20, status: 'ativo', vendaveis: 1 },
    })
      .then(r => setSugestoes(r.data.dados ?? []))
      .catch(() => { })
  }, [debounced])

  useEffect(() => {
    function handler(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setAberto(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  function selecionar(produto) {
    onAdd(produto)
    setBusca('')
    setSugestoes([])
    setAberto(false)
  }

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <Plus className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          placeholder="Adicionar produto pelo nome ou código..."
          className="pl-9"
          value={busca}
          disabled={disabled}
          onChange={e => { setBusca(e.target.value); setAberto(true) }}
          onFocus={() => setAberto(true)}
        />
      </div>
      {aberto && sugestoes.length > 0 && (
        <div className="absolute z-30 mt-1 w-full max-h-80 overflow-y-auto rounded-lg border border-border bg-card shadow-lg">
          {sugestoes.map(p => (
            <button
              key={p.id}
              type="button"
              onMouseDown={() => selecionar(p)}
              className="flex w-full items-center gap-3 px-3 py-2.5 hover:bg-accent text-left transition-colors"
            >
              <div className="h-9 w-9 rounded-md border border-border bg-secondary flex items-center justify-center shrink-0">
                <Package className="h-4 w-4 text-muted-foreground/40" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{p.nome}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {[p.codigo, p.unidadeMedida].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-medium tabular-nums">{formatCurrency(p.precoVenda)}</p>
                {p.controlaEstoque ? (
                  <Badge variant={corEstoque(p.situacaoEstoque)} className="text-[10px] mt-0.5">
                    {formatQuantity(p.quantidade ?? 0)} {p.unidadeMedida}
                  </Badge>
                ) : (
                  <span className="text-[10px] text-muted-foreground">Sem controle de estoque</span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
      {aberto && debounced.length >= 2 && sugestoes.length === 0 && (
        <div className="absolute z-30 mt-1 w-full rounded-lg border border-border bg-card shadow-lg px-3 py-2.5 text-xs text-muted-foreground">
          Nenhum produto encontrado.
        </div>
      )}
    </div>
  )
}
