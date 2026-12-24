import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ChevronLeft, Pencil, FolderTree, Loader2,
  ArrowRight, Package,
  ClipboardList,
  Info,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/components/ui/toast'
import { formatCurrency, formatDate, formatNumber, formatQuantity } from '@/lib/utils'
import api from '@/services/api'

const STATUS_CFG = {
  ativo: { label: 'Ativa', variant: 'default', color: 'text-brand-600' },
  inativo: { label: 'Inativa', variant: 'destructive', color: 'text-muted-foreground' },
}

export default function DetalheCategoria() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()

  const [categoria, setCategoria] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get(`/categorias/${id}`)
      .then(({ data }) => setCategoria(data))
      .catch(() => {
        toast({ title: 'Categoria não encontrada.', variant: 'destructive' })
        navigate('/categorias')
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!categoria) return null

  const cfg = STATUS_CFG[categoria.status] ?? STATUS_CFG.inativo

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between px-6 h-14" style={{ height: '78px' }}>
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="ghost" size="icon" onClick={() => navigate('/categorias')}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold leading-none truncate">{categoria.nome}</h1>
              <p className="text-xs text-muted-foreground mt-1">Categoria #{categoria.id}</p>
            </div>
            <Badge variant={cfg.variant}>{cfg.label}</Badge>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate(`/categorias/${id}/editar`)}>
              <Pencil className="h-4 w-4 mr-1.5" />
              Editar
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 space-y-5">
        <div className="grid grid-cols-3 gap-5">
          <div className="col-span-2 space-y-5">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-brand-600" />
                  Informações
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Nome</p>
                  <p className="font-medium">{categoria.nome}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Categoria pai</p>
                  <p className="font-medium">{categoria.categoriaPaiNome ?? '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Atualizada em</p>
                  <p className="font-medium">{formatDate(categoria.updated_at)}</p>
                </div>
              </CardContent>
            </Card>

            {categoria.subcategorias?.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FolderTree className="h-4 w-4 text-brand-600" />
                    Subcategorias
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b-2 border-border">
                        <th className="text-left py-2 text-xs font-medium text-muted-foreground">Nome</th>
                        <th className="text-left py-2 text-xs font-medium text-muted-foreground">Produtos</th>
                        <th className="text-left py-2 text-xs font-medium text-muted-foreground">Criada em</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {categoria.subcategorias.map(sub => (
                        <tr key={sub.id} className="border-b border-border last:border-0 hover:bg-accent/40 cursor-pointer" onClick={() => navigate(`/categorias/${sub.id}`)}>
                          <td className="py-2.5 font-medium">{sub.nome}</td>
                          <td className="py-2.5 text-muted-foreground">{formatNumber(sub.produtosCount ?? 0)}</td>
                          <td className="py-2.5 text-muted-foreground">{formatDate(sub.created_at)}</td>
                          <td className="py-2.5 text-right px-2 text-muted-foreground"><ArrowRight className="h-4 w-4 inline" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}

            {categoria.produtos?.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-brand-600" />
                    Produtos vinculados
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b-2 border-border">
                        <th className="text-left py-2 text-xs font-medium text-muted-foreground">Produto</th>
                        <th className="text-right py-2 text-xs font-medium text-muted-foreground">Estoque</th>
                        <th className="text-right py-2 text-xs font-medium text-muted-foreground">Venda</th>
                        <th className="text-left py-2 pl-8 text-xs font-medium text-muted-foreground">Status</th>
                        <th className="w-8" />
                      </tr>
                    </thead>
                    <tbody>
                      {categoria.produtos.map(produto => (
                        <tr key={produto.id} className="border-b border-border last:border-0 hover:bg-accent/40 cursor-pointer" onClick={() => navigate(`/produtos/${produto.id}`)}>
                          <td className="py-2.5">
                            <p className="font-medium">{produto.nome}</p>
                            {produto.codigo && <p className="text-xs text-muted-foreground font-mono">{produto.codigo}</p>}
                          </td>
                          <td className="py-2.5 text-right text-muted-foreground tabular-nums whitespace-nowrap">
                            {produto.quantidade != null
                              ? <>{formatQuantity(produto.quantidade)} <span className="text-xs">{produto.unidadeMedida}</span></>
                              : '—'}
                          </td>
                          <td className="py-2.5 text-right font-medium tabular-nums whitespace-nowrap">
                            {formatCurrency(produto.precoVenda)}
                          </td>
                          <td className="py-2.5 pl-8">
                            <Badge variant={produto.status === 'ativo' ? 'default' : 'destructive'}>
                              {produto.status === 'ativo' ? 'Ativo' : 'Inativo'}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right px-2 text-muted-foreground"><ArrowRight className="h-4 w-4 inline" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}
          </div>

          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Info className="h-4 w-4 text-brand-600" />
                  Resumo
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subcategorias</span>
                  <span className="font-medium">{formatNumber(categoria.subcategoriasCount ?? 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Produtos</span>
                  <span className="font-medium">{formatNumber(categoria.produtosCount ?? 0)}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}