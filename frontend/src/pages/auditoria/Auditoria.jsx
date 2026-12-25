import { Fragment, useCallback, useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Filter, ShieldCheck, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { DatePicker } from '@/components/ui/date-picker'
import { Pagination } from '@/components/ui/pagination'
import api from '@/services/api'

const LIMIT = 30

const ENTIDADES = {
  cliente: 'Cliente',
  projeto: 'Projeto',
  orcamento: 'Orçamento',
  pedido: 'Pedido',
  contaPagar: 'Conta a pagar',
  recorrencia: 'Recorrência',
  contaReceber: 'Conta a receber',
  produto: 'Produto',
  categoria: 'Categoria',
  usuario: 'Usuário',
}

const ACOES = {
  CRIAR: { label: 'Criação', variant: 'default' },
  ATUALIZAR: { label: 'Alteração', variant: 'secondary' },
  EXCLUIR: { label: 'Exclusão', variant: 'destructive' },
  CANCELAR: { label: 'Cancelamento', variant: 'destructive' },
  QUITAR: { label: 'Quitação', variant: 'default' },
  ALTERAR_STATUS: { label: 'Mudança de status', variant: 'secondary' },
  RECEBIMENTO: { label: 'Recebimento', variant: 'default' },
  ESTORNO_RECEBIMENTO: { label: 'Estorno de recebimento', variant: 'destructive' },
  MOVIMENTACAO_ESTOQUE: { label: 'Movimentação de estoque', variant: 'secondary' },
  ESTORNO_MOVIMENTACAO: { label: 'Estorno de movimentação', variant: 'destructive' },
  ORCAMENTO_PARA_PEDIDO: { label: 'Orçamento → pedido', variant: 'default' },
  DUPLICAR: { label: 'Duplicação', variant: 'secondary' },
  IMPORTAR: { label: 'Importação', variant: 'secondary' },
  GERAR_CONTAS: { label: 'Geração de contas', variant: 'secondary' },
  ANEXO_ADICIONADO: { label: 'Anexo adicionado', variant: 'secondary' },
  ANEXO_REMOVIDO: { label: 'Anexo removido', variant: 'secondary' },
  IMAGEM_WIKIPEDIA: { label: 'Imagem da Wikipédia', variant: 'secondary' },
  LOGIN: { label: 'Login', variant: 'outline' },
  LOGIN_FALHA: { label: 'Login recusado', variant: 'destructive' },
}

const NOMES_CAMPOS = { senhaAlterada: 'Senha', idSubRegistro: 'Sub-registro', idGerado: 'Registro gerado' }

function formatDataHora(valor) {
  if (!valor) return '—'
  // 'YYYY-MM-DD HH:mm:ss' do MySQL, no fuso do servidor
  const [data, hora = ''] = String(valor).split(/[ T]/)
  const [a, m, d] = data.split('-')
  return `${d}/${m}/${a} ${hora.slice(0, 5)}`
}

function formatValor(v) {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  return String(v)
}

/** Antes → depois de cada campo alterado, mais os extras (senha alterada, ids gerados...). */
function DetalhesAuditoria({ detalhes }) {
  if (!detalhes) return <p className="text-xs text-muted-foreground">Sem detalhes registrados.</p>
  if (detalhes.truncado) {
    return (
      <p className="text-xs text-muted-foreground">
        Alteração grande demais para guardar por completo. Campos: {(detalhes.campos ?? []).join(', ') || '—'}
      </p>
    )
  }
  const { antes = {}, depois = {}, ...extras } = detalhes
  const campos = [...new Set([...Object.keys(antes), ...Object.keys(depois)])]
  return (
    <div className="space-y-2">
      {campos.length > 0 && (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-muted-foreground">
              <th className="text-left font-medium py-1 pr-3 w-1/4">Campo</th>
              <th className="text-left font-medium py-1 pr-3">Antes</th>
              <th className="text-left font-medium py-1">Depois</th>
            </tr>
          </thead>
          <tbody>
            {campos.map(c => (
              <tr key={c} className="border-t border-border/60 align-top">
                <td className="py-1 pr-3 font-medium">{c}</td>
                <td className="py-1 pr-3 text-muted-foreground line-through decoration-destructive/40 break-all">
                  {c in antes ? formatValor(antes[c]) : '—'}
                </td>
                <td className="py-1 break-all">{c in depois ? formatValor(depois[c]) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {Object.keys(extras).length > 0 && (
        <ul className="text-xs space-y-0.5">
          {Object.entries(extras).map(([k, v]) => (
            <li key={k}>
              <span className="text-muted-foreground">{NOMES_CAMPOS[k] ?? k}:</span>{' '}
              {k === 'senhaAlterada' ? 'alterada' : formatValor(v)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function RowSkeleton() {
  return (
    <tr className="border-b border-border">
      {[24, 120, 140, 160, 220, 120].map((w, i) => (
        <td key={i} className="px-3 py-3">
          <div className="h-4 rounded bg-muted animate-pulse" style={{ width: w }} />
        </td>
      ))}
    </tr>
  )
}

const selectCls = 'h-8 rounded-lg border border-input bg-card px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring'

export default function Auditoria() {
  const [registros, setRegistros] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')
  const [usuarios, setUsuarios] = useState([])
  const [showFilters, setShowFilters] = useState(true)
  const [aberto, setAberto] = useState(null)
  const [filtros, setFiltros] = useState({ entidade: '', acao: '', idUsuario: '', dataInicio: '', dataFim: '' })

  const setFiltro = (campo, valor) => setFiltros(f => ({ ...f, [campo]: valor ?? '' }))
  const temFiltro = Object.values(filtros).some(Boolean)

  useEffect(() => {
    api.get('/usuarios', { params: { limit: 200 } })
      .then(({ data }) => setUsuarios(data.dados ?? []))
      .catch(() => setUsuarios([]))
  }, [])

  const carregar = useCallback(async () => {
    setLoading(true)
    setErro('')
    try {
      const params = { page, limit: LIMIT }
      for (const [k, v] of Object.entries(filtros)) if (v) params[k] = v
      const { data } = await api.get('/auditoria', { params })
      setRegistros(data.dados ?? [])
      setTotal(data.total ?? 0)
    } catch (err) {
      setRegistros([])
      setTotal(0)
      setErro(err.response?.data?.erro ?? 'Não foi possível carregar a auditoria.')
    } finally {
      setLoading(false)
    }
  }, [page, filtros])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => { setPage(1) }, [filtros])

  const totalPages = Math.ceil(total / LIMIT)

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between px-6 py-5 border-b border-border" style={{ height: '79px' }}>
        <div>
          <h1 className="text-lg font-semibold leading-none">Auditoria</h1>
          <p className="text-xs text-muted-foreground mt-1">
            {total} registro{total !== 1 ? 's' : ''} · alterações e acessos ao sistema
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowFilters(v => !v)}
          className={showFilters
            ? 'flex items-center gap-1.5 rounded-full border border-brand-600 bg-brand-50 px-3 h-8 text-xs text-brand-700 transition-colors'
            : 'flex items-center gap-1.5 rounded-full border border-border bg-background px-3 h-8 text-xs text-muted-foreground hover:border-muted-foreground transition-colors'}
          aria-pressed={showFilters}
        >
          <Filter className="h-3.5 w-3.5" />
          Filtros
        </button>
      </div>

      {showFilters && (
        <div className="flex flex-wrap items-center gap-3 px-6 py-3 border-b border-border bg-card/50">
          <select className={selectCls} value={filtros.entidade} onChange={e => setFiltro('entidade', e.target.value)} aria-label="Entidade">
            <option value="">Todas as entidades</option>
            {Object.entries(ENTIDADES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select className={selectCls} value={filtros.acao} onChange={e => setFiltro('acao', e.target.value)} aria-label="Ação">
            <option value="">Todas as ações</option>
            {Object.entries(ACOES).map(([v, { label }]) => <option key={v} value={v}>{label}</option>)}
          </select>
          <select className={selectCls} value={filtros.idUsuario} onChange={e => setFiltro('idUsuario', e.target.value)} aria-label="Usuário">
            <option value="">Todos os usuários</option>
            {usuarios.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-muted-foreground">De</span>
            <DatePicker className="h-8 w-36" value={filtros.dataInicio} onChange={v => setFiltro('dataInicio', v)} />
            <span className="text-[12px] text-muted-foreground">até</span>
            <DatePicker className="h-8 w-36" value={filtros.dataFim} onChange={v => setFiltro('dataFim', v)} />
          </div>
          {temFiltro && (
            <button
              type="button"
              onClick={() => setFiltros({ entidade: '', acao: '', idUsuario: '', dataInicio: '', dataFim: '' })}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />Limpar
            </button>
          )}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto px-6 pb-4 mt-4">
        {erro && <p className="text-sm text-destructive mb-3">{erro}</p>}
        <table className="listing-table w-full table-fixed text-sm border-collapse" style={{ minWidth: '760px' }}>
          <colgroup>
            <col className="w-8" />
            <col className="w-[16%]" />
            <col className="w-[18%]" />
            <col className="w-[22%]" />
            <col />
            <col className="w-[16%]" />
          </colgroup>
          <thead>
            <tr className="bg-background sticky top-0 z-10" style={{ boxShadow: '0 3px 0 0 hsl(var(--border))' }}>
              {['', 'Data', 'Usuário', 'Ação', 'Registro', 'IP'].map((h, i) => (
                <th key={i} className="px-3 py-2.5 text-left text-xs font-medium text-muted-foreground whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array(6).fill(0).map((_, i) => <RowSkeleton key={i} />)
              : registros.length === 0
                ? (
                  <tr>
                    <td colSpan={6} className="text-center text-muted-foreground" style={{ paddingTop: '4rem' }}>
                      <ShieldCheck className="h-8 w-8 mx-auto mb-3 opacity-25" />
                      <p className="text-sm">Nenhum registro de auditoria</p>
                      {temFiltro && <p className="text-xs mt-1">Tente ajustar os filtros</p>}
                    </td>
                  </tr>
                )
                : registros.map(r => {
                  const acao = ACOES[r.acao] ?? { label: r.acao, variant: 'secondary' }
                  const expandido = aberto === r.id
                  return (
                    <Fragment key={r.id}>
                      <tr
                        onClick={() => setAberto(expandido ? null : r.id)}
                        className="border-b border-border hover:bg-accent/50 cursor-pointer transition-colors"
                        aria-expanded={expandido}
                      >
                        <td className="px-3 py-3 text-muted-foreground">
                          {expandido ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </td>
                        <td className="px-3 py-3 text-xs whitespace-nowrap">{formatDataHora(r.criadoEm)}</td>
                        <td className="px-3 py-3 truncate">{r.nomeUsuario ?? <span className="text-muted-foreground">—</span>}</td>
                        <td className="px-3 py-3"><Badge variant={acao.variant} className="whitespace-nowrap">{acao.label}</Badge></td>
                        <td className="px-3 py-3 truncate">
                          <span className="text-muted-foreground text-xs">
                            {ENTIDADES[r.entidade] ?? r.entidade}{r.idEntidade ? ` #${r.idEntidade}` : ''}
                          </span>
                          {r.resumo && <span className="ml-2">{r.resumo}</span>}
                        </td>
                        <td className="px-3 py-3 text-xs text-muted-foreground truncate">{r.ip ?? '—'}</td>
                      </tr>
                      {expandido && (
                        <tr className="border-b border-border bg-muted/30">
                          <td />
                          <td colSpan={5} className="px-3 py-3">
                            <DetalhesAuditoria detalhes={r.detalhes} />
                            {r.userAgent && <p className="text-[11px] text-muted-foreground mt-2 break-all">Navegador: {r.userAgent}</p>}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <Pagination page={page} totalPages={totalPages} total={total} onChange={setPage} />
      )}
    </div>
  )
}
