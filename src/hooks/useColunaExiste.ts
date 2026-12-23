import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

/**
 * Diz se uma coluna já existe no banco, para o front funcionar antes de a migration
 * ser aplicada. Retorna `null` enquanto consulta.
 */
export function useColunaExiste(tabela: 'eventos' | 'calendario' | 'aulas' | 'materiais', coluna: string) {
  const [existe, setExiste] = useState<boolean | null>(null)

  useEffect(() => {
    let cancelado = false
    supabase
      .from(tabela)
      .select(coluna)
      .limit(1)
      .then(({ error }) => {
        if (error) console.warn(`[COLUNA] ${tabela}.${coluna} indisponível:`, error.message)
        if (!cancelado) setExiste(!error)
      })
    return () => {
      cancelado = true
    }
  }, [tabela, coluna])

  return existe
}
