import { describe, expect, it } from 'vitest'
import { contar, filtrar, podeGerirTermos, textoDePendentes, turmasDosTermos, validarLinkTermo, validarMotivo, type Termo } from './termos'

const cargo = (c: 'admin' | 'presidente' | 'diretor' | 'colaborador', area: string | null = null) => ({ cargo: c, area_id: area }) as never
const t = (nome: string, estado: Termo['estado'], processo = 'p1'): Termo => ({
  aprovado_id: nome, processo_id: processo, turma_codigo: processo === 'p1' ? '2026.2' : null, turma_titulo: processo === 'p1' ? 'Turma 2026.2' : 'Turma 2026.1',
  periodo: '2026.2', nome, estado, link_termo: estado === 'entregue' ? 'https://drive.google.com/x' : null, entregue_em: null,
  dispensa_motivo: estado === 'dispensado' ? 'veterano' : null, atualizado_por: null, atualizado_em: null,
})

describe('termos de adesão', () => {
  it('quem gerencia: Administrativo, presidente, admin', () => {
    expect(podeGerirTermos(false, [])).toBe(false)
    expect(podeGerirTermos(true, [])).toBe(true)
    expect(podeGerirTermos(false, [cargo('colaborador', 'administrativo')])).toBe(true)
    expect(podeGerirTermos(false, [cargo('diretor', 'administrativo')])).toBe(true)
    expect(podeGerirTermos(false, [cargo('presidente')])).toBe(true)
    expect(podeGerirTermos(false, [cargo('admin')])).toBe(true)
    expect(podeGerirTermos(false, [cargo('diretor', 'academico')])).toBe(false)
    expect(podeGerirTermos(false, [cargo('diretor', 'marketing'), cargo('colaborador', 'tecnologia')])).toBe(false)
  })
  it('link: só https, sem espaço', () => {
    expect(validarLinkTermo('https://drive.google.com/a').ok).toBe(true)
    expect(validarLinkTermo('  https://drive.google.com/a  ')).toEqual({ ok: true, valor: 'https://drive.google.com/a' })
    for (const ruim of ['', 'http://x.com/a', 'javascript:alert(1)', 'ftp://x.com', 'https://x.com/a b', 'drive.google.com/a', 'https://x.com/' + 'a'.repeat(500)])
      expect(validarLinkTermo(ruim).ok).toBe(false)
  })
  it('motivo da dispensa', () => {
    expect(validarMotivo('  ab ').ok).toBe(false)
    expect(validarMotivo('veterano')).toEqual({ ok: true, valor: 'veterano' })
    expect(validarMotivo('x'.repeat(301)).ok).toBe(false)
  })
  const lista = [t('Bia', 'pendente'), t('Ana', 'entregue'), t('Caio', 'dispensado'), t('Édson', 'pendente'), t('Dora', 'pendente', 'p2')]
  it('contadores e filtros', () => {
    expect(contar(lista.slice(0, 4))).toEqual({ total: 4, pendente: 2, entregue: 1, dispensado: 1 })
    expect(filtrar(lista, { turma: 'p1', estado: 'pendente', busca: '' }).map((x) => x.nome)).toEqual(['Bia', 'Édson'])
    expect(filtrar(lista, { turma: 'todas', estado: 'todos', busca: 'EDSON' }).map((x) => x.nome)).toEqual(['Édson'])
    expect(filtrar(lista, { turma: 'p2', estado: 'todos', busca: '' }).map((x) => x.nome)).toEqual(['Dora'])
  })
  it('turmas e rótulos', () => {
    expect(turmasDosTermos(lista)).toEqual([
      { id: 'p1', rotulo: 'Turma 2026.2', total: 4 },
      { id: 'p2', rotulo: 'Turma 2026.1', total: 1 },
    ])
  })
  it('texto de pendentes: só nomes em ordem, sem link nem motivo', () => {
    const txt = textoDePendentes(lista.slice(0, 4), 'Turma 2026.2', new Date(2026, 11, 23))
    expect(txt).toBe('Termos de adesão pendentes (Turma 2026.2), em 23/12/2026: faltam 2 de 3.\n- Bia\n- Édson')
    expect(txt).not.toMatch(/https|veterano/)
    expect(textoDePendentes([t('Ana', 'entregue')], 'X', new Date(2026, 11, 23))).toMatch(/nenhum pendente/)
  })
})
