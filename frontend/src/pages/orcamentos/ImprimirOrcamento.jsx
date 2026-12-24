import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Loader2, Printer, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatCurrency, formatDate, formatQuantity, formatTelefone } from '@/lib/utils'
import { formaLabel, formatCpfCnpj, formatEndereco } from '@/lib/pedidoStatus'
import { EMPRESA } from '@/lib/empresa'
import api from '@/services/api'

// Margens de página A4 e cores fiéis na impressão.
const ESTILO_IMPRESSAO = `
@page { size: A4; margin: 15mm; }
@media print {
  html, body, #root { height: auto !important; overflow: visible !important; background: #fff !important; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  tr { break-inside: avoid; }
}
`

function Campo({ rotulo, children }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-gray-500">{rotulo}</p>
      <p className="text-sm">{children || '—'}</p>
    </div>
  )
}

/**
 * Impressão do orçamento. Fica fora do AppLayout (sem menu lateral),
 * por isso tem seu próprio contêiner de rolagem: html/body usam overflow hidden.
 */
export default function ImprimirOrcamento() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [orcamento, setOrcamento] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get(`/orcamentos/${id}`)
      .then(({ data }) => setOrcamento(data))
      .catch(() => navigate('/orcamentos'))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!orcamento) return null

  const telefone = orcamento.clienteTelefone || orcamento.clienteWhatsapp
  const temDesconto = Number(orcamento.desconto) > 0
  const parcelas = Number(orcamento.numeroParcelas) || 1

  return (
    <div className="h-screen overflow-y-auto bg-muted/40 print:h-auto print:overflow-visible print:bg-white">
      <style>{ESTILO_IMPRESSAO}</style>

      <div data-print-hide className="sticky top-0 z-10 bg-background/90 backdrop-blur border-b border-border print:hidden">
        <div className="max-w-4xl mx-auto px-6 py-3 flex items-center justify-between">
          <Button variant="outline" onClick={() => navigate(`/orcamentos/${id}`)}>
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Voltar
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4 mr-1.5" />
            Imprimir
          </Button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto my-6 bg-white text-gray-900 shadow-sm border border-border rounded-lg p-10 print:m-0 print:p-0 print:shadow-none print:border-0 print:rounded-none print:max-w-none">
        {/* Cabeçalho da empresa */}
        <div className="flex items-start justify-between gap-6 border-b-2 border-gray-800 pb-4">
          <div>
            <h1 className="text-xl font-bold">{EMPRESA.nome}</h1>
            <p className="text-xs text-gray-600 mt-1">CNPJ {EMPRESA.cnpj}</p>
            <p className="text-xs text-gray-600">{EMPRESA.endereco}</p>
            <p className="text-xs text-gray-600">{EMPRESA.telefone} · {EMPRESA.email}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs uppercase tracking-widest text-gray-500">Orçamento</p>
            <p className="text-2xl font-bold font-mono">#{orcamento.id}</p>
            <p className="text-xs text-gray-600 mt-1">Emitido em {formatDate(orcamento.data)}</p>
            <p className="text-xs text-gray-600">
              Válido até {orcamento.validade ? formatDate(orcamento.validade) : 'indeterminado'}
            </p>
          </div>
        </div>

        {/* Cliente */}
        <div className="mt-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-2">Cliente</p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-2">
            <Campo rotulo="Nome">{orcamento.clienteNome}</Campo>
            <Campo rotulo="CPF/CNPJ">{formatCpfCnpj(orcamento.clienteCpfCnpj)}</Campo>
            <Campo rotulo="Telefone">{formatTelefone(telefone)}</Campo>
            <Campo rotulo="E-mail">{orcamento.clienteEmail}</Campo>
            <div className="col-span-2">
              <Campo rotulo="Endereço">{formatEndereco(orcamento.clienteEndereco)}</Campo>
            </div>
          </div>
        </div>

        {/* Itens */}
        <table className="w-full text-sm border-collapse mt-8">
          <colgroup>
            <col style={{ width: '46%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '20%' }} />
          </colgroup>
          <thead>
            <tr className="border-b-2 border-gray-800 text-left">
              <th className="py-2 pr-3">Produto</th>
              <th className="py-2 pr-3 text-center">Qtd.</th>
              <th className="py-2 pr-3 text-right">Unitário</th>
              <th className="py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {orcamento.itens.map(item => (
              <tr key={item.id} className="border-b border-gray-200">
                <td className="py-2.5 pr-3 align-top">
                  <div className="font-medium">{item.descricao}</div>
                  {item.observacao && <div className="text-xs text-gray-500 mt-0.5">{item.observacao}</div>}
                </td>
                <td className="py-2.5 pr-3 text-center align-top whitespace-nowrap">{formatQuantity(item.quantidade)} {item.unidade}</td>
                <td className="py-2.5 pr-3 text-right align-top tabular-nums whitespace-nowrap">{formatCurrency(item.precoUnitario)}</td>
                <td className="py-2.5 text-right align-top tabular-nums font-medium whitespace-nowrap">{formatCurrency(item.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totais */}
        <div className="flex justify-end mt-4">
          <div className="w-64 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-gray-600">Subtotal</span>
              <span className="tabular-nums">{formatCurrency(orcamento.subtotal)}</span>
            </div>
            {temDesconto && (
              <div className="flex justify-between">
                <span className="text-gray-600">
                  Desconto{orcamento.descontoTipo === 'percentual' ? ` (${Number(orcamento.descontoValor).toLocaleString('pt-BR')}%)` : ''}
                </span>
                <span className="tabular-nums">− {formatCurrency(orcamento.desconto)}</span>
              </div>
            )}
            <div className="flex justify-between border-t-2 border-gray-800 pt-1.5 text-base font-bold">
              <span>Total</span>
              <span className="tabular-nums">{formatCurrency(orcamento.total)}</span>
            </div>
          </div>
        </div>

        {/* Condição de pagamento */}
        <div className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-1">Condição de pagamento</p>
          <p className="text-sm">
            {orcamento.formaPagamento
              ? `${formaLabel(orcamento.formaPagamento)} · ${parcelas > 1 ? `${parcelas} parcelas` : 'à vista'}`
              : 'A combinar'}
          </p>
        </div>

        {orcamento.observacao && (
          <div className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-1">Observações</p>
            <p className="text-sm whitespace-pre-wrap">{orcamento.observacao}</p>
          </div>
        )}

        <p className="mt-10 text-[11px] text-gray-500">
          Valores sujeitos à confirmação de disponibilidade de estoque no momento do pedido.
        </p>
      </div>
    </div>
  )
}
