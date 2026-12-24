import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Search, Filter, UserCircle2, Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useDebounce } from '@/hooks/useDebounce'
import api from '@/services/api'

const STATUS_CFG = {
  ativo: { label: 'Ativo', variant: 'default' },
  inativo: { label: 'Inativo', variant: 'secondary' },
}

function RowSkeleton() {
  return (
    <tr className="border-b border-border">
      {[220, 180, 110, 80].map((w, i) => (
        <td key={i} className="px-3 py-3">
          <div className="h-4 rounded bg-muted animate-pulse" style={{ width: w }} />
        </td>
      ))}
    </tr>
  )
}

function FilterChip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-7 px-3 rounded-full border text-xs transition-colors whitespace-nowrap ${active
        ? 'border-brand-600 bg-brand-50 text-brand-700 font-medium'
        : 'border-border bg-background text-muted-foreground hover:border-border/80 hover:text-foreground'
        }`}
    >
      {children}
    </button>
  )
}

export default function Usuarios() {
  const navigate = useNavigate()
  const [usuarios, setUsuarios] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const buscaD = useDebounce(busca, 400)

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      if (buscaD) params.busca = buscaD
      if (filtroStatus) params.status = filtroStatus
      const { data } = await api.get('/usuarios', { params })
      const rows = Array.isArray(data) ? data : (data.dados ?? [])
      setUsuarios(rows)
      setTotal(data.total ?? rows.length)
    } catch {
      setUsuarios([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [buscaD, filtroStatus])

  useEffect(() => {
    carregar()
  }, [carregar])

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between px-6 py-5 border-b border-border" style={{ height: '79px' }}>
        <div>
          <h1 className="text-lg font-semibold leading-none">Usuários</h1>
          <p className="text-xs text-muted-foreground mt-1">{total} usuário{total !== 1 ? 's' : ''}</p>
        </div>
        <Button onClick={() => navigate('/usuarios/novo')}>
          <Plus className="h-4 w-4 mr-1.5" />Novo usuário
        </Button>
      </div>

      <div className={`flex items-center px-6 py-5 bg-card/50 ${!showFilters ? 'border-b border-border' : ''}`}>
        <div className="relative flex-1 max-w-sm pr-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome ou e-mail..."
            className="pl-9 pr-2 h-8 text-sm"
            value={busca}
            onChange={e => setBusca(e.target.value)}
          />
        </div>

        <button
          type="button"
          onClick={() => setShowFilters(v => !v)}
          className={showFilters
            ? 'ml-auto flex items-center gap-1.5 rounded-full border border-brand-600 bg-brand-50 px-3 h-8 text-xs text-brand-700 transition-colors'
            : 'ml-auto flex items-center gap-1.5 rounded-full border border-border bg-background px-3 h-8 text-xs text-muted-foreground hover:border-muted-foreground transition-colors'
          }
          title={showFilters ? 'Ocultar filtros' : 'Mostrar filtros'}
          aria-pressed={showFilters}
        >
          <Filter className="h-3.5 w-3.5" />
          Filtros
        </button>
      </div>

      {showFilters && (
        <div className="flex items-center px-6 py-3 pt-2 border-b border-border bg-card/50 gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-muted-foreground whitespace-nowrap">Status</span>
            {[{ value: '', label: 'Todos' }, { value: 'ativo', label: 'Ativo' }, { value: 'inativo', label: 'Inativo' }].map(opt => (
              <FilterChip
                key={opt.value || ''}
                active={filtroStatus === opt.value || (!filtroStatus && opt.value === '')}
                onClick={() => setFiltroStatus(opt.value)}
              >
                {opt.label}
              </FilterChip>
            ))}
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto px-6 pb-4 mt-4">
        <table className="listing-table w-full table-fixed text-sm border-collapse" style={{ minWidth: '520px' }}>
          <colgroup>
            <col className="w-[40%]" />
            <col className="w-[40%]" />
            <col className="w-[20%]" />
          </colgroup>
          <thead>
            <tr className="bg-background sticky top-0 z-10" style={{ boxShadow: '0 3px 0 0 hsl(var(--border))' }}>
              {['Usuário', 'E-mail', 'Status'].map(h => (
                <th key={h} className="px-3 py-2.5 text-left text-xs font-medium text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array(5).fill(0).map((_, i) => <RowSkeleton key={i} />)
              : usuarios.length === 0
                ? (
                  <tr>
                    <td colSpan={3} className="text-center text-muted-foreground" style={{ paddingTop: '4rem' }}>
                      <UserCircle2 className="h-8 w-8 mx-auto mb-3 opacity-25" />
                      <p className="text-sm">Nenhum usuário encontrado</p>
                      {(busca || filtroStatus) && (
                        <p className="text-xs mt-1">Tente ajustar os filtros</p>
                      )}
                    </td>
                  </tr>
                )
                : usuarios.map(usuario => {
                  const cfg = STATUS_CFG[usuario.status] ?? STATUS_CFG.ativo
                  return (
                    <tr
                      key={usuario.id}
                      onClick={() => navigate(`/usuarios/${usuario.id}`)}
                      className="border-b border-border hover:bg-accent/50 cursor-pointer transition-colors"
                    >
                      <td className="px-3 py-3 overflow-hidden">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-9 w-9 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-sm font-semibold shrink-0">
                            {usuario.nome?.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium truncate">{usuario.nome}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                        <div className="flex items-center gap-2">
                          <Mail className="h-3.5 w-3.5" />
                          {usuario.email}
                        </div>
                      </td>
                      <td className="px-3 py-3 overflow-hidden">
                        <Badge variant={cfg.variant} className="whitespace-nowrap">{cfg.label}</Badge>
                      </td>
                    </tr>
                  )
                })}
          </tbody>
        </table>
      </div>
    </div>
  )
}