// MAIL-03: regras puras das predefinições (nome da cópia, mover item de lista, quem é a mais recente).
export interface PredefinicaoEmail {
  id: string
  modelo: string
  nome: string
  campos: Record<string, string>
  assunto: string | null
  ultimo_uso_em: string
  atualizado_em: string
  criado_em: string
}

export const LIMITE_NOME_PREDEFINICAO = 80

/** "Prévia 1" -> "Prévia 1 (cópia)" -> "Prévia 1 (cópia 2)" ... sem repetir nome já usado. */
export function nomeDaCopia(nome: string, existentes: string[]): string {
  const base = nome.replace(/\s*\(cópia(?: \d+)?\)\s*$/, '').trim() || 'Predefinição'
  const usados = new Set(existentes.map((n) => n.trim().toLowerCase()))
  const corta = (s: string, sufixo: string) => s.slice(0, LIMITE_NOME_PREDEFINICAO - sufixo.length).trimEnd() + sufixo
  let candidato = corta(base, ' (cópia)')
  for (let i = 2; usados.has(candidato.toLowerCase()); i++) candidato = corta(base, ` (cópia ${i})`)
  return candidato
}

/** Troca o item de lugar (dir = -1 sobe, +1 desce). Fora dos limites devolve a mesma lista. */
export function moverItem<T>(lista: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir
  if (i < 0 || i >= lista.length || j < 0 || j >= lista.length) return lista
  const nova = lista.slice()
  ;[nova[i], nova[j]] = [nova[j], nova[i]]
  return nova
}

/** A última usada (de um modelo, ou de qualquer um se `modelo` for omitido). */
export function maisRecente(lista: PredefinicaoEmail[], modelo?: string): PredefinicaoEmail | undefined {
  return lista
    .filter((p) => !modelo || p.modelo === modelo)
    .sort((a, b) => b.ultimo_uso_em.localeCompare(a.ultimo_uso_em))[0]
}

/** Um valor de campo 'lista' (itens separados por quebra de linha) como vetor, e de volta. */
export const listaParaItens = (v: string | undefined): string[] => (v ?? '').split('\n')
export const itensParaLista = (itens: string[]): string => itens.join('\n')
