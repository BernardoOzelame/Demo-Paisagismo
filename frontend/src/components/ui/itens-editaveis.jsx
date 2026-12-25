import { Package, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { formatCurrency, formatQuantity } from '@/lib/utils'

const GRADE = 'grid grid-cols-[1fr_110px_110px_120px_36px] gap-2 items-center'

/**
 * Lista editável de itens, compartilhada por Novo pedido e Novo orçamento.
 * Edita apenas quantidade e observação; o preço unitário é do catálogo.
 *
 * @param {Array}    itens       - { idProduto, nome, unidadeMedida, precoVenda, quantidade, observacao, controlaEstoque, estoqueDisp }
 * @param {function} onAtualizar - (idProduto, campo, valor)
 * @param {function} onRemover   - (idProduto)
 */
export function ItensEditaveis({
  itens,
  onAtualizar,
  onRemover,
  vazioTitulo = 'Nenhum produto adicionado',
  vazioDescricao = 'Use o campo acima para buscar',
}) {
  if (!itens?.length) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-muted-foreground border border-dashed rounded-lg bg-muted/10">
        <Package className="h-8 w-8 mb-2 opacity-30" />
        <p className="text-sm">{vazioTitulo}</p>
        <p className="text-xs mt-1">{vazioDescricao}</p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className={`${GRADE} px-3`}>
        <span className="text-[11px] text-muted-foreground font-medium">Produto</span>
        <span className="text-[11px] text-muted-foreground font-medium text-center">Qtd.</span>
        <span className="text-[11px] text-muted-foreground font-medium text-right">Preço unit.</span>
        <span className="text-[11px] text-muted-foreground font-medium text-right">Subtotal</span>
        <span />
      </div>

      {itens.map(item => {
        const qtd = Number(item.quantidade) || 0
        const subtotal = Math.round(item.precoVenda * qtd * 100) / 100
        // controlaEstoque vem do MySQL como 0/1: sem o Boolean, {0 && ...} desenharia um "0"
        const mostraSaldo = Boolean(item.controlaEstoque) && item.estoqueDisp != null
        const semSaldo = mostraSaldo && qtd > Number(item.estoqueDisp)
        return (
          <div key={item.idProduto} className="rounded-lg bg-secondary/50 overflow-hidden">
            <div className={`${GRADE} px-3 py-2.5`}>
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{item.nome}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {[item.codigo, item.unidadeMedida].filter(Boolean).join(' · ')}
                  {mostraSaldo && (
                    <span className={semSaldo ? 'text-amber-600' : ''}>
                      {' · '}Estoque: {formatQuantity(item.estoqueDisp)} {item.unidadeMedida}
                    </span>
                  )}
                </p>
              </div>

              <NumberInput
                value={item.quantidade}
                onValueChange={valor => onAtualizar(item.idProduto, 'quantidade', valor)}
                decimals={3}
                className={`text-center h-8 text-sm ${qtd <= 0 ? 'border-destructive' : ''}`}
              />

              <p className="text-sm text-right tabular-nums text-muted-foreground">{formatCurrency(item.precoVenda)}</p>
              <p className="text-sm text-right tabular-nums font-medium">{formatCurrency(subtotal)}</p>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-destructive"
                onClick={() => onRemover(item.idProduto)}
                title="Remover item"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="px-3 pb-2.5">
              <Input
                placeholder="Observação do item (opcional)"
                value={item.observacao ?? ''}
                maxLength={255}
                onChange={e => onAtualizar(item.idProduto, 'observacao', e.target.value)}
                className="h-7 text-xs bg-transparent border-transparent px-0 focus-visible:border-input focus-visible:px-2 transition-all"
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
