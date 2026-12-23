import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { nomeDaCopia, type PredefinicaoEmail } from '@/lib/predefinicoesEmail'

// MAIL-03: predefinições dos modelos de e-mail (tabela modelos_email_predefinicoes; só admin e presidente leem e gravam).
const COLUNAS = 'id, modelo, nome, campos, assunto, ultimo_uso_em, atualizado_em, criado_em'

export function useModelosEmail() {
  const [predefinicoes, setPredefinicoes] = useState<PredefinicaoEmail[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('modelos_email_predefinicoes')
      .select(COLUNAS)
      .order('ultimo_uso_em', { ascending: false })
      .limit(200)
    if (err) {
      console.error('[MODELOS-EMAIL]', err)
      setError('Não foi possível carregar as predefinições.')
    } else {
      setError(null)
      setPredefinicoes((data ?? []) as PredefinicaoEmail[])
    }
    setLoading(false)
  }, [])

  useEffect(() => { refetch() }, [refetch])

  const salvarNova = async (modelo: string, nome: string, campos: Record<string, string>, assunto: string): Promise<PredefinicaoEmail> => {
    const { data, error: err } = await supabase
      .from('modelos_email_predefinicoes')
      .insert({ modelo, nome: nome.trim(), campos, assunto: assunto.trim() || null })
      .select(COLUNAS)
      .single()
    if (err || !data) { console.error('[MODELOS-EMAIL]', err); throw new Error('Não foi possível salvar a predefinição.') }
    await refetch()
    return data as PredefinicaoEmail
  }

  const atualizar = async (id: string, campos: Record<string, string>, assunto: string, nome?: string) => {
    const { error: err } = await supabase
      .from('modelos_email_predefinicoes')
      .update({ campos, assunto: assunto.trim() || null, ultimo_uso_em: new Date().toISOString(), ...(nome ? { nome: nome.trim() } : {}) })
      .eq('id', id)
    if (err) { console.error('[MODELOS-EMAIL]', err); throw new Error('Não foi possível atualizar a predefinição.') }
    await refetch()
  }

  const duplicar = async (p: PredefinicaoEmail): Promise<PredefinicaoEmail> =>
    salvarNova(p.modelo, nomeDaCopia(p.nome, predefinicoes.filter((x) => x.modelo === p.modelo).map((x) => x.nome)), p.campos, p.assunto ?? '')

  const remover = async (id: string) => {
    const { error: err } = await supabase.from('modelos_email_predefinicoes').delete().eq('id', id)
    if (err) { console.error('[MODELOS-EMAIL]', err); throw new Error('Não foi possível excluir a predefinição.') }
    await refetch()
  }

  /** Marca como "última usada" (o formulário começa por ela da próxima vez). Falha sem barulho. */
  const marcarUso = async (id: string) => {
    const { error: err } = await supabase.from('modelos_email_predefinicoes').update({ ultimo_uso_em: new Date().toISOString() }).eq('id', id)
    if (err) console.error('[MODELOS-EMAIL]', err)
  }

  return { predefinicoes, loading, error, refetch, salvarNova, atualizar, duplicar, remover, marcarUso }
}
