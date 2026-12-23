import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { ordenarTurmas, type Turma } from '@/lib/turmas'
import type { Database } from '@/types/database'

export type Vinculo = Database['public']['Tables']['turma_membros']['Row']
export type AcessoExtra = Database['public']['Tables']['acessos_extras']['Row']

/** Todas as turmas (todo logado lê), da mais nova para a mais antiga. */
export function useTurmas() {
  const [estado, setEstado] = useState<{ turmas: Turma[]; loading: boolean; error: string | null }>({
    turmas: [],
    loading: true,
    error: null,
  })
  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('turmas').select('*')
    if (error) console.error('[TURMAS] Erro ao buscar turmas:', error)
    setEstado({ turmas: ordenarTurmas(data ?? []), loading: false, error: error?.message ?? null })
  }, [])
  useEffect(() => {
    void carregar()
  }, [carregar])
  return { ...estado, refetch: carregar }
}

/** Vínculos da pessoa logada (as turmas dela). */
export function useMinhasTurmas(userId: string | undefined) {
  const [estado, setEstado] = useState<{ userId?: string; ids: string[] }>({ ids: [] })
  useEffect(() => {
    if (!userId) return
    let cancelado = false
    supabase
      .from('turma_membros')
      .select('turma_id')
      .eq('pessoa_id', userId)
      .eq('situacao', 'ativo')
      .then(({ data, error }) => {
        if (error) console.warn('[TURMAS] Vínculos indisponíveis:', error.message)
        if (!cancelado) setEstado({ userId, ids: (data ?? []).map((v) => v.turma_id) })
      })
    return () => {
      cancelado = true
    }
  }, [userId])
  const atual = Boolean(userId) && estado.userId === userId
  return { ids: atual ? estado.ids : [], loading: !atual }
}

/** Interruptor do filtro por turma. */
export function useFiltroAtivo() {
  const [estado, setEstado] = useState<{ ativo: boolean | null; erro: string | null }>({ ativo: null, erro: null })
  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('acesso_config').select('filtro_ativo').maybeSingle()
    if (error) console.warn('[TURMAS] Interruptor indisponível:', error.message)
    setEstado({ ativo: data ? data.filtro_ativo : null, erro: error?.message ?? null })
  }, [])
  useEffect(() => {
    void carregar()
  }, [carregar])
  const alterar = async (ativo: boolean) => {
    const { error } = await supabase.from('acesso_config').update({ filtro_ativo: ativo }).eq('id', true)
    if (!error) await carregar()
    return error
  }
  return { ...estado, alterar }
}

export interface PessoaResumo {
  id: string
  nome: string
  usuario: string
}

/** Contas (nome e usuário). Quem tem cargo lê todas; sem o filtro ligado, todo logado lê. */
export function usePessoas() {
  const [estado, setEstado] = useState<{ pessoas: PessoaResumo[]; loading: boolean }>({ pessoas: [], loading: true })
  useEffect(() => {
    let cancelado = false
    supabase
      .from('profiles')
      .select('id, full_name, username')
      .order('full_name')
      .then(({ data, error }) => {
        if (error) console.error('[TURMAS] Erro ao buscar contas:', error)
        if (!cancelado)
          setEstado({
            pessoas: (data ?? []).map((p) => ({ id: p.id, nome: p.full_name || p.username, usuario: p.username })),
            loading: false,
          })
      })
    return () => {
      cancelado = true
    }
  }, [])
  return estado
}

/** Vínculos de uma turma. */
export function useVinculos(turmaId: string | undefined) {
  const [estado, setEstado] = useState<{ vinculos: Vinculo[]; loading: boolean; error: string | null }>({
    vinculos: [],
    loading: false,
    error: null,
  })
  const carregar = useCallback(async () => {
    if (!turmaId) return
    setEstado((e) => ({ ...e, loading: true }))
    const { data, error } = await supabase.from('turma_membros').select('*').eq('turma_id', turmaId)
    if (error) console.error('[TURMAS] Erro ao buscar vínculos:', error)
    setEstado({ vinculos: data ?? [], loading: false, error: error?.message ?? null })
  }, [turmaId])
  useEffect(() => {
    void carregar()
  }, [carregar])
  return { ...estado, refetch: carregar }
}

/** Acessos extras (quem concede lê todos). */
export function useAcessosExtras(ativo: boolean) {
  const [estado, setEstado] = useState<{ acessos: AcessoExtra[]; loading: boolean; error: string | null }>({
    acessos: [],
    loading: ativo,
    error: null,
  })
  const carregar = useCallback(async () => {
    if (!ativo) return
    const { data, error } = await supabase.from('acessos_extras').select('*').order('concedido_em', { ascending: false })
    if (error) console.error('[TURMAS] Erro ao buscar acessos extras:', error)
    setEstado({ acessos: data ?? [], loading: false, error: error?.message ?? null })
  }, [ativo])
  useEffect(() => {
    void carregar()
  }, [carregar])
  return { ...estado, refetch: carregar }
}
