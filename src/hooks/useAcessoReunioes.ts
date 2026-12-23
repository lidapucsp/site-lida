import { useAuth } from '@/hooks/useAuth'
import { useCargos } from '@/hooks/useCargos'
import { podeApagarReunioes, podeEditarReunioes, podeVerReunioes } from '@/lib/reunioes'

/** O que a pessoa logada pode fazer com as reuniões internas (só para a tela; o banco confere de novo). */
export function useAcessoReunioes() {
  const { user, profile } = useAuth()
  const { cargos, loading } = useCargos(user?.id)
  const admin = profile?.is_admin ?? false
  return {
    loading,
    pode: { ver: podeVerReunioes(admin, cargos), editar: podeEditarReunioes(admin, cargos), apagar: podeApagarReunioes(admin, cargos) },
  }
}
