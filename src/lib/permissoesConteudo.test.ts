import { describe, expect, it } from 'vitest'
import { abasDoPainel, podeEntrarNoPainel } from './permissoesConteudo'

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
  it('admin e presidente (cargos) veem as três áreas e eixos, mas não comunicados', () => {
    for (const cargo of [c('admin'), c('presidente')]) {
      const abas = abasDoPainel(false, [cargo])
      expect(abas).toContain('eixos')
      expect(abas).toContain('processo-seletivo')
      expect(abas).not.toContain('comunicados')
      expect(abas).not.toContain('dashboard')
    }
  })
  it('colaborador não vê eixos nem comunicados', () => {
    const abas = abasDoPainel(false, [c('colaborador', 'marketing')])
    expect(abas).not.toContain('eixos')
    expect(abas).not.toContain('comunicados')
  })
})
