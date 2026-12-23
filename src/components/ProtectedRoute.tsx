import { Navigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { useCargos } from '@/hooks/useCargos'
import { podeEntrarNoPainel, temPoderTotal } from '@/lib/permissoesConteudo'
import { Loader2 } from 'lucide-react'

interface ProtectedRouteProps {
  children: React.ReactNode
  /** Rotas só de quem faz tudo no painel: admin (is_admin) ou presidente (cargo) */
  requireAdmin?: boolean
  /** Painel /admin: admin do painel ou quem tem cargo de área que edita conteúdo (PERM-05) */
  requirePainel?: boolean
}

export function ProtectedRoute({ children, requireAdmin = false, requirePainel = false }: ProtectedRouteProps) {
  const { user, loading, isAdmin } = useAuth()
  const { cargos, loading: carregandoCargos } = useCargos(requirePainel || requireAdmin ? user?.id : undefined)

  if (loading || ((requirePainel || requireAdmin) && user && !isAdmin && carregandoCargos)) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-cream">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-gold mx-auto mb-4" />
          <p className="text-navy-light">Carregando...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    // Redireciona para login mantendo info se é admin
    const redirectUrl = requireAdmin || requirePainel ? '/login?admin=true' : '/login'
    return <Navigate to={redirectUrl} replace />
  }

  // Só a tela: o banco e as funções conferem o mesmo
  if (requireAdmin && !temPoderTotal(isAdmin, cargos)) {
    return <Navigate to="/membros" replace />
  }

  // Só a tela: o banco recusa a gravação de quem não tem o cargo
  if (requirePainel && !podeEntrarNoPainel(isAdmin, cargos)) {
    return <Navigate to="/membros" replace />
  }

  return <>{children}</>
}
