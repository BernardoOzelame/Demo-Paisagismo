import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { ToastProvider } from '@/components/ui/toast'
import AppLayout from '@/components/layout/AppLayout'
import Login from '@/pages/Login'
const Clientes = lazy(() => import('@/pages/clientes/Clientes'))
const NovoCliente = lazy(() => import('@/pages/clientes/NovoCliente'))
const DetalheCliente = lazy(() => import('@/pages/clientes/DetalheCliente'))
const ContasPagar = lazy(() => import('@/pages/financeiro/ContasPagar'))
const DetalheContaPagar = lazy(() => import('@/pages/financeiro/DetalheContaPagar'))
const NovaContaPagar = lazy(() => import('@/pages/financeiro/NovaContaPagar'))
const ContasPagarRecorrencias = lazy(() => import('@/pages/financeiro/ContasPagarRecorrencias'))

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
            <Route index element={<Navigate to="/contas-pagar" replace />} />
            <Route path="clientes" element={<Clientes />} />
            <Route path="clientes/novo" element={<NovoCliente />} />
            <Route path="clientes/:id" element={<DetalheCliente />} />
            <Route path="clientes/:id/editar" element={<NovoCliente />} />
            <Route path="contas-pagar" element={<ContasPagar />} />
            <Route path="contas-pagar/novo" element={<NovaContaPagar />} />
            <Route path="contas-pagar/recorrencias" element={<ContasPagarRecorrencias />} />
            <Route path="contas-pagar/:id" element={<DetalheContaPagar />} />
            <Route path="contas-pagar/:id/editar" element={<NovaContaPagar />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </ToastProvider>
    </BrowserRouter>
  )
}
