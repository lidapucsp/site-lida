import { describe, expect, it } from 'vitest'
import { itensParaLista, listaParaItens, maisRecente, moverItem, nomeDaCopia, type PredefinicaoEmail } from './predefinicoesEmail'

const p = (id: string, modelo: string, uso: string): PredefinicaoEmail => ({
  id, modelo, nome: id, campos: {}, assunto: null, ultimo_uso_em: uso, atualizado_em: uso, criado_em: uso,
})

describe('predefinições de e-mail', () => {
  it('nome da cópia não repete e não empilha "(cópia)"', () => {
    expect(nomeDaCopia('Prévia 1', ['Prévia 1'])).toBe('Prévia 1 (cópia)')
    expect(nomeDaCopia('Prévia 1', ['Prévia 1', 'Prévia 1 (cópia)'])).toBe('Prévia 1 (cópia 2)')
    expect(nomeDaCopia('Prévia 1 (cópia)', ['Prévia 1', 'Prévia 1 (cópia)'])).toBe('Prévia 1 (cópia 2)')
    expect(nomeDaCopia('prévia 1', ['PRÉVIA 1 (CÓPIA)'])).toBe('prévia 1 (cópia 2)')
    expect(nomeDaCopia('a'.repeat(80), []).length).toBeLessThanOrEqual(80)
  })

  it('move itens para cima e para baixo sem sair da lista', () => {
    expect(moverItem(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c'])
    expect(moverItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b'])
    expect(moverItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c'])
    expect(moverItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c'])
  })

  it('acha a mais recente, de um modelo ou geral', () => {
    const l = [p('a', 'aula', '2026-12-01T10:00:00Z'), p('b', 'comunicado', '2026-12-05T10:00:00Z'), p('c', 'aula', '2026-12-03T10:00:00Z')]
    expect(maisRecente(l)?.id).toBe('b')
    expect(maisRecente(l, 'aula')?.id).toBe('c')
    expect(maisRecente(l, 'lembrete')).toBeUndefined()
    expect(l.map((x) => x.id)).toEqual(['a', 'b', 'c'])
  })

  it('lista vira itens e volta', () => {
    expect(listaParaItens('a\nb')).toEqual(['a', 'b'])
    expect(listaParaItens(undefined)).toEqual([''])
    expect(itensParaLista(['a', 'b'])).toBe('a\nb')
  })
})
