/**
 * Termos de adesão assinados (DOC-01a).
 * O termo fica no Drive privado; o site guarda só o estado e o link.
 * As regras de acesso repetem as do banco (lida_interno.pode_gerir_termos): mudou lá, mude aqui.
 * Isto só decide o que a tela mostra; quem decide é o banco (RLS).
 */
import type { Cargo } from '@/lib/quadro'
import { normalizar } from '@/lib/presenca'

export type EstadoTermo = 'pendente' | 'entregue' | 'dispensado'

export interface Termo {
  aprovado_id: string
  processo_id: string
  turma_codigo: string | null
  turma_titulo: string
  periodo: string
  nome: string
  estado: EstadoTermo
  link_termo: string | null
  entregue_em: string | null
  dispensa_motivo: string | null
  atualizado_por: string | null
  atualizado_em: string | null
}

/** Vê e edita os termos: diretor e colaborador do Administrativo, presidente, admin e admin do painel. */
export const podeGerirTermos = (adminDoPainel: boolean, cargos: Pick<Cargo, 'cargo' | 'area_id'>[]) =>
  adminDoPainel ||
  cargos.some((c) => c.cargo === 'admin' || c.cargo === 'presidente' || c.area_id === 'administrativo')

export const NOME_DO_ESTADO: Record<EstadoTermo, string> = {
  pendente: 'Pendente',
  entregue: 'Entregue',
  dispensado: 'Dispensado',
}

/** Só https, sem espaços, até 500 caracteres. Mais restrito que o banco (que aceita http) de propósito: o termo tem dado pessoal. */
export function validarLinkTermo(texto: string): { ok: true; valor: string } | { ok: false; motivo: string } {
  const t = texto.trim()
  if (!t) return { ok: false, motivo: 'Cole o link do termo no Drive.' }
  if (t.length > 500) return { ok: false, motivo: 'Link grande demais (máximo de 500 caracteres).' }
  if (/\s/.test(t)) return { ok: false, motivo: 'O link não pode ter espaços.' }
  if (!/^https:\/\/\S+$/i.test(t)) return { ok: false, motivo: 'Use um endereço que comece com https://.' }
  return { ok: true, valor: t }
}

export function validarMotivo(texto: string): { ok: true; valor: string } | { ok: false; motivo: string } {
  const t = texto.trim()
  if (t.length < 3) return { ok: false, motivo: 'Explique o motivo da dispensa (pelo menos 3 letras).' }
  if (t.length > 300) return { ok: false, motivo: 'Motivo grande demais (máximo de 300 caracteres).' }
  return { ok: true, valor: t }
}

/** Nome da turma no filtro: o título da turma do HIST-03 (ou do processo seletivo, se ainda não houver turma). */
export const rotuloDaTurma = (t: Pick<Termo, 'turma_titulo' | 'turma_codigo' | 'periodo'>) =>
  t.turma_codigo && !t.turma_titulo.includes(t.turma_codigo) ? `${t.turma_titulo} (${t.turma_codigo})` : t.turma_titulo || t.periodo

export function turmasDosTermos(termos: Termo[]): { id: string; rotulo: string; total: number }[] {
  const mapa = new Map<string, { id: string; rotulo: string; total: number }>()
  for (const t of termos) {
    const atual = mapa.get(t.processo_id)
    if (atual) atual.total += 1
    else mapa.set(t.processo_id, { id: t.processo_id, rotulo: rotuloDaTurma(t), total: 1 })
  }
  return [...mapa.values()] // a função do banco já vem da turma mais nova para a mais antiga
}

export interface Contagem {
  total: number
  pendente: number
  entregue: number
  dispensado: number
}

export function contar(termos: Termo[]): Contagem {
  const c: Contagem = { total: termos.length, pendente: 0, entregue: 0, dispensado: 0 }
  for (const t of termos) c[t.estado] += 1
  return c
}

export function filtrar(termos: Termo[], f: { turma: string; estado: EstadoTermo | 'todos'; busca: string }): Termo[] {
  const q = normalizar(f.busca.trim())
  return termos.filter(
    (t) =>
      (f.turma === 'todas' || t.processo_id === f.turma) &&
      (f.estado === 'todos' || t.estado === f.estado) &&
      (!q || normalizar(t.nome).includes(q)),
  )
}

/** Texto para o Administrativo colar numa mensagem e cobrar por fora. Só nomes: sem link nem motivo. */
export function textoDePendentes(termos: Termo[], rotuloDaTurmaEscolhida: string, hoje = new Date()): string {
  const pendentes = termos.filter((t) => t.estado === 'pendente').sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const data = hoje.toLocaleDateString('pt-BR')
  if (pendentes.length === 0) return `Termos de adesão (${rotuloDaTurmaEscolhida}), em ${data}: nenhum pendente.`
  const faltam = `${pendentes.length} de ${termos.filter((t) => t.estado !== 'dispensado').length}`
  return [
    `Termos de adesão pendentes (${rotuloDaTurmaEscolhida}), em ${data}: faltam ${faltam}.`,
    ...pendentes.map((t) => `- ${t.nome}`),
  ].join('\n')
}

export function mensagemDeErroTermo(codigo: string | undefined, texto: string | undefined): string {
  if (codigo === '42501') return 'Você não tem permissão para registrar termos.'
  if (codigo === '23514') return 'Link inválido: use um endereço https:// sem espaços.'
  if (codigo === '22023') {
    if (texto?.includes('Turma')) return 'Esta turma ainda não foi publicada. Publique o processo seletivo para registrar.'
    if (texto?.includes('Motivo')) return 'Explique o motivo da dispensa.'
  }
  return 'Não foi possível salvar. Tente de novo.'
}

/** "23/12 às 14:05" a partir do carimbo do banco. */
export function dataHoraCurta(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const dia = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return `${dia} às ${hora}`
}

/** "2026-12-23" (date do Postgres) -> "23/12/2026", sem passar por fuso. */
export const dataBR = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
