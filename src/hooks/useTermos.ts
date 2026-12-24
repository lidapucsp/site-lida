import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { mensagemDeErroTermo, type EstadoTermo, type Termo } from '@/lib/termos'

/** Termos de todas as turmas visíveis a quem gerencia (função `termos_lista`). */
export function useTermos(ativo: boolean) {
  const [estado, setEstado] = useState<{ termos: Termo[]; loading: boolean; error: string | null }>({
    termos: [],
    loading: true,
    error: null,
  })

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('termos_lista')
    if (error) console.error('[TERMOS] Erro ao buscar termos:', error)
    setEstado({ termos: (data ?? []) as Termo[], loading: false, error: error?.message ?? null })
  }, [])

  useEffect(() => {
    if (ativo) void carregar()
  }, [ativo, carregar])

  /** Grava e recarrega a lista. Devolve a mensagem de erro, ou null se deu certo. */
  const registrar = useCallback(
    async (aprovado: string, novo: EstadoTermo, campos: { link?: string; motivo?: string } = {}): Promise<string | null> => {
      const { error } = await supabase.rpc('termo_registrar', {
        p_aprovado: aprovado,
        p_estado: novo,
        p_link: campos.link ?? null,
        p_motivo: campos.motivo ?? null,
      })
      if (error) {
        console.error('[TERMOS] Erro ao salvar:', error)
        return mensagemDeErroTermo(error.code, error.message)
      }
      await carregar()
      return null
    },
    [carregar],
  )

  return { ...estado, registrar, refetch: carregar }
}
