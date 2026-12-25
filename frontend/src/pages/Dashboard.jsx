import { useState, useEffect, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Plus, ShoppingCart, ArrowDownCircle, ArrowUpCircle, AlertTriangle, FolderKanban, FileText,
  ArrowRight, Sprout, Boxes, Wallet, UserPlus, Package, ClipboardList, RefreshCw,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn, formatCurrency, formatDate, formatNumber, formatQuantity, parseDataLocal } from '@/lib/utils'
import { statusPedidoConfig, statusPagamentoConfig } from '@/lib/pedidoStatus'
import api from '@/services/api'

// Tudo vem de GET /api/dashboard, agregado no servidor. Dinheiro chega em
// centavos inteiros; "hoje" é o do servidor (fuso da empresa), não o do
// navegador. Cada card traz o filtro que conta, e o link usa esse filtro:
// a lista aberta mostra exatamente o mesmo número.

const reais = centavos => formatCurrency((centavos ?? 0) / 100)

function linkFiltrado(caminho, filtro) {
  const qs = new URLSearchParams(filtro ?? {}).toString()
  return qs ? `${caminho}?${qs}` : caminho
}

/** Dias de calendário entre duas datas 'AAAA-MM-DD' (sem fuso). */
function diasEntre(de, ate) {
  const utc = s => {
    const [a, m, d] = String(s).slice(0, 10).split('-').map(Number)
    return Date.UTC(a, m - 1, d)
  }
  return Math.round((utc(ate) - utc(de)) / 86_400_000)
}

function saudacao() {
  const hora = new Date().getHours()
  if (hora < 12) return 'Bom dia'
  if (hora < 18) return 'Boa tarde'
  return 'Boa noite'
}

function dataPorExtenso(iso) {
  const data = parseDataLocal(iso)
  if (!data) return ''
  return data.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
}

// ─── KPI card ───────────────────────────────────────────────
function KpiCard({ icon: Icon, label, valor, detalhe, to, tom = 'brand' }) {
  const cores = {
    brand: 'bg-brand-50 text-brand-600',
    alerta: 'bg-amber-50 text-amber-600',
    perigo: 'bg-red-50 text-red-600',
  }
  return (
    <Link to={to} className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-xl">
      <Card className="p-5 h-full flex items-start justify-between gap-3 group-hover:border-brand-300 group-hover:shadow-sm transition-all">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground truncate">{label}</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums leading-none">{valor}</p>
          {detalhe && <p className="text-xs text-muted-foreground mt-1.5 truncate">{detalhe}</p>}
        </div>
        <div className={cn('h-9 w-9 rounded-lg flex items-center justify-center shrink-0', cores[tom])}>
          <Icon className="h-4 w-4" />
        </div>
      </Card>
    </Link>
  )
}

function KpiSkeleton() {
  return (
    <Card className="p-5 flex items-start justify-between">
      <div className="space-y-2 w-full">
        <div className="h-3 w-28 rounded bg-muted animate-pulse" />
        <div className="h-7 w-16 rounded bg-muted animate-pulse" />
        <div className="h-3 w-24 rounded bg-muted animate-pulse" />
      </div>
      <div className="h-9 w-9 rounded-lg bg-muted animate-pulse shrink-0" />
    </Card>
  )
}

// ─── Bloco de lista ─────────────────────────────────────────
function Bloco({ titulo, verTodos, className, children }) {
  return (
    <Card className={cn('p-0 overflow-hidden flex flex-col', className)}>
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <h2 className="text-sm font-semibold">{titulo}</h2>
        {verTodos && (
          <Link to={verTodos} className="text-xs text-brand-600 hover:text-brand-700 flex items-center gap-1">
            Ver todos <ArrowRight className="h-3 w-3" />
          </Link>
        )}
      </div>
      <div className="flex-1 flex flex-col">{children}</div>
    </Card>
  )
}

function ListaSkeleton() {
  return (
    <div className="p-5 space-y-3">
      {Array.from({ length: 5 }, (_, i) => <div key={i} className="h-10 rounded bg-muted animate-pulse" />)}
    </div>
  )
}

function Vazio({ icon: Icon, texto }) {
  return (
    <div className="text-center text-muted-foreground py-14 flex flex-col items-center justify-center">
      <Icon className="h-8 w-8 mb-3 opacity-25" />
      <p className="text-sm">{texto}</p>
    </div>
  )
}

function AtalhoRapido({ icon: Icon, label, to }) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-4 rounded-lg border border-border bg-background px-4 py-3 text-sm hover:border-brand-300 hover:bg-brand-50/50 transition-colors"
    >
      <div className="h-9 w-9 rounded-md bg-secondary flex items-center justify-center shrink-0 group-hover:bg-brand-200/50 transition-colors">
        <Icon className="h-4 w-4 text-muted-foreground group-hover:text-brand-600" />
      </div>
      <span className="group-hover:text-brand-600">{label}</span>
      <ArrowRight className="h-4 w-4 text-muted-foreground ml-auto shrink-0 group-hover:text-brand-600" />
    </Link>
  )
}

// ─── Página ─────────────────────────────────────────────────
export default function Dashboard() {
  const navigate = useNavigate()
  const [dados, setDados] = useState(null)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState(false)
  const nome = localStorage.getItem('nomeUsuario') || 'Usuário'

  const carregar = useCallback(async () => {
    setLoading(true)
    setErro(false)
    try {
      const { data } = await api.get('/dashboard')
      setDados(data)
    } catch {
      setErro(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { carregar() }, [carregar])

  const k = dados?.kpis
  const l = dados?.listas
  const hoje = dados?.hoje

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 border-b border-border" style={{ height: '79px' }}>
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
            <Sprout className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold leading-none">{saudacao()}, {nome}</h1>
            <p className="text-xs text-muted-foreground mt-1 capitalize">{hoje ? dataPorExtenso(hoje) : '\u00a0'}</p>
          </div>
        </div>
        <Button onClick={() => navigate('/pedidos/novo')}>
          <Plus className="h-4 w-4" />
          Novo pedido
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="px-6 py-6 space-y-6">
          {erro && !loading ? (
            <Card className="p-8 flex flex-col items-center text-center gap-3">
              <AlertTriangle className="h-8 w-8 text-red-500" />
              <div>
                <p className="text-sm font-medium">Não foi possível carregar o painel.</p>
                <p className="text-xs text-muted-foreground mt-1">Verifique a conexão e tente novamente.</p>
              </div>
              <Button variant="outline" onClick={carregar}>
                <RefreshCw className="h-4 w-4" />
                Tentar novamente
              </Button>
            </Card>
          ) : (
            <>
              {/* KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {loading || !k ? (
                  Array.from({ length: 6 }, (_, i) => <KpiSkeleton key={i} />)
                ) : (
                  <>
                    <KpiCard
                      icon={ShoppingCart}
                      label="Pedidos em aberto"
                      valor={formatNumber(k.pedidosEmAberto.quantidade)}
                      detalhe={reais(k.pedidosEmAberto.valorCentavos)}
                      to={linkFiltrado('/pedidos', k.pedidosEmAberto.filtro)}
                    />
                    <KpiCard
                      icon={ArrowDownCircle}
                      label="A receber: vencidas e próximos 7 dias"
                      valor={formatNumber(k.contasReceberAlerta.quantidade)}
                      detalhe={`${reais(k.contasReceberAlerta.valorCentavos)} em aberto${k.contasReceberAlerta.vencidas ? ` · ${formatNumber(k.contasReceberAlerta.vencidas)} vencida(s)` : ''}`}
                      to={linkFiltrado('/contas-receber', k.contasReceberAlerta.filtro)}
                      tom={k.contasReceberAlerta.vencidas ? 'perigo' : 'brand'}
                    />
                    <KpiCard
                      icon={ArrowUpCircle}
                      label="A pagar: vencidas e próximos 7 dias"
                      valor={formatNumber(k.contasPagarAlerta.quantidade)}
                      detalhe={`${reais(k.contasPagarAlerta.valorCentavos)}${k.contasPagarAlerta.vencidas ? ` · ${formatNumber(k.contasPagarAlerta.vencidas)} vencida(s)` : ''}`}
                      to={linkFiltrado('/contas-pagar', k.contasPagarAlerta.filtro)}
                      tom={k.contasPagarAlerta.vencidas ? 'perigo' : 'brand'}
                    />
                    <KpiCard
                      icon={AlertTriangle}
                      label="Produtos com estoque em atenção"
                      valor={formatNumber(k.estoqueAtencao.quantidade)}
                      detalhe={`${formatNumber(k.estoqueAtencao.zerados)} zerado(s) · ${formatNumber(k.estoqueAtencao.quantidade - k.estoqueAtencao.zerados)} abaixo do mínimo`}
                      to={linkFiltrado('/produtos', k.estoqueAtencao.filtro)}
                      tom={k.estoqueAtencao.quantidade ? 'alerta' : 'brand'}
                    />
                    <KpiCard
                      icon={FolderKanban}
                      label="Projetos em andamento"
                      valor={formatNumber(k.projetosEmAndamento.quantidade)}
                      to={linkFiltrado('/projetos', k.projetosEmAndamento.filtro)}
                    />
                    <KpiCard
                      icon={FileText}
                      label="Orçamentos aguardando resposta"
                      valor={formatNumber(k.orcamentosAguardando.quantidade)}
                      detalhe={reais(k.orcamentosAguardando.valorCentavos)}
                      to={linkFiltrado('/orcamentos', k.orcamentosAguardando.filtro)}
                    />
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Últimos pedidos */}
                <Bloco titulo="Últimos pedidos" verTodos="/pedidos" className="lg:col-span-2">
                  {loading || !l ? <ListaSkeleton /> : l.ultimosPedidos.length === 0 ? (
                    <Vazio icon={ShoppingCart} texto="Nenhum pedido cadastrado ainda" />
                  ) : (
                    <ul className="[&>li:last-child>a]:border-b-0">
                      {l.ultimosPedidos.map(p => {
                        const st = statusPedidoConfig(p.status)
                        const pg = statusPagamentoConfig(p.statusPagamento)
                        return (
                          <li key={p.id}>
                            <Link
                              to={`/pedidos/${p.id}`}
                              className="flex items-center justify-between gap-3 px-5 py-3 border-b border-border hover:bg-accent/50 transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium truncate">{p.clienteNome ?? '—'}</p>
                                <p className="text-xs text-muted-foreground truncate">#{p.id} · {formatDate(p.data)}</p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <Badge variant={st.variant}>{st.label}</Badge>
                                <Badge variant={pg.variant} className="hidden sm:inline-flex">{pg.label}</Badge>
                                <span className="text-sm font-medium tabular-nums text-right w-24">{reais(p.totalCentavos)}</span>
                              </div>
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </Bloco>

                {/* Estoque */}
                <Bloco
                  titulo="Atenção no estoque"
                  verTodos={k ? linkFiltrado('/produtos', k.estoqueAtencao.filtro) : '/produtos'}
                >
                  {loading || !l ? <ListaSkeleton /> : l.produtosAtencao.length === 0 ? (
                    <Vazio icon={Boxes} texto="Estoque sob controle" />
                  ) : (
                    <ul className="[&>li:last-child>a]:border-b-0">
                      {l.produtosAtencao.map(p => (
                        <li key={p.id}>
                          <Link
                            to={`/produtos/${p.id}`}
                            className="flex items-center justify-between gap-3 px-5 py-3 border-b border-border hover:bg-accent/50 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{p.nome}</p>
                              <p className="text-xs text-muted-foreground truncate">
                                {[p.produtoMasterNome && `Variação de ${p.produtoMasterNome}`, p.codigo,
                                  p.situacaoEstoque === 'critico' && `mín. ${formatQuantity(p.quantidadeMin)}`]
                                  .filter(Boolean).join(' · ') || '—'}
                              </p>
                            </div>
                            <Badge variant={p.situacaoEstoque === 'zerado' ? 'destructive' : 'warning'} className="shrink-0">
                              {formatQuantity(p.quantidade)} {p.unidadeMedida}
                            </Badge>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </Bloco>

                {/* Contas a receber em alerta */}
                <Bloco
                  titulo="Contas a receber em alerta"
                  verTodos={k ? linkFiltrado('/contas-receber', k.contasReceberAlerta.filtro) : '/contas-receber'}
                  className="lg:col-span-2"
                >
                  {loading || !l ? <ListaSkeleton /> : l.contasReceberAlerta.length === 0 ? (
                    <Vazio icon={Wallet} texto="Sem contas vencidas ou vencendo nos próximos 7 dias" />
                  ) : (
                    <ul className="[&>li:last-child>a]:border-b-0">
                      {l.contasReceberAlerta.map(c => {
                        const dias = diasEntre(hoje, c.dataVencimento)
                        const quando = dias < 0
                          ? `Venceu há ${-dias} dia${dias < -1 ? 's' : ''}`
                          : dias === 0 ? 'Vence hoje' : `Vence em ${dias} dia${dias > 1 ? 's' : ''}`
                        const parcial = c.saldoCentavos < c.valorCentavos
                        return (
                          <li key={c.id}>
                            <Link
                              to={`/contas-receber/${c.id}`}
                              className="flex items-center justify-between gap-3 px-5 py-3 border-b border-border hover:bg-accent/50 transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium truncate">{c.descricao}</p>
                                <p className={cn('text-xs truncate', dias < 0 ? 'text-red-600' : 'text-muted-foreground')}>
                                  {[c.clienteNome, quando].filter(Boolean).join(' · ')}
                                </p>
                              </div>
                              <div className="flex items-center gap-3 shrink-0">
                                <span className="text-xs text-muted-foreground tabular-nums hidden sm:inline">{formatDate(c.dataVencimento)}</span>
                                <Badge variant={dias < 0 ? 'destructive' : parcial ? 'warning' : 'secondary'}>
                                  {dias < 0 ? 'Atrasado' : parcial ? 'Parcial' : 'Pendente'}
                                </Badge>
                                <div className="text-right w-28">
                                  <p className="text-sm font-medium tabular-nums">{reais(c.saldoCentavos)}</p>
                                  {parcial && (
                                    <p className="text-[10px] text-muted-foreground tabular-nums">de {reais(c.valorCentavos)}</p>
                                  )}
                                </div>
                              </div>
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </Bloco>

                {/* Ações rápidas */}
                <Bloco titulo="Ações rápidas">
                  <div className="p-4 space-y-2">
                    <AtalhoRapido icon={UserPlus} label="Novo cliente" to="/clientes/novo" />
                    <AtalhoRapido icon={Package} label="Novo produto" to="/produtos/novo" />
                    <AtalhoRapido icon={FolderKanban} label="Novo projeto" to="/projetos/novo" />
                    <AtalhoRapido icon={ClipboardList} label="Novo orçamento" to="/orcamentos/novo" />
                  </div>
                </Bloco>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
