import { describe, expect, it } from 'vitest'
import { abasDoPainel, podeApagarNaArea, podeEntrarNoPainel, temPoderTotal } from './permissoesConteudo'

const c = (cargo: 'admin' | 'presidente' | 'diretor' | 'colaborador', area_id: string | null = null) => ({ cargo, area_id })

describe('abas do painel por cargo', () => {
  it('admin do painel vê tudo', () => {
    expect(abasDoPainel(true, [])).toContain('dashboard')
    expect(abasDoPainel(true, [])).toContain('comunicados')
    expect(abasDoPainel(true, [])).toHaveLength(11)
  })
  it('membro sem cargo não entra', () => {
    expect(abasDoPainel(false, [])).toEqual([])
    expect(podeEntrarNoPainel(false, [])).toBe(false)
  })
  it('marketing: eventos e publicações', () => {
    expect(abasDoPainel(false, [c('colaborador', 'marketing')])).toEqual(['publicacoes', 'eventos'])
    expect(abasDoPainel(false, [c('diretor', 'marketing')])).toEqual(['publicacoes', 'eventos'])
  })
  it('acadêmico: calendário, materiais e reuniões', () => {
    expect(abasDoPainel(false, [c('colaborador', 'academico')])).toEqual(['calendario', 'materiais', 'reunioes'])
  })
  it('administrativo: membros e processo seletivo', () => {
    expect(abasDoPainel(false, [c('diretor', 'administrativo')])).toEqual(['membros', 'processo-seletivo'])
  })
  it('tecnologia e parcerias não editam conteúdo', () => {
    expect(podeEntrarNoPainel(false, [c('diretor', 'tecnologia')])).toBe(false)
    expect(podeEntrarNoPainel(false, [c('colaborador', 'parcerias')])).toBe(false)
  })
  it('duas áreas somam as abas', () => {
    expect(abasDoPainel(false, [c('colaborador', 'marketing'), c('colaborador', 'academico')])).toEqual([
      'publicacoes', 'eventos', 'calendario', 'materiais', 'reunioes',
    ])
  })
  it('presidente vê tudo no painel, inclusive comunicados e resumo', () => {
    const abas = abasDoPainel(false, [c('presidente')])
    expect(abas).toHaveLength(11)
    expect(abas).toContain('comunicados')
    expect(abas).toContain('dashboard')
    expect(temPoderTotal(false, [c('presidente')])).toBe(true)
    expect(temPoderTotal(false, [c('presidente'), c('diretor', 'marketing')])).toBe(true)
  })
  it('cargo de admin sozinho vê as três áreas e eixos, não o resto', () => {
    const abas = abasDoPainel(false, [c('admin')])
    expect(abas).toContain('eixos')
    expect(abas).toContain('processo-seletivo')
    expect(abas).not.toContain('comunicados')
    expect(abas).not.toContain('dashboard')
    expect(temPoderTotal(false, [c('admin')])).toBe(false)
  })
  it('diretor e colaborador não têm poder total', () => {
    expect(temPoderTotal(false, [c('diretor', 'marketing')])).toBe(false)
    expect(temPoderTotal(false, [c('colaborador', 'academico')])).toBe(false)
    expect(temPoderTotal(false, [])).toBe(false)
  })
  it('apagar de vez: só diretor da área, presidente e admin', () => {
    expect(podeApagarNaArea(false, [c('colaborador', 'marketing')], 'marketing')).toBe(false)
    expect(podeApagarNaArea(false, [c('diretor', 'marketing')], 'marketing')).toBe(true)
    expect(podeApagarNaArea(false, [c('diretor', 'marketing')], 'academico')).toBe(false)
    expect(podeApagarNaArea(false, [c('presidente')], 'administrativo')).toBe(true)
    expect(podeApagarNaArea(false, [c('admin')], 'academico')).toBe(true)
    expect(podeApagarNaArea(true, [], 'academico')).toBe(true)
    expect(podeApagarNaArea(false, [], 'academico')).toBe(false)
  })
  it('colaborador não vê eixos nem comunicados', () => {
    const abas = abasDoPainel(false, [c('colaborador', 'marketing')])
    expect(abas).not.toContain('eixos')
    expect(abas).not.toContain('comunicados')
  })
})
