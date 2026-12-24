import { useState, useEffect, useRef } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { useDebounce } from '@/hooks/useDebounce'
import api from '@/services/api'
import { formatTelefone } from '@/lib/utils'

export default function ClienteSearch({ value, onChange }) {
  const [busca, setBusca] = useState('')
  const [sugestoes, setSugestoes] = useState([])
  const [aberto, setAberto] = useState(false)
  const debounced = useDebounce(busca, 350)
  const wrapRef = useRef(null)

  useEffect(() => {
    if (debounced.length < 2) { setSugestoes([]); return }
    api.get('/clientes', { params: { busca: debounced, limit: 6 } })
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

  function selecionar(cliente) {
    onChange(cliente)
    setBusca(cliente.nome)
    setSugestoes([])
    setAberto(false)
  }

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          placeholder="Buscar cliente pelo nome..."
          className="pl-9"
          value={value ? value.nome : busca}
          onChange={e => { setBusca(e.target.value); onChange(null); setAberto(true) }}
          onFocus={() => setAberto(true)}
        />
      </div>
      {aberto && sugestoes.length > 0 && (
        <div className="absolute z-30 mt-1 w-full rounded-lg border border-border bg-card shadow-lg overflow-hidden">
          {sugestoes.map(c => (
            <button
              key={c.id}
              type="button"
              onMouseDown={() => selecionar(c)}
              className="flex w-full items-start gap-3 px-3 py-2.5 hover:bg-accent text-left transition-colors"
            >
              <div className="h-7 w-7 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5">
                {c.nome.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-sm font-medium leading-none">{c.nome}</p>
                <p className="text-xs text-muted-foreground mt-1">{formatTelefone(c.telefone) || c.email || '—'}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}