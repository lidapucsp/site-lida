import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { montarPastas, type ItemHistorico, type LinhaPessoa, type PastaVisivel, type PerfilBasico } from '@/lib/historico'
import { useTurmas } from '@/hooks/useTurmas'

interface Dados {
  visiveis: PastaVisivel[]
  aulas: ItemHistorico[]
  materiais: ItemHistorico[]
  pessoas: LinhaPessoa[]
  perfis: PerfilBasico[]
}
const VAZIO: Dados = { visiveis: [], aulas: [], materiais: [], pessoas: [], perfis: [] }

/** Mensagem amigável; o detalhe técnico vai só para o console. */
const FALHA = 'Não foi possível carregar o histórico agora. Tente de novo em instantes.'
const SEM_FUNCAO = 'O histórico por semestre ainda não foi liberado neste ambiente.'

/**
 * Dados da tela de histórico (HIST-02). Tudo passa pela RLS: aulas e materiais são lidos direto (o banco entrega só o que a
 * pessoa vê) e quem é de cada turma vem das funções historico_turmas / historico_pessoas, que repetem a regra de visibilidade.
 * Padrão dos outros hooks: { dados, loading, error, refetch }.
 */
export function useHistorico() {
  const { turmas, loading: carregandoTurmas, error: erroTurmas } = useTurmas()
  const [estado, setEstado] = useState<{ dados: Dados; loading: boolean; error: string | null }>({ dados: VAZIO, loading: true, error: null })

  const carregar = useCallback(async () => {
    setEstado((e) => ({ ...e, loading: true, error: null }))
    try {
      const [vis, pes, aulas, mats] = await Promise.all([
        supabase.rpc('historico_turmas'),
        supabase.rpc('historico_pessoas'),
        supabase.from('aulas').select('id, titulo, descricao, data_aula, turma_id, palestrante, video_url').eq('ativo', true),
        supabase.from('materiais').select('id, titulo, descricao, data_material, turma_id, criador_material, materiais_url').eq('ativo', true),
      ])
      const funcaoAusente = [vis.error, pes.error].some((e) => e && (e.code === 'PGRST202' || e.code === '42883'))
      const erro = vis.error || pes.error || aulas.error || mats.error
      if (erro) {
        console.error('[HISTORICO] Erro ao buscar o histórico:', erro)
        setEstado({ dados: VAZIO, loading: false, error: funcaoAusente ? SEM_FUNCAO : FALHA })
        return
      }
      const linhas = (pes.data ?? []) as LinhaPessoa[]
      const ids = [...new Set(linhas.map((l) => l.pessoa_id))]
      let perfis: PerfilBasico[] = []
      if (ids.length > 0) {
        // a regra de perfis decide o que volta; quem não voltar aparece sem nome
        const r = await supabase.from('profiles').select('id, full_name, username, instituicao, funcao, cargo, avatar_url').in('id', ids)
        if (r.error) console.warn('[HISTORICO] Perfis indisponíveis:', r.error.message)
        perfis = (r.data ?? []) as PerfilBasico[]
      }
      setEstado({
        dados: {
          visiveis: vis.data ?? [],
          pessoas: linhas,
          perfis,
          aulas: (aulas.data ?? []).map((a) => ({
            id: a.id, titulo: a.titulo, descricao: a.descricao, data: a.data_aula, turma_id: a.turma_id ?? null, autor: a.palestrante, link: a.video_url,
          })),
          materiais: (mats.data ?? []).map((m) => ({
            id: m.id, titulo: m.titulo, descricao: m.descricao, data: m.data_material, turma_id: m.turma_id ?? null, autor: m.criador_material, link: m.materiais_url,
          })),
        },
        loading: false,
        error: null,
      })
    } catch (err) {
      console.error('[HISTORICO] Erro inesperado:', err)
      setEstado({ dados: VAZIO, loading: false, error: FALHA })
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const { dados } = estado
  const pastas = useMemo(() => montarPastas({ turmas, ...dados }), [turmas, dados])
  return {
    pastas,
    loading: estado.loading || carregandoTurmas,
    error: estado.error ?? (erroTurmas ? FALHA : null),
    refetch: carregar,
  }
}
