import { useMemo, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useCargos } from '@/hooks/useCargos'
import { useTurmas } from '@/hooks/useTurmas'
import { TODAS, filtrarPorTurma, filtroInicial, turmaAtual, turmasDoFiltro, veTodasAsTurmas } from '@/lib/turmas'

/**
 * Filtro de turma das telas de aulas e materiais (HIST-03).
 * Quem tem cargo vê todas as turmas e abre na atual (a mais nova); o membro vê só as dele e abre em "todas".
 * Quem decide o que cada um recebe é o banco (RLS); o filtro só organiza o que chegou.
 */
export function useFiltroTurma<T extends { turma_id?: string | null }>(itens: T[]) {
  const { user, profile } = useAuth()
  const { cargos, loading: carregandoCargos } = useCargos(user?.id)
  const { turmas } = useTurmas()
  const [escolhido, setEscolhido] = useState<string>()

  const todas = veTodasAsTurmas(profile?.is_admin ?? false, cargos)
  const atual = turmaAtual(turmas)
  const filtro = escolhido ?? (carregandoCargos ? TODAS : filtroInicial(todas, atual))
  const ids = useMemo(() => new Set(itens.map((i) => i.turma_id).filter((id): id is string => Boolean(id))), [itens])
  const opcoes = turmasDoFiltro(turmas, todas, ids)
  const visiveis = filtrarPorTurma(itens, filtro)
  // sem turma nenhuma (migration não aplicada, ou tudo geral) não há o que filtrar
  const mostrar = opcoes.length > 1 || (todas && opcoes.length > 0)

  return { filtro, setFiltro: setEscolhido, visiveis, opcoes, atualId: atual?.id, mostrar, turmas }
}

