import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Cargo } from '@/lib/quadro'

/** Cargos da própria pessoa no sistema novo. Sem nenhum = membro. */
export function useCargos(userId: string | undefined) {
  const [estado, setEstado] = useState<{ userId?: string; cargos: Cargo[]; error: string | null }>({
    cargos: [],
    error: null,
  })

  useEffect(() => {
    if (!userId) return
    let cancelado = false
    supabase
      .from('pessoas_cargos')
      .select('*')
      .eq('pessoa_id', userId)
      .then(({ data, error }) => {
        if (error) console.error('[CARGOS] Erro ao buscar cargos:', error)
        if (!cancelado) setEstado({ userId, cargos: data ?? [], error: error?.message ?? null })
      })
    return () => {
      cancelado = true
    }
  }, [userId])

  const atual = Boolean(userId) && estado.userId === userId
  return { cargos: atual ? estado.cargos : [], error: atual ? estado.error : null, loading: !atual }
}
