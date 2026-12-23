import { describe, expect, it } from 'vitest'
import {
  TODAS,
  filtrarPorTurma,
  filtroInicial,
  fimDoDia,
  podeAlterarFiltro,
  podeConcederAcesso,
  podeGerenciarTurmas,
  situacaoDoAcesso,
  turmaAtual,
  turmasDoFiltro,
  veTodasAsTurmas,
  type Turma,
} from './turmas'

const turma = (codigo: string, inicio: string): Turma => ({
  id: codigo, codigo, titulo: codigo, inicio, fim: inicio, situacao: 'encerrada', processo_id: null, created_at: '', updated_at: '',
})
const t21 = turma('2026.1', '2026-01-01')
const t22 = turma('2026.2', '2026-07-01')
const t27 = turma('2027.1', '2027-01-01')

describe('turmas', () => {
  it('a turma atual é a mais nova, mesmo fora de ordem', () => {
    expect(turmaAtual([t22, t27, t21])?.codigo).toBe('2027.1')
    expect(turmaAtual([])).toBeUndefined()
  })

  it('o filtro de uma turma mostra a turma e o conteúdo geral', () => {
    const itens = [{ id: 'a', turma_id: '2026.1' }, { id: 'b', turma_id: '2026.2' }, { id: 'c', turma_id: null }, { id: 'd' }]
    expect(filtrarPorTurma(itens, '2026.2').map((i) => i.id)).toEqual(['b', 'c', 'd'])
    expect(filtrarPorTurma(itens, TODAS)).toHaveLength(4)
  })

  it('quem tem cargo abre na turma atual; membro abre em todas', () => {
    expect(filtroInicial(true, t22)).toBe('2026.2')
    expect(filtroInicial(false, t22)).toBe(TODAS)
    expect(filtroInicial(true, undefined)).toBe(TODAS)
  })

  it('o membro só tem no filtro as turmas do próprio conteúdo', () => {
    expect(turmasDoFiltro([t21, t22, t27], false, new Set(['2026.2'])).map((t) => t.codigo)).toEqual(['2026.2'])
    expect(turmasDoFiltro([t21, t22, t27], true, new Set()).map((t) => t.codigo)).toEqual(['2027.1', '2026.2', '2026.1'])
  })

  it('permissões repetem as do banco', () => {
    const dirMkt = [{ cargo: 'diretor' as const, area_id: 'marketing' as const }]
    const colAdm = [{ cargo: 'colaborador' as const, area_id: 'administrativo' as const }]
    const colMkt = [{ cargo: 'colaborador' as const, area_id: 'marketing' as const }]
    expect(podeGerenciarTurmas(false, dirMkt)).toBe(true)
    expect(podeGerenciarTurmas(false, colAdm)).toBe(true)
    expect(podeGerenciarTurmas(false, colMkt)).toBe(false)
    expect(podeGerenciarTurmas(false, [])).toBe(false)
    expect(podeConcederAcesso(false, dirMkt)).toBe(true)
    expect(podeConcederAcesso(false, colAdm)).toBe(false)
    expect(podeConcederAcesso(true, [])).toBe(true)
    expect(podeAlterarFiltro(false, dirMkt)).toBe(false)
    expect(podeAlterarFiltro(false, [{ cargo: 'presidente', area_id: null }])).toBe(true)
    expect(veTodasAsTurmas(false, colMkt)).toBe(true)
    expect(veTodasAsTurmas(false, [])).toBe(false)
  })

  it('situação do acesso extra: ativo, vencido ou revogado', () => {
    const agora = new Date('2027-01-10T12:00:00Z')
    expect(situacaoDoAcesso({ revogado_em: null, expira_em: null }, agora)).toBe('ativo')
    expect(situacaoDoAcesso({ revogado_em: null, expira_em: '2027-02-01T00:00:00Z' }, agora)).toBe('ativo')
    expect(situacaoDoAcesso({ revogado_em: null, expira_em: '2027-01-01T00:00:00Z' }, agora)).toBe('vencido')
    expect(situacaoDoAcesso({ revogado_em: '2027-01-05T00:00:00Z', expira_em: null }, agora)).toBe('revogado')
  })

  it('validade vazia vira sem validade', () => {
    expect(fimDoDia('')).toBeNull()
    expect(fimDoDia('2027-03-10')).toMatch(/^2027-03-1/)
  })
})
