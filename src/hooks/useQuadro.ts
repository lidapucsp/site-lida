import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { carregarPessoas, carregarTarefas, type Cargo } from '@/lib/quadro'
import type { Pessoa, Tarefa } from '@/lib/permissoesTarefas'

interface Quadro {
  pessoas: Pessoa[]
  cargos: Cargo[]
  tarefas: Tarefa[]
}

/**
 * Pessoas, cargos e (se `comTarefas`) as tarefas visíveis.
 * `executar` chama o banco, avisa o resultado e recarrega, dando certo ou não.
 */
export function useQuadro({ comTarefas = true } = {}) {
  const [dados, setDados] = useState<Quadro | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const emAndamento = useRef(false)
  const pedido = useRef(0)

  const refetch = useCallback(async () => {
    const meu = ++pedido.current
    try {
      const [{ pessoas, cargos }, tarefas] = await Promise.all([
        carregarPessoas(),
        comTarefas ? carregarTarefas() : Promise.resolve([]),
      ])
      // Uma leitura mais antiga que chega depois não sobrescreve a nova.
      if (meu !== pedido.current) return
      setDados({ pessoas, cargos, tarefas })
      setError(null)
    } catch (e) {
      console.error('[QUADRO] Erro ao carregar:', e)
      if (meu === pedido.current) setError(e instanceof Error ? e.message : 'Não foi possível carregar.')
    }
  }, [comTarefas])

  useEffect(() => {
    refetch()
    // Outras pessoas mexem no mesmo quadro: atualiza ao voltar para a aba.
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') refetch()
    }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => document.removeEventListener('visibilitychange', aoVoltar)
  }, [refetch])

  const executar = useCallback(
    async (operacao: () => Promise<unknown>, sucesso?: string) => {
      // Evita criar ou mover duas vezes com clique repetido.
      if (emAndamento.current) return false
      emAndamento.current = true
      setOcupado(true)
      try {
        await operacao()
        if (sucesso) toast.success(sucesso)
        return true
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Não foi possível concluir.')
        return false
      } finally {
        await refetch()
        emAndamento.current = false
        setOcupado(false)
      }
    },
    [refetch],
  )

  return { dados, loading: !dados && !error, error, ocupado, executar, refetch }
}

export type Executar = ReturnType<typeof useQuadro>['executar']
