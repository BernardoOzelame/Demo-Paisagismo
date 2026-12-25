import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { ToastProvider } from '@/components/ui/toast'
import AppLayout from '@/components/layout/AppLayout'
import Login from '@/pages/Login'
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const Clientes = lazy(() => import('@/pages/clientes/Clientes'))
const NovoCliente = lazy(() => import('@/pages/clientes/NovoCliente'))
const DetalheCliente = lazy(() => import('@/pages/clientes/DetalheCliente'))
const Projetos = lazy(() => import('@/pages/projetos/Projetos'))
const NovoProjeto = lazy(() => import('@/pages/projetos/NovoProjeto'))
const DetalheProjeto = lazy(() => import('@/pages/projetos/DetalheProjeto'))
const ContasPagar = lazy(() => import('@/pages/financeiro/ContasPagar'))
const DetalheContaPagar = lazy(() => import('@/pages/financeiro/DetalheContaPagar'))
const NovaContaPagar = lazy(() => import('@/pages/financeiro/NovaContaPagar'))
const ContasPagarRecorrencias = lazy(() => import('@/pages/financeiro/ContasPagarRecorrencias'))
const ContasReceber = lazy(() => import('@/pages/financeiro/ContasReceber'))
const NovaContaReceber = lazy(() => import('@/pages/financeiro/NovaContaReceber'))
const DetalheContaReceber = lazy(() => import('@/pages/financeiro/DetalheContaReceber'))
const Produtos = lazy(() => import('@/pages/produtos/Produtos'))
const NovoProduto = lazy(() => import('@/pages/produtos/NovoProduto'))
const DetalheProduto = lazy(() => import('@/pages/produtos/DetalheProduto'))
const Categorias = lazy(() => import('@/pages/categorias/Categorias'))
const NovaCategoria = lazy(() => import('@/pages/categorias/NovaCategoria'))
const DetalheCategoria = lazy(() => import('@/pages/categorias/DetalheCategoria'))
const Usuarios = lazy(() => import('@/pages/usuarios/Usuarios'))
const NovoUsuario = lazy(() => import('@/pages/usuarios/NovoUsuario'))
const DetalheUsuario = lazy(() => import('@/pages/usuarios/DetalheUsuario'))
const Notificacoes = lazy(() => import('@/pages/notificacoes/Notificacoes'))
const Orcamentos = lazy(() => import('@/pages/orcamentos/Orcamentos'))
const NovoOrcamento = lazy(() => import('@/pages/orcamentos/NovoOrcamento'))
const DetalheOrcamento = lazy(() => import('@/pages/orcamentos/DetalheOrcamento'))
const ImprimirOrcamento = lazy(() => import('@/pages/orcamentos/ImprimirOrcamento'))
const Pedidos = lazy(() => import('@/pages/pedidos/Pedidos'))
const NovoPedido = lazy(() => import('@/pages/pedidos/NovoPedido'))
const DetalhePedido = lazy(() => import('@/pages/pedidos/DetalhePedido'))
const ImprimirPedido = lazy(() => import('@/pages/pedidos/ImprimirPedido'))
const Auditoria = lazy(() => import('@/pages/auditoria/Auditoria'))

// Cada página vira um chunk separado, carregado na primeira visita.
function Carregando() {
  return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  )
}

function RotaProtegida({ children }) {
  const token = localStorage.getItem('token')
  return token ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <Suspense fallback={<Carregando />}>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route
            path="/"
            element={
              <RotaProtegida>
                <AppLayout />
              </RotaProtegida>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="clientes" element={<Clientes />} />
            <Route path="clientes/novo" element={<NovoCliente />} />
            <Route path="clientes/:id" element={<DetalheCliente />} />
            <Route path="clientes/:id/editar" element={<NovoCliente />} />
            <Route path="projetos" element={<Projetos />} />
            <Route path="projetos/novo" element={<NovoProjeto />} />
            <Route path="projetos/:id" element={<DetalheProjeto />} />
            <Route path="projetos/:id/editar" element={<NovoProjeto />} />
            <Route path="orcamentos" element={<Orcamentos />} />
            <Route path="orcamentos/novo" element={<NovoOrcamento />} />
            <Route path="orcamentos/:id" element={<DetalheOrcamento />} />
            <Route path="orcamentos/:id/editar" element={<NovoOrcamento />} />
            <Route path="pedidos" element={<Pedidos />} />
            <Route path="pedidos/novo" element={<NovoPedido />} />
            <Route path="pedidos/:id" element={<DetalhePedido />} />
            <Route path="contas-pagar" element={<ContasPagar />} />
            <Route path="contas-pagar/novo" element={<NovaContaPagar />} />
            <Route path="contas-pagar/recorrencias" element={<ContasPagarRecorrencias />} />
            <Route path="contas-pagar/:id" element={<DetalheContaPagar />} />
            <Route path="contas-pagar/:id/editar" element={<NovaContaPagar />} />
            <Route path="contas-receber" element={<ContasReceber />} />
            <Route path="contas-receber/novo" element={<NovaContaReceber />} />
            <Route path="contas-receber/:id" element={<DetalheContaReceber />} />
            <Route path="contas-receber/:id/editar" element={<NovaContaReceber />} />
            <Route path="produtos" element={<Produtos />} />
            <Route path="produtos/novo" element={<NovoProduto />} />
            <Route path="produtos/:id" element={<DetalheProduto />} />
            <Route path="produtos/:id/editar" element={<NovoProduto />} />
            <Route path="categorias" element={<Categorias />} />
            <Route path="categorias/novo" element={<NovaCategoria />} />
            <Route path="categorias/:id" element={<DetalheCategoria />} />
            <Route path="categorias/:id/editar" element={<NovaCategoria />} />
            <Route path="usuarios" element={<Usuarios />} />
            <Route path="usuarios/novo" element={<NovoUsuario />} />
            <Route path="usuarios/:id" element={<DetalheUsuario />} />
            <Route path="usuarios/:id/editar" element={<NovoUsuario />} />
            <Route path="notificacoes" element={<Notificacoes />} />
            <Route path="auditoria" element={<Auditoria />} />
          </Route>

          {/* Impressões ficam fora do AppLayout (sem sidebar), mas exigem login */}
          <Route path="/orcamentos/:id/imprimir" element={<RotaProtegida><ImprimirOrcamento /></RotaProtegida>} />
          <Route path="/pedidos/:id/imprimir" element={<RotaProtegida><ImprimirPedido /></RotaProtegida>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </ToastProvider>
    </BrowserRouter>
  )
}
