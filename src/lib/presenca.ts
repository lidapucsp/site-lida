/**
 * Presença das aulas e oficinas (PRES-01).
 * As regras repetem as do banco (lida_interno.pode_ver_presenca / pode_marcar_presenca): mudou lá, mude aqui.
 * Isto só decide o que a tela mostra; quem decide é o banco (RLS).
 */
import type { Cargo } from '@/lib/quadro'

/** Vê a presença: qualquer cargo, ou admin do painel (`profiles.is_admin`). */
export const podeVerPresenca = (adminDoPainel: boolean, cargos: Pick<Cargo, 'cargo' | 'area_id'>[]) =>
  adminDoPainel || cargos.length > 0

/** Marca: presidente, admin, e diretor ou colaborador de Administrativo e Acadêmico. */
export const podeMarcarPresenca = (adminDoPainel: boolean, cargos: Pick<Cargo, 'cargo' | 'area_id'>[]) =>
  adminDoPainel ||
  cargos.some(
    (c) =>
      c.cargo === 'admin' ||
      c.cargo === 'presidente' ||
      (c.area_id !== null && (c.area_id === 'administrativo' || c.area_id === 'academico')),
  )

export interface Aluno {
  aprovado_id: string
  nome: string
  termo_assinado: boolean
}
export interface Encontro {
  id: string
  titulo: string
  data: string
}

/** Início padrão dos encontros de uma turma "2026.2": 1º/jan (semestre 1) ou 1º/jul (semestre 2). */
export function inicioPadrao(periodo: string | undefined): string {
  const m = periodo?.match(/(\d{4})\D+([12])/)
  if (!m) return `${new Date().getFullYear()}-01-01`
  return `${m[1]}-${m[2] === '2' ? '07' : '01'}-01`
}

export const chave = (aprovado: string, encontro: string) => `${aprovado}|${encontro}`

export const percentual = (parte: number, total: number) => (total === 0 ? 0 : Math.round((parte / total) * 100))

/** Remove acentos e caixa, para a busca por nome. */
export const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const dataBR = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

/** CSV (separador ";", com BOM, para o Excel em português abrir certo). */
export function montarCsv(alunos: Aluno[], encontros: Encontro[], marcadas: Set<string>): string {
  // Texto que o Excel leria como fórmula (= + - @ ou tab/CR no começo) ganha um apóstrofo na frente.
  const celula = (v: string | number) => {
    const t = String(v)
    const seguro = /^[=+\-@\uFF20\t\r]/.test(t) ? `'${t}` : t
    return `"${seguro.replace(/"/g, '""')}"`
  }
  const cab = ['Nome', ...encontros.map((e) => `${e.titulo} (${dataBR(e.data)})`), 'Presenças', '%', 'Termo assinado']
  const linhas = alunos.map((a) => {
    const marcas = encontros.map((e) => marcadas.has(chave(a.aprovado_id, e.id)))
    const total = marcas.filter(Boolean).length
    return [a.nome, ...marcas.map((m) => (m ? 'Presente' : 'Falta')), total, `${percentual(total, encontros.length)}%`, a.termo_assinado ? 'Sim' : 'Não']
  })
  return '\ufeff' + [cab, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n')
}
