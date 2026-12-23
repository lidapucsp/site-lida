/**
 * Quem edita o conteúdo do site no painel /admin (PERM-05).
 * Repete a regra do banco (função lida_interno.edita_conteudo e as regras "Área edita ..."):
 * mudou lá, mude aqui. Isto só decide o que a tela mostra; quem decide é o banco.
 * Ver supabase/SISTEMA_NOVO_BANCO.md.
 */
export type AbaPainel =
  | 'dashboard'
  | 'eixos'
  | 'publicacoes'
  | 'eventos'
  | 'calendario'
  | 'materiais'
  | 'reunioes'
  | 'membros'
  | 'interesses'
  | 'comunicados'
  | 'processo-seletivo'

interface CargoMinimo {
  cargo: 'admin' | 'presidente' | 'diretor' | 'colaborador'
  area_id: string | null
}

/** O que cada área edita. Tecnologia e Parcerias não editam conteúdo do site. */
export const ABAS_DA_AREA: Record<string, AbaPainel[]> = {
  marketing: ['publicacoes', 'eventos'],
  academico: ['calendario', 'materiais', 'reunioes'],
  administrativo: ['membros', 'processo-seletivo'],
}

/** Ordem em que as abas aparecem no painel. */
const ORDEM: AbaPainel[] = [
  'dashboard', 'eixos', 'publicacoes', 'eventos', 'calendario', 'materiais',
  'reunioes', 'membros', 'interesses', 'comunicados', 'processo-seletivo',
]

/** Admin e presidente (cargos): editam as três áreas e os eixos. */
export const ehGestorGeral = (cargos: CargoMinimo[]) =>
  cargos.some((c) => c.cargo === 'admin' || c.cargo === 'presidente')

export const ehPresidente = (cargos: CargoMinimo[]) => cargos.some((c) => c.cargo === 'presidente')

/**
 * Vê e faz tudo no painel (comunicados, participantes, contatos, ecossistema, tarefas, resumo):
 * o admin de hoje (`profiles.is_admin`) e a presidente. Só o admin concede is_admin.
 */
export const temPoderTotal = (adminDoPainel: boolean, cargos: CargoMinimo[]) =>
  adminDoPainel || ehPresidente(cargos)

/**
 * Abas do painel que a pessoa vê.
 * `adminDoPainel` é `profiles.is_admin`. Admin do painel e presidente veem tudo.
 * Cargo `admin` sozinho vê as três áreas e os eixos. Diretor e colaborador, só a sua área.
 */
export function abasDoPainel(adminDoPainel: boolean, cargos: CargoMinimo[]): AbaPainel[] {
  if (temPoderTotal(adminDoPainel, cargos)) return [...ORDEM]
  const abas = new Set<AbaPainel>()
  if (ehGestorGeral(cargos)) {
    abas.add('eixos')
    Object.values(ABAS_DA_AREA).forEach((lista) => lista.forEach((a) => abas.add(a)))
  }
  for (const c of cargos) {
    if ((c.cargo === 'diretor' || c.cargo === 'colaborador') && c.area_id) {
      ABAS_DA_AREA[c.area_id]?.forEach((a) => abas.add(a))
    }
  }
  return ORDEM.filter((a) => abas.has(a))
}

/** Pode entrar no painel: é admin do painel ou tem alguma aba. */
export const podeEntrarNoPainel = (adminDoPainel: boolean, cargos: CargoMinimo[]) =>
  abasDoPainel(adminDoPainel, cargos).length > 0

/**
 * Apagar de vez: só diretor da área, presidente e admin. Colaborador cria, edita e desativa,
 * mas não apaga (o banco também recusa).
 */
export const podeApagarNaArea = (adminDoPainel: boolean, cargos: CargoMinimo[], area: string) =>
  adminDoPainel ||
  ehGestorGeral(cargos) ||
  cargos.some((c) => c.cargo === 'diretor' && c.area_id === area)
