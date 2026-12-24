import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Loader2, Printer, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatCurrency, formatDate, formatQuantity, formatTelefone } from '@/lib/utils'
import {
  statusPedidoConfig, statusParcelaConfig, formaLabel, formatCpfCnpj, formatEndereco,
} from '@/lib/pedidoStatus'
import { EMPRESA } from '@/lib/empresa'
import api from '@/services/api'

// Página fora do AppLayout: html/body têm overflow hidden, então a rolagem
// fica num contêiner próprio, liberado na impressão.
export default function ImprimirPedido() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [pedido, setPedido] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get(`/pedidos/${id}`)
      .then(({ data }) => setPedido(data))
      .catch(() => navigate('/pedidos'))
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

  if (!pedido) return null

  const sts = statusPedidoConfig(pedido.status)
  const parcelas = pedido.parcelas ?? []
  const endereco = formatEndereco(pedido.clienteEndereco)
  const telefone = [pedido.clienteTelefone, pedido.clienteWhatsapp].filter(Boolean).map(formatTelefone).join(' / ')
  const condicao = parcelas.length <= 1 ? 'À vista' : `Parcelado em ${parcelas.length}x`

  return (
    <div className="h-screen overflow-y-auto bg-muted/40 print:h-auto print:overflow-visible print:bg-white">
      <style>{`
        @page { size: A4; margin: 14mm; }
        @media print {
          html, body, #root { height: auto !important; overflow: visible !important; }
          body { background: #fff; }
          .folha { box-shadow: none !important; border: none !important; padding: 0 !important; max-width: none !important; }
          tr { break-inside: avoid; }
        }
      `}</style>

      <div data-print-hide className="max-w-4xl mx-auto px-6 py-5 flex items-center justify-between print:hidden">
        <Button variant="outline" onClick={() => navigate(`/pedidos/${id}`)}>
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Voltar
        </Button>
        <Button onClick={() => window.print()}>
          <Printer className="h-4 w-4 mr-1.5" />
          Imprimir
        </Button>
      </div>

      <div className="folha max-w-4xl mx-auto mb-10 bg-white border border-border rounded-lg shadow-sm px-10 py-8 text-sm text-neutral-900">
        {/* Cabeçalho da empresa */}
        <div className="flex items-start justify-between gap-6 border-b-2 border-neutral-800 pb-4">
          <div>
            <p className="text-xl font-semibold">{EMPRESA.nome}</p>
            <p className="text-xs text-neutral-600 mt-1">CNPJ {EMPRESA.cnpj}</p>
            <p className="text-xs text-neutral-600">{EMPRESA.endereco}</p>
            <p className="text-xs text-neutral-600">{EMPRESA.telefone} · {EMPRESA.email}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs uppercase tracking-widest text-neutral-500">Pedido</p>
            <p className="text-2xl font-semibold">#{pedido.id}</p>
            <p className="text-xs text-neutral-600 mt-1">Data: {formatDate(pedido.data)}</p>
            <p className="text-xs text-neutral-600">Situação: {sts.label}</p>
            {pedido.idOrcamento && <p className="text-xs text-neutral-600">Orçamento de origem: #{pedido.idOrcamento}</p>}
          </div>
        </div>

        {/* Cliente */}
        <div className="mt-5">
          <p className="text-[11px] uppercase tracking-widest text-neutral-500 mb-1.5">Cliente</p>
          <p className="font-semibold">{pedido.clienteNome}</p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-0.5 mt-1 text-xs text-neutral-700">
            {pedido.clienteCpfCnpj && <p>CPF/CNPJ: {formatCpfCnpj(pedido.clienteCpfCnpj)}</p>}
            {telefone && <p>Telefone: {telefone}</p>}
            {pedido.clienteEmail && <p>E-mail: {pedido.clienteEmail}</p>}
            {endereco && <p className="col-span-2">Endereço: {endereco}</p>}
          </div>
        </div>

        {/* Itens */}
        <table className="w-full border-collapse mt-6">
          <thead>
            <tr className="border-b-2 border-neutral-300 text-left text-xs text-neutral-600">
              <th className="py-2 pr-3 w-8">#</th>
              <th className="py-2 pr-3">Produto</th>
              <th className="py-2 pr-3 text-right">Qtd.</th>
              <th className="py-2 pr-3 text-right">Unitário</th>
              <th className="py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {pedido.itens.map((item, i) => (
              <tr key={item.id} className="border-b border-neutral-200 align-top">
                <td className="py-2 pr-3 text-neutral-500">{i + 1}</td>
                <td className="py-2 pr-3">
                  <p className="font-medium">{item.descricao}</p>
                  {item.observacao && <p className="text-xs text-neutral-500 mt-0.5">{item.observacao}</p>}
                </td>
                <td className="py-2 pr-3 text-right whitespace-nowrap">{formatQuantity(item.quantidade)} {item.unidade}</td>
                <td className="py-2 pr-3 text-right whitespace-nowrap tabular-nums">{formatCurrency(item.precoUnitario)}</td>
                <td className="py-2 text-right whitespace-nowrap tabular-nums font-medium">{formatCurrency(item.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totais */}
        <div className="flex justify-end mt-3">
          <div className="w-64 space-y-1">
            <div className="flex justify-between">
              <span className="text-neutral-600">Subtotal</span>
              <span className="tabular-nums">{formatCurrency(pedido.subtotal)}</span>
            </div>
            {pedido.desconto > 0 && (
              <div className="flex justify-between">
                <span className="text-neutral-600">
                  Desconto{pedido.descontoTipo === 'percentual' ? ` (${Number(pedido.descontoValor).toLocaleString('pt-BR')}%)` : ''}
                </span>
                <span className="tabular-nums">− {formatCurrency(pedido.desconto)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-neutral-800 pt-1.5 text-base font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{formatCurrency(pedido.total)}</span>
            </div>
          </div>
        </div>

        {/* Pagamento */}
        <div className="mt-8">
          <p className="text-[11px] uppercase tracking-widest text-neutral-500 mb-1.5">Condição de pagamento</p>
          <p className="mb-2">{condicao} · {formaLabel(pedido.formaPagamento)}</p>
          {parcelas.length > 0 && (
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b-2 border-neutral-300 text-left text-xs text-neutral-600">
                  <th className="py-1.5 pr-3">Parcela</th>
                  <th className="py-1.5 pr-3">Vencimento</th>
                  <th className="py-1.5 pr-3">Status</th>
                  <th className="py-1.5 text-right">Valor</th>
                </tr>
              </thead>
              <tbody>
                {parcelas.map((p, i) => (
                  <tr key={p.id} className="border-b border-neutral-200">
                    <td className="py-1.5 pr-3">{i + 1}/{parcelas.length}</td>
                    <td className="py-1.5 pr-3">{formatDate(p.dataVencimento)}</td>
                    <td className="py-1.5 pr-3">
                      {statusParcelaConfig(p.status).label}
                      {p.dataRecebimento ? ` em ${formatDate(p.dataRecebimento)}` : ''}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{formatCurrency(p.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {pedido.observacao && (
          <div className="mt-8">
            <p className="text-[11px] uppercase tracking-widest text-neutral-500 mb-1.5">Observações</p>
            <p className="whitespace-pre-wrap">{pedido.observacao}</p>
          </div>
        )}

        <div className="mt-16 grid grid-cols-2 gap-10 text-xs text-neutral-600 text-center">
          <div className="border-t border-neutral-400 pt-1.5">{EMPRESA.nome}</div>
          <div className="border-t border-neutral-400 pt-1.5">{pedido.clienteNome}</div>
        </div>
      </div>
    </div>
  )
}
