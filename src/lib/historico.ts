/**
 * Histórico por semestre (/membros/historico), HIST-02.
 * Funções puras: montam as "pastas" (turmas) a partir do que o banco entregou. Quem decide o que cada pessoa vê é a RLS
 * e as funções historico_turmas / historico_pessoas (supabase/SISTEMA_NOVO_BANCO.md): aqui só se organiza, conta e busca.
 * Nada daqui consulta o que o banco não entregou, e as contagens saem só do que chegou (sem número de gente que a pessoa não vê).
 */
import { ordenarTurmas, turmaAtual, type Turma } from '@/lib/turmas'

export interface ItemHistorico {
  id: string
  titulo: string
  descricao: string | null
  data: string
  turma_id: string | null
  /** palestrante (aula) ou criador (material) */
  autor: string | null
  link: string | null
}

export interface PessoaHistorico {
  id: string
  nome: string
  detalhe: string | null
  avatar: string | null
}

export interface PastaVisivel {
  turma_id: string
  ve_pessoas: boolean
}

export interface LinhaPessoa {
  turma_id: string | null
  pessoa_id: string
  papel: 'membro' | 'diretoria'
}

export interface PerfilBasico {
  id: string
  full_name: string | null
  username: string
  instituicao: string | null
  funcao: string | null
  cargo: string | null
  avatar_url: string | null
}

export interface Pasta {
  id: string
  /** "2026.2", ou "Geral" na pasta de conteúdo sem turma */
  codigo: string
  titulo: string
  situacao: Turma['situacao'] | null
  geral: boolean
  atual: boolean
  aulas: ItemHistorico[]
  materiais: ItemHistorico[]
  /** nulo = a pessoa não pode ver quem é da turma (nem quantos são) */
  membros: PessoaHistorico[] | null
  diretoria: PessoaHistorico[]
  /** contagens do que a pessoa recebeu, sem filtro de busca */
  total: { aulas: number; materiais: number; membros: number | null; diretoria: number }
}

export const ID_GERAL = 'geral'

/** Minúsculas e sem acento, para a busca achar "Jose" em "José". */
export const normalizar = (t: string | null | undefined) =>
  (t ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

/** Tem todas as palavras da busca (em qualquer ordem) em algum dos campos. Busca vazia casa com tudo. */
export function casa(busca: string, ...campos: (string | null | undefined)[]): boolean {
  const palavras = normalizar(busca).split(/\s+/).filter(Boolean)
  if (palavras.length === 0) return true
  const texto = normalizar(campos.filter(Boolean).join(' '))
  return palavras.every((p) => texto.includes(p))
}

const nomeDe = (p: PerfilBasico) => p.full_name?.trim() || p.username

function pessoa(perfis: Map<string, PerfilBasico>, id: string, papel: 'membro' | 'diretoria'): PessoaHistorico {
  const p = perfis.get(id)
  // perfil que a regra não entregou: mostra sem nome, nunca inventa
  if (!p) return { id, nome: papel === 'diretoria' ? 'Diretoria' : 'Membro', detalhe: null, avatar: null }
  const detalhe = papel === 'diretoria' ? p.cargo || p.funcao : p.instituicao || p.funcao
  return { id, nome: nomeDe(p), detalhe: detalhe ?? null, avatar: p.avatar_url }
}

const porNome = (a: PessoaHistorico, b: PessoaHistorico) => a.nome.localeCompare(b.nome, 'pt-BR')
const porDataDesc = (a: ItemHistorico, b: ItemHistorico) => b.data.localeCompare(a.data) || a.titulo.localeCompare(b.titulo, 'pt-BR')

export interface EntradaPastas {
  turmas: Turma[]
  visiveis: PastaVisivel[]
  aulas: ItemHistorico[]
  materiais: ItemHistorico[]
  pessoas: LinhaPessoa[]
  perfis: PerfilBasico[]
}

/**
 * Monta as pastas, da turma mais nova para a mais antiga. A turma atual é sempre a mais nova de todas as turmas
 * (não só das visíveis), como nas telas de aulas e materiais. Conteúdo sem turma, ou de uma turma que a pessoa
 * não abre (acesso extra a uma aula ou material), vai para a pasta "Geral e liberados", no fim.
 */
export function montarPastas({ turmas, visiveis, aulas, materiais, pessoas, perfis }: EntradaPastas): Pasta[] {
  const ids = new Set(visiveis.map((v) => v.turma_id))
  const vePessoas = new Map(visiveis.map((v) => [v.turma_id, v.ve_pessoas]))
  const atualId = turmaAtual(turmas)?.id
  const mapaPerfis = new Map(perfis.map((p) => [p.id, p]))
  const diretoria = pessoas
    .filter((l) => l.papel === 'diretoria')
    .map((l) => pessoa(mapaPerfis, l.pessoa_id, 'diretoria'))
    .sort(porNome)

  const pastas: Pasta[] = ordenarTurmas(turmas)
    .filter((t) => ids.has(t.id))
    .map((t) => {
      const ver = vePessoas.get(t.id) === true
      const membros = ver
        ? pessoas
            .filter((l) => l.papel === 'membro' && l.turma_id === t.id)
            .map((l) => pessoa(mapaPerfis, l.pessoa_id, 'membro'))
            .sort(porNome)
        : null
      const as = aulas.filter((i) => i.turma_id === t.id).sort(porDataDesc)
      const ms = materiais.filter((i) => i.turma_id === t.id).sort(porDataDesc)
      return {
        id: t.id,
        codigo: t.codigo,
        titulo: t.titulo,
        situacao: t.situacao,
        geral: false,
        atual: t.id === atualId,
        aulas: as,
        materiais: ms,
        membros,
        diretoria,
        total: { aulas: as.length, materiais: ms.length, membros: membros ? membros.length : null, diretoria: diretoria.length },
      }
    })

  const soltas = (i: ItemHistorico) => !i.turma_id || !ids.has(i.turma_id)
  const aulasGerais = aulas.filter(soltas).sort(porDataDesc)
  const materiaisGerais = materiais.filter(soltas).sort(porDataDesc)
  if (aulasGerais.length + materiaisGerais.length > 0) {
    pastas.push({
      id: ID_GERAL,
      codigo: 'Geral',
      titulo: 'Conteúdo geral e liberados',
      situacao: null,
      geral: true,
      atual: false,
      aulas: aulasGerais,
      materiais: materiaisGerais,
      membros: null,
      diretoria: [],
      total: { aulas: aulasGerais.length, materiais: materiaisGerais.length, membros: null, diretoria: 0 },
    })
  }
  return pastas
}

export interface PastaFiltrada extends Pasta {
  /** quantos itens a busca achou nesta pasta (aulas + materiais + pessoas) */
  achados: number
}

/**
 * Busca por texto dentro dos semestres. Com busca vazia devolve tudo. Com busca, mantém só as pastas com resultado
 * (ou cujo próprio nome/código casa, aí mostra a pasta inteira). As contagens `total` não mudam.
 */
export function filtrarPastas(pastas: Pasta[], busca: string): PastaFiltrada[] {
  if (!normalizar(busca)) return pastas.map((p) => ({ ...p, achados: p.aulas.length + p.materiais.length + (p.membros?.length ?? 0) + p.diretoria.length }))
  const saida: PastaFiltrada[] = []
  for (const p of pastas) {
    if (casa(busca, p.codigo, p.titulo)) {
      saida.push({ ...p, achados: p.aulas.length + p.materiais.length + (p.membros?.length ?? 0) + p.diretoria.length })
      continue
    }
    const aulas = p.aulas.filter((i) => casa(busca, i.titulo, i.descricao, i.autor))
    const materiais = p.materiais.filter((i) => casa(busca, i.titulo, i.descricao, i.autor))
    const membros = p.membros ? p.membros.filter((m) => casa(busca, m.nome, m.detalhe)) : null
    const diretoria = p.diretoria.filter((m) => casa(busca, m.nome, m.detalhe))
    const achados = aulas.length + materiais.length + (membros?.length ?? 0) + diretoria.length
    if (achados > 0) saida.push({ ...p, aulas, materiais, membros, diretoria, achados })
  }
  return saida
}

/** "3 aulas", "1 material", "—" quando a pessoa não pode ver o número. */
export function rotuloContagem(n: number | null, singular: string, plural: string): string {
  if (n === null) return '—'
  return `${n} ${n === 1 ? singular : plural}`
}

/** Frase do estado vazio de uma pasta (ex.: a turma 2026.1, que está vazia). */
export function textoPastaVazia(p: Pick<Pasta, 'geral' | 'situacao' | 'total'>): string {
  const nada = p.total.aulas + p.total.materiais + (p.total.membros ?? 0) === 0
  if (!nada) return ''
  if (p.geral) return 'Nada por aqui ainda.'
  return p.situacao === 'encerrada'
    ? 'Esta turma ainda não tem aulas, materiais ou membros registrados aqui.'
    : 'Esta turma ainda não tem conteúdo publicado.'
}
