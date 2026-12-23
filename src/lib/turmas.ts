/**
 * Turmas (semestres) e acesso por turma (HIST-03 e HIST-04).
 * As regras repetem as do banco (lida_interno.gerencia_turmas / concede_acesso / altera_filtro): mudou lá, mude aqui.
 * Isto só decide o que a tela mostra; quem decide é o banco (RLS).
 */
import type { Cargo } from '@/lib/quadro'
import type { Database } from '@/types/database'

export type Turma = Database['public']['Tables']['turmas']['Row']
type Cargos = Pick<Cargo, 'cargo' | 'area_id'>[]

/** Liga contas às turmas, cria e encerra turmas: admin, presidente, qualquer diretor, Administrativo e Acadêmico. */
export const podeGerenciarTurmas = (adminDoPainel: boolean, cargos: Cargos) =>
  adminDoPainel ||
  cargos.some(
    (c) =>
      c.cargo === 'admin' ||
      c.cargo === 'presidente' ||
      c.cargo === 'diretor' ||
      c.area_id === 'administrativo' ||
      c.area_id === 'academico',
  )

/** Concede e revoga acesso extra: admin, presidente e todos os diretores (colaborador não). */
export const podeConcederAcesso = (adminDoPainel: boolean, cargos: Cargos) =>
  adminDoPainel || cargos.some((c) => c.cargo === 'admin' || c.cargo === 'presidente' || c.cargo === 'diretor')

/** Liga e desliga o filtro por turma: admin e presidente. */
export const podeAlterarFiltro = (adminDoPainel: boolean, cargos: Cargos) =>
  adminDoPainel || cargos.some((c) => c.cargo === 'admin' || c.cargo === 'presidente')

/** Quem tem cargo vê todas as turmas (o banco libera); quem não tem vê só a(s) dele(s). */
export const veTodasAsTurmas = (adminDoPainel: boolean, cargos: Cargos) => adminDoPainel || cargos.length > 0

/** Mais nova primeiro (início mais recente). A turma atual é sempre a primeira. */
export const ordenarTurmas = (turmas: Turma[]) =>
  [...turmas].sort((a, b) => b.inicio.localeCompare(a.inicio) || b.codigo.localeCompare(a.codigo))

export const turmaAtual = (turmas: Turma[]): Turma | undefined => ordenarTurmas(turmas)[0]

export const rotuloSituacao = (s: Turma['situacao']) =>
  s === 'em_andamento' ? 'Em andamento' : s === 'encerrada' ? 'Encerrada' : 'Planejada'

/** Valor do filtro de turma nas telas de aulas e materiais. */
export const TODAS = 'todas'

/**
 * Aplica o filtro de turma. Uma turma escolhida mostra o conteúdo dela mais o conteúdo geral (sem turma).
 * "todas" mostra tudo que o banco entregou.
 */
export function filtrarPorTurma<T extends { turma_id?: string | null }>(itens: T[], filtro: string): T[] {
  if (filtro === TODAS) return itens
  return itens.filter((i) => !i.turma_id || i.turma_id === filtro)
}

/** Turmas que entram no filtro: quem vê tudo, todas; os demais, só as que aparecem no seu conteúdo. */
export function turmasDoFiltro(turmas: Turma[], todas: boolean, idsComConteudo: Set<string>): Turma[] {
  const ordenadas = ordenarTurmas(turmas)
  return todas ? ordenadas : ordenadas.filter((t) => idsComConteudo.has(t.id))
}

/** Filtro inicial: quem tem cargo abre na turma atual; membro abre em "todas" (o banco já limita ao que é dele). */
export const filtroInicial = (todas: boolean, atual: Turma | undefined) => (todas && atual ? atual.id : TODAS)

/** Mensagem para quando o banco recusa gravar turma, vínculo ou acesso extra. */
export function mensagemDeErro(codigo: string | undefined, texto?: string): string {
  if (codigo === '42501') return 'Você não tem permissão para esta ação.'
  if (codigo === '23505') {
    if (texto?.includes('acessos_extras_ativo')) return 'Essa pessoa já tem esse acesso liberado. Revogue o antigo para liberar de novo.'
    if (texto?.includes('turma_membros_aprovado')) return 'Esse aprovado já está ligado a outra conta.'
    if (texto?.includes('codigo')) return 'Já existe uma turma com esse código.'
    return 'Essa pessoa já está ligada a esta turma.'
  }
  if (codigo === '22023') return 'O aprovado escolhido não pertence ao processo seletivo desta turma.'
  if (codigo === '23514') return 'Confira os campos: código no formato 2027.1, datas coerentes e motivo preenchido.'
  if (codigo === '23001' || codigo === '23503') return 'Esta turma já tem pessoas ou conteúdo ligados e não pode ser apagada.'
  return 'Não foi possível salvar. Tente de novo.'
}

export type SituacaoAcesso = 'ativo' | 'vencido' | 'revogado'
export function situacaoDoAcesso(a: { revogado_em: string | null; expira_em: string | null }, agora = new Date()): SituacaoAcesso {
  if (a.revogado_em) return 'revogado'
  if (a.expira_em && new Date(a.expira_em) <= agora) return 'vencido'
  return 'ativo'
}

/** Fim do dia local da data escolhida (AAAA-MM-DD), para a validade valer até a noite desse dia. */
export const fimDoDia = (data: string) => (data ? new Date(`${data}T23:59:59`).toISOString() : null)
