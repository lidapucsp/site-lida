import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { categoriaDe } from '@/lib/calendario'
import { chave, mensagemDeErro, type Aluno, type Encontro } from '@/lib/presenca'
import type { Database } from '@/types/database'

type Turma = Database['public']['Functions']['presenca_turmas']['Returns'][number]

/** Turmas (processos seletivos com aprovados). */
export function useTurmas() {
  const [estado, setEstado] = useState<{ turmas: Turma[]; loading: boolean; error: string | null }>({
    turmas: [],
    loading: true,
    error: null,
  })
  useEffect(() => {
    let cancelado = false
    supabase.rpc('presenca_turmas').then(({ data, error }) => {
      if (error) console.error('[PRESENCA] Erro ao buscar turmas:', error)
      if (!cancelado) setEstado({ turmas: data ?? [], loading: false, error: error?.message ?? null })
    })
    return () => {
      cancelado = true
    }
  }, [])
  return estado
}

/** Alunos, encontros (aulas e oficinas desde `inicio`) e marcações da turma; marcar salva na hora. */
export function usePresencaDaTurma(turmaId: string | undefined, inicio: string, fim: string | null) {
  const [alunos, setAlunos] = useState<Aluno[]>([])
  const [encontros, setEncontros] = useState<Encontro[]>([])
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    if (!turmaId) return
    setLoading(true)
    let consulta = supabase.from('calendario').select('*').eq('ativo', true).gte('data', inicio)
    if (fim) consulta = consulta.lte('data', fim)
    const [a, c, p] = await Promise.all([
      supabase.rpc('presenca_alunos', { p_processo: turmaId }),
      consulta.order('data'),
      supabase.from('presencas').select('aprovado_id, calendario_id'),
    ])
    const erro = a.error ?? c.error ?? p.error
    if (erro) console.error('[PRESENCA] Erro ao carregar:', erro)
    setError(erro?.message ?? null)
    const lista = (a.data ?? []).map((x) => ({ aprovado_id: x.aprovado_id, nome: x.nome, termo_assinado: x.termo_assinado, link_termo: x.link_termo, termo_dispensado: x.termo_dispensado }))
    setAlunos(lista)
    setEncontros(
      (c.data ?? [])
        .filter((e) => ['aula', 'oficina'].includes(categoriaDe(e)))
        .map((e) => ({ id: e.id, titulo: e.titulo, data: e.data })),
    )
    const ids = new Set(lista.map((x) => x.aprovado_id))
    setMarcadas(new Set((p.data ?? []).filter((x) => ids.has(x.aprovado_id)).map((x) => chave(x.aprovado_id, x.calendario_id))))
    setLoading(false)
  }, [turmaId, inicio, fim])

  useEffect(() => {
    void carregar()
  }, [carregar])

  /** Marca ou desmarca e salva na hora; se o banco recusar, desfaz e devolve a mensagem. */
  const alternar = useCallback(
    async (aprovado: string, encontro: string): Promise<string | null> => {
      const k = chave(aprovado, encontro)
      const estava = marcadas.has(k)
      const trocar = (presente: boolean) =>
        setMarcadas((antes) => {
          const novo = new Set(antes)
          if (presente) novo.add(k)
          else novo.delete(k)
          return novo
        })
      trocar(!estava)
      const { error } = estava
        ? await supabase.from('presencas').delete().eq('aprovado_id', aprovado).eq('calendario_id', encontro)
        : await supabase.from('presencas').insert({ aprovado_id: aprovado, calendario_id: encontro })
      if (error && !(error.code === '23505' && !estava)) {
        console.error('[PRESENCA] Erro ao salvar:', error)
        trocar(estava)
        return mensagemDeErro(error.code, error.message)
      }
      return null
    },
    [marcadas],
  )

  /** Grava o termo (assinado e/ou link). Sem upsert: o do PostgREST também atualiza a chave, e o banco só libera as colunas abaixo. */
  const gravarTermo = useCallback(
    async (aprovado: string, campos: { assinado?: boolean; link_termo?: string | null }): Promise<string | null> => {
      const antes = alunos.find((a) => a.aprovado_id === aprovado)
      if (!antes) return null
      const aplicar = (c: { assinado?: boolean; link_termo?: string | null }) =>
        setAlunos((l) =>
          l.map((a) =>
            a.aprovado_id === aprovado
              ? { ...a, termo_assinado: c.assinado ?? a.termo_assinado, link_termo: c.link_termo === undefined ? a.link_termo : c.link_termo }
              : a,
          ),
        )
      aplicar(campos)
      const gravar = () => supabase.from('presenca_termos').update(campos).eq('aprovado_id', aprovado).select('aprovado_id')
      const primeira = await gravar()
      let error = primeira.error
      if (!error && (primeira.data ?? []).length === 0) {
        ;({ error } = await supabase.from('presenca_termos').insert({ aprovado_id: aprovado, ...campos }))
        if (error?.code === '23505') ({ error } = await gravar())
      }
      if (error) {
        console.error('[PRESENCA] Erro ao salvar termo:', error)
        aplicar({ assinado: antes.termo_assinado, link_termo: antes.link_termo })
        return error.code === '23514' ? 'Link inválido: use um endereço https:// sem espaços.' : mensagemDeErro(error.code, error.message)
      }
      return null
    },
    [alunos],
  )
  const alternarTermo = useCallback(
    (aprovado: string) => gravarTermo(aprovado, { assinado: !(alunos.find((a) => a.aprovado_id === aprovado)?.termo_assinado ?? false) }),
    [alunos, gravarTermo],
  )

  return { alunos, encontros, marcadas, loading, error, alternar, alternarTermo, gravarTermo, refetch: carregar }
}
