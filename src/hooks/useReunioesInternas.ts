import { useCallback, useEffect, useState } from 'react'
import { carregarPessoasReuniao, carregarReunioes, type PessoaReuniao, type Reuniao } from '@/lib/reunioes'

/** Reuniões que o banco devolve para quem está logado (já filtradas pelo RLS). */
export function useReunioesInternas(ativo: boolean) {
  const [reunioes, setReunioes] = useState<Reuniao[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    try {
      setReunioes(await carregarReunioes())
      setError(null)
    } catch (e) {
      console.error('[REUNIOES] Erro ao carregar:', e)
      setError(e instanceof Error ? e.message : 'Não foi possível carregar.')
    }
  }, [])

  useEffect(() => {
    if (ativo) void refetch()
  }, [ativo, refetch])

  return { reunioes, loading: ativo && reunioes === null && !error, error, refetch }
}

/** Pessoas cadastradas para escolher como participantes e responsáveis (só nome). */
export function usePessoasReuniao(ativo: boolean) {
  const [pessoas, setPessoas] = useState<PessoaReuniao[]>([])
  useEffect(() => {
    if (!ativo) return
    let cancelado = false
    carregarPessoasReuniao()
      .then((p) => !cancelado && setPessoas(p))
      .catch((e) => console.error('[REUNIOES] Erro ao carregar pessoas:', e))
    return () => {
      cancelado = true
    }
  }, [ativo])
  return pessoas
}
