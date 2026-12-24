import { formatCurrency, formatQuantity } from '@/lib/utils'

/**
 * Tabela somente leitura de itens (produto / qtd. / unitário / subtotal)
 * com rodapé de totais. Itens no formato da API:
 * { id, descricao, unidade, quantidade, precoUnitario, subtotal, observacao }.
 */
export function TabelaItens({ itens, subtotal, desconto = 0, total }) {
  const temDesconto = Number(desconto) > 0

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b-2 border-border">
          <th className="text-left py-2 text-xs text-muted-foreground font-medium">Produto</th>
          <th className="text-center py-2 text-xs text-muted-foreground font-medium">Qtd.</th>
          <th className="text-right py-2 text-xs text-muted-foreground font-medium">Unit.</th>
          <th className="text-right py-2 text-xs text-muted-foreground font-medium">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        {itens?.map(item => (
          <tr key={item.id} className="border-b border-border">
            <td className="py-2.5 pr-3" style={{ wordBreak: 'break-word' }}>
              <p className="font-medium">{item.descricao}</p>
              {item.observacao && (
                <p className="text-xs text-muted-foreground mt-0.5">{item.observacao}</p>
              )}
            </td>
            <td className="py-2.5 text-center text-muted-foreground whitespace-nowrap">
              {formatQuantity(item.quantidade)} {item.unidade}
            </td>
            <td className="py-2.5 text-right text-muted-foreground tabular-nums whitespace-nowrap">{formatCurrency(item.precoUnitario)}</td>
            <td className="py-2.5 text-right font-medium tabular-nums whitespace-nowrap">{formatCurrency(item.subtotal)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={3} className={`pt-3 text-right text-sm text-muted-foreground ${!temDesconto ? 'pb-3' : ''}`}>
            Subtotal
          </td>
          <td className={`pt-3 text-right text-sm tabular-nums ${!temDesconto ? 'pb-3' : ''}`}>
            {formatCurrency(subtotal)}
          </td>
        </tr>
        {temDesconto && (
          <tr>
            <td colSpan={3} className="pb-3 text-right text-sm text-muted-foreground">Desconto</td>
            <td className="pb-3 text-right text-sm text-destructive tabular-nums">− {formatCurrency(desconto)}</td>
          </tr>
        )}
        <tr className="border-t border-border">
          <td colSpan={3} className="pt-2 text-right font-semibold">Total</td>
          <td className="pt-2 text-right font-semibold text-brand-600 text-base tabular-nums">{formatCurrency(total)}</td>
        </tr>
      </tfoot>
    </table>
  )
}
