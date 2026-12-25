import { NavLink, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Users, FolderKanban, ArrowUpCircle, Repeat, LogOut, Leaf, User, Tags, ArrowDownCircle, Package, Bell, FileText, ShoppingCart, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import SinoNotificacoes from './SinoNotificacoes'

const NAV = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/clientes', icon: Users, label: 'Clientes' },
  { to: '/projetos', icon: FolderKanban, label: 'Projetos' },
  { to: '/orcamentos', icon: FileText, label: 'Orçamentos' },
  { to: '/pedidos', icon: ShoppingCart, label: 'Pedidos' },
  { to: '/contas-pagar', icon: ArrowUpCircle, label: 'Contas a pagar', end: true },
  { to: '/contas-pagar/recorrencias', icon: Repeat, label: 'Recorrências' },
  { to: '/contas-receber', icon: ArrowDownCircle, label: 'Contas a receber' },
  { to: '/produtos', icon: Package, label: 'Produtos' },
  { to: '/categorias', icon: Tags, label: 'Categorias' },
  { to: '/usuarios', icon: User, label: 'Usuários' },
  { to: '/notificacoes', icon: Bell, label: 'Notificações' },
  { to: '/auditoria', icon: ShieldCheck, label: 'Auditoria' },
]

export default function Sidebar() {
  const navigate = useNavigate()

  function handleLogout() {
    localStorage.removeItem('token')
    localStorage.removeItem('nomeUsuario')
    navigate('/login')
  }

  return (
    <aside className="w-56 shrink-0 flex flex-col h-screen bg-card border-r border-border">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-4 py-5 border-b border-border" style={{ height: '79px' }}>
        <div className="h-7 w-7 rounded-lg bg-brand-600 flex items-center justify-center">
          <Leaf className="h-4 w-4 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-none truncate">Paisagismo Demo</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Gestão</p>
        </div>
        <SinoNotificacoes alinhamento="left" className="shrink-0 -mr-1" />
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
        {NAV.map((item, i) => {
          if (item.type === 'divider') return (
            <p key={i} className="px-3 pt-4 pb-1 text-[10px] font-semibold tracking-widest uppercase text-muted-foreground/60">
              {item.label}
            </p>
          )
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => cn('sidebar-link', isActive && 'active')}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          )
        })}
      </nav>

      {/* Logout */}
      <div className="px-2 py-2">
        <button
          onClick={handleLogout}
          className="sidebar-link w-full text-muted-foreground hover:text-destructive"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>Sair</span>
        </button>
      </div>
    </aside>
  )
}