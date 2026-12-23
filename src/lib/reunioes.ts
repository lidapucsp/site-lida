/**
 * Reuniões internas e atas (REU-01).
 * As regras de permissão repetem as do banco (funções lida_interno.reunioes_ve/edita/apaga e as
 * regras "Reuniões: ..."): mudou lá, mude aqui. Isto só decide o que a tela mostra; quem decide é o banco.
 * Ver supabase/SISTEMA_NOVO_BANCO.md.
 */
import { supabase } from '@/lib/supabase'
import { mensagemDoBanco, type Cargo } from '@/lib/quadro'
import type { Database, EncaminhamentoReuniao } from '@/types/database'

export type Reuniao = Database['public']['Tables']['reunioes_internas']['Row']
export type DadosReuniao = Database['public']['Tables']['reunioes_internas']['Insert']
export type Anexo = { titulo: string; url: string }
export type Encaminhamento = EncaminhamentoReuniao
export type PessoaReuniao = { id: string; nome: string }

type CargoMinimo = Pick<Cargo, 'cargo'>

/** Qualquer cargo (ou admin do painel, `profiles.is_admin`): entra na tela e vê as reuniões abertas. */
export const podeVerReunioes = (adminDoPainel: boolean, cargos: CargoMinimo[]) => adminDoPainel || cargos.length > 0

/** Diretor de qualquer área, presidente, admin: cria, edita, arquiva e vê as restritas. */
export const podeEditarReunioes = (adminDoPainel: boolean, cargos: CargoMinimo[]) =>
  adminDoPainel || cargos.some((c) => c.cargo === 'diretor' || c.cargo === 'presidente' || c.cargo === 'admin')

/** Apagar de vez: só presidente e admin. Os outros arquivam. */
export const podeApagarReunioes = (adminDoPainel: boolean, cargos: CargoMinimo[]) =>
  adminDoPainel || cargos.some((c) => c.cargo === 'presidente' || c.cargo === 'admin')

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Busca por título e texto (participantes, pauta, ata, transcrição, encaminhamentos), sem acento nem maiúscula. */
export function filtrarReunioes(lista: Reuniao[], busca: string, arquivadas: boolean): Reuniao[] {
  const termos = semAcento(busca).split(/\s+/).filter(Boolean)
  return lista
    .filter((r) => (r.arquivada_em !== null) === arquivadas)
    .filter((r) => {
      if (!termos.length) return true
      const texto = semAcento([r.titulo, r.participantes, r.pauta, r.ata, r.transcricao, r.encaminhamentos, ...encaminhamentosValidos(r.encaminhamentos_lista).flatMap((e) => [e.quem_nome, e.o_que])].join('\n'))
      return termos.every((t) => texto.includes(t))
    })
    .sort((a, b) => b.data.localeCompare(a.data) || b.created_at.localeCompare(a.created_at))
}

/** Trecho do texto em volta do primeiro termo achado, para mostrar na listagem. */
export function trechoDaBusca(r: Reuniao, busca: string): string | null {
  const termo = semAcento(busca).split(/\s+/).filter(Boolean)[0]
  if (!termo) return null
  for (const campo of [r.ata, r.pauta, r.encaminhamentos, r.participantes, r.transcricao]) {
    const i = semAcento(campo).indexOf(termo)
    if (i >= 0) {
      const ini = Math.max(0, i - 40)
      return (ini > 0 ? '…' : '') + campo.slice(ini, i + 80).replace(/\s+/g, ' ').trim() + '…'
    }
  }
  return null
}

/** Só endereços http(s): link de anexo nunca vira javascript: nem data:. */
export function urlSegura(url: string): string | null {
  try {
    const u = new URL(url.trim())
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null
  } catch {
    return null
  }
}

/** O anexo vem de jsonb: não confia no formato. */
export function anexosValidos(valor: unknown): Anexo[] {
  if (!Array.isArray(valor)) return []
  return valor.flatMap((a) => {
    if (!a || typeof a !== 'object') return []
    const { titulo, url } = a as Record<string, unknown>
    const seguro = typeof url === 'string' ? urlSegura(url) : null
    return seguro ? [{ titulo: typeof titulo === 'string' && titulo.trim() ? titulo.trim() : seguro, url: seguro }] : []
  })
}

/** Pessoas por busca: sem acento nem maiúscula, "gil" acha todo nome que contém "gil". Quem já foi escolhido sai da lista. */
export function buscarPessoas(pessoas: PessoaReuniao[], busca: string, excluir: string[] = []): PessoaReuniao[] {
  const termo = semAcento(busca).trim()
  return pessoas.filter((p) => !excluir.includes(p.id) && (!termo || semAcento(p.nome).includes(termo)))
}

export const nomeDaPessoa = (pessoas: PessoaReuniao[], id: string) =>
  pessoas.find((p) => p.id === id)?.nome ?? 'Pessoa removida'

/** O banco guarda jsonb: não confia no formato. Linha sem "o quê" ou sem responsável é descartada. */
export function encaminhamentosValidos(valor: unknown): Encaminhamento[] {
  if (!Array.isArray(valor)) return []
  return valor.flatMap((e) => {
    if (!e || typeof e !== 'object') return []
    const { quem_id, quem_nome, o_que, ate_quando } = e as Record<string, unknown>
    const id = typeof quem_id === 'string' ? quem_id : null
    const nome = typeof quem_nome === 'string' ? quem_nome : ''
    if (typeof o_que !== 'string' || !o_que.trim() || (!id && !nome.trim())) return []
    return [{ quem_id: id, quem_nome: nome, o_que, ate_quando: typeof ate_quando === 'string' && ate_quando ? ate_quando : null }]
  })
}

/** `date` do Postgres (AAAA-MM-DD) sem passar por fuso. */
export const dataBR = (d: string) => d.split('-').reverse().join('/')

// ---------------------------------------------------------------------------
// Acesso ao banco (o RLS decide o que volta e o que grava)
// ---------------------------------------------------------------------------

function conferir<T>({ data, error }: { data: T; error: { code?: string; message: string } | null }): NonNullable<T> {
  if (error) {
    console.error('[REUNIOES]', error)
    throw new Error(mensagemDoBanco(error))
  }
  return data as NonNullable<T>
}

export async function carregarReunioes(): Promise<Reuniao[]> {
  return conferir(await supabase.from('reunioes_internas').select('*').order('data', { ascending: false })) as Reuniao[]
}

/** Só id e nome, e só para quem tem cargo (a função do banco devolve vazio para os outros). */
export async function carregarPessoasReuniao(): Promise<PessoaReuniao[]> {
  return conferir(await supabase.rpc('pessoas_para_reunioes')) as PessoaReuniao[]
}

export async function salvarReuniao(id: string | null, dados: DadosReuniao): Promise<void> {
  if (id) {
    // Quando o RLS barra um update não há erro: só nenhuma linha alterada.
    const linhas = conferir(await supabase.from('reunioes_internas').update(dados).eq('id', id).select('id'))
    if (!linhas.length) throw new Error('Não foi possível salvar. Você pode não ter permissão.')
  } else {
    conferir(await supabase.from('reunioes_internas').insert(dados).select('id'))
  }
}

export async function arquivarReuniao(id: string, arquivar: boolean): Promise<void> {
  const linhas = conferir(
    await supabase
      .from('reunioes_internas')
      .update({ arquivada_em: arquivar ? new Date().toISOString() : null })
      .eq('id', id)
      .select('id'),
  )
  if (!linhas.length) throw new Error('Não foi possível arquivar. Você pode não ter permissão.')
}

export async function apagarReuniao(id: string): Promise<void> {
  const linhas = conferir(await supabase.from('reunioes_internas').delete().eq('id', id).select('id'))
  if (!linhas.length) throw new Error('Não foi possível apagar. Só presidente e admin apagam de vez.')
}
