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
  link_termo: string | null
  /** DOC-01a: dispensado do termo (só quem gerencia termos recebe true); a Presença não desfaz */
  termo_dispensado?: boolean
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

/** Fim da época da turma "2026.2" = 31/dez; "2026.1" = 30/jun. Mesma regra do gatilho presenca_valida. Sem período legível: sem fim. */
export function fimPadrao(periodo: string | undefined): string | null {
  const m = periodo?.match(/(\d{4})\D+([12])/)
  if (!m) return null
  return m[2] === '2' ? `${m[1]}-12-31` : `${m[1]}-06-30`
}

/** Mensagem para quando o banco recusa marcar (código 22023 = regra de época, turma ou encontro). */
export function mensagemDeErro(codigo: string | undefined, texto: string | undefined): string {
  if (codigo === '42501') return 'Você não tem permissão para marcar presença.'
  if (codigo === '22023') {
    if (texto?.includes('época')) return 'Esse encontro é de outro semestre: não vale para esta turma.'
    if (texto?.includes('Turma')) return 'Esta turma ainda não foi publicada. Publique o processo seletivo para marcar.'
    if (texto?.includes('inativo')) return 'Esse encontro está inativo no calendário.'
    return 'Só aulas e oficinas ativas, da época da turma, têm presença.'
  }
  return 'Não foi possível salvar. Tente de novo.'
}

export const chave = (aprovado: string, encontro: string) => `${aprovado}|${encontro}`

export const percentual = (parte: number, total: number) => (total === 0 ? 0 : Math.round((parte / total) * 100))

/** Remove acentos e caixa, para a busca por nome. */
export const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const dataBR = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

/** Link do termo: vazio vira null; só https, sem espaços, até 500 caracteres (o banco confere de novo). */
export function validarLink(texto: string): { ok: true; valor: string | null } | { ok: false } {
  const t = texto.trim()
  if (!t) return { ok: true, valor: null }
  return t.length <= 500 && /^https:\/\/\S+$/i.test(t) ? { ok: true, valor: t } : { ok: false }
}

/** Texto que o Excel leria como fórmula (= + - @ ou tab/CR no começo) ganha um apóstrofo na frente. */
export const textoSeguro = (v: string | number) => {
  const t = String(v)
  return /^[=+\-@\uFF20\t\r]/.test(t) ? `'${t}` : t
}

/** Linhas da planilha (cabeçalho + uma por pessoa), já com texto seguro. Serve ao CSV e ao Excel. */
export function montarLinhas(alunos: Aluno[], encontros: Encontro[], marcadas: Set<string>, comTermo = true): (string | number)[][] {
  const cab = ['Nome', ...encontros.map((e) => `${e.titulo} (${dataBR(e.data)})`), 'Presenças', '%', ...(comTermo ? ['Termo assinado', 'Link do termo'] : [])]
  const linhas = alunos.map((a) => {
    const marcas = encontros.map((e) => marcadas.has(chave(a.aprovado_id, e.id)))
    const total = marcas.filter(Boolean).length
    return [a.nome, ...marcas.map((m) => (m ? 'Presente' : 'Falta')), total, `${percentual(total, encontros.length)}%`, ...(comTermo ? [a.termo_assinado ? 'Sim' : 'Não', a.link_termo ?? ''] : [])]
  })
  return [cab, ...linhas].map((l) => l.map((v) => (typeof v === 'number' ? v : textoSeguro(v))))
}

/** CSV (separador ";", com BOM, para o Excel em português abrir certo). */
export function montarCsv(alunos: Aluno[], encontros: Encontro[], marcadas: Set<string>, comTermo = true): string {
  const celula = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  return '\ufeff' + montarLinhas(alunos, encontros, marcadas, comTermo).map((l) => l.map(celula).join(';')).join('\r\n')
}

/** Excel (.xlsx). A biblioteca só é baixada quando alguém exporta. */
export async function montarXlsx(alunos: Aluno[], encontros: Encontro[], marcadas: Set<string>, nomeAba = 'Presença', comTermo = true): Promise<Blob> {
  const { default: ExcelJS } = await import('exceljs')
  const livro = new ExcelJS.Workbook()
  const aba = livro.addWorksheet(nomeAba.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Presença', {
    views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }],
  })
  const linhas = montarLinhas(alunos, encontros, marcadas, comTermo)
  aba.addRows(linhas)
  aba.getRow(1).font = { bold: true }
  aba.columns.forEach((coluna, i) => {
    const maior = Math.max(...linhas.map((l) => String(l[i] ?? '').length))
    coluna.width = Math.min(40, Math.max(i === 0 ? 24 : 10, maior + 2))
  })
  const dados = await livro.xlsx.writeBuffer()
  return new Blob([dados], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
