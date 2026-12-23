import { describe, expect, it } from 'vitest'
import { inicioPadrao, montarCsv, percentual, podeMarcarPresenca, podeVerPresenca } from './presenca'

const cargo = (c: 'admin' | 'presidente' | 'diretor' | 'colaborador', area: string | null = null) =>
  ({ cargo: c, area_id: area }) as never

describe('presença', () => {
  it('quem vê e quem marca', () => {
    expect(podeVerPresenca(false, [])).toBe(false)
    expect(podeVerPresenca(true, [])).toBe(true)
    expect(podeVerPresenca(false, [cargo('colaborador', 'marketing')])).toBe(true)
    expect(podeMarcarPresenca(false, [cargo('colaborador', 'marketing')])).toBe(false)
    expect(podeMarcarPresenca(false, [cargo('diretor', 'tecnologia')])).toBe(false)
    expect(podeMarcarPresenca(false, [cargo('colaborador', 'academico')])).toBe(true)
    expect(podeMarcarPresenca(false, [cargo('diretor', 'administrativo')])).toBe(true)
    expect(podeMarcarPresenca(false, [cargo('presidente')])).toBe(true)
    expect(podeMarcarPresenca(false, [cargo('admin')])).toBe(true)
  })
  it('início padrão e percentual', () => {
    expect(inicioPadrao('2026.2')).toBe('2026-07-01')
    expect(inicioPadrao('2027.1')).toBe('2027-01-01')
    expect(percentual(1, 3)).toBe(33)
    expect(percentual(1, 0)).toBe(0)
  })
  it('CSV com aspas e totais', () => {
    const csv = montarCsv(
      [{ aprovado_id: 'a', nome: 'Ana "A"', termo_assinado: true }],
      [{ id: 'e', titulo: 'Aula 1', data: '2026-08-01' }],
      new Set(['a|e']),
    )
    expect(csv).toContain('"Ana ""A""";"Presente";"1";"100%";"Sim"')
    expect(csv).toContain('"Aula 1 (01/08/2026)"')
  })
})
