import { beforeAll, describe, expect, it } from 'vitest'
import { fimPadrao, montarXlsx, validarLink, inicioPadrao, mensagemDeErro, montarCsv, percentual, podeMarcarPresenca, podeVerPresenca } from './presenca'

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
      [{ aprovado_id: 'a', nome: 'Ana "A"', termo_assinado: true, link_termo: null }],
      [{ id: 'e', titulo: 'Aula 1', data: '2026-08-01' }],
      new Set(['a|e']),
    )
    expect(csv).toContain('"Ana ""A""";"Presente";"1";"100%";"Sim";""')
    expect(csv).toContain('"Aula 1 (01/08/2026)"')
  })
  it('CSV neutraliza fórmulas', () => {
    const csv = montarCsv(
      [
        { aprovado_id: 'a', nome: '=HYPERLINK("x")', termo_assinado: false, link_termo: null },
        { aprovado_id: 'b', nome: '+1', termo_assinado: false, link_termo: null },
        { aprovado_id: 'c', nome: '-2', termo_assinado: false, link_termo: null },
        { aprovado_id: 'd', nome: '@x', termo_assinado: false, link_termo: null },
        { aprovado_id: 'e', nome: '\uFF20x', termo_assinado: false, link_termo: null },
      ],
      [{ id: 'e1', titulo: '=1+1', data: '2026-08-01' }],
      new Set(),
    )
    expect(csv).toContain('"\'=HYPERLINK(""x"")"')
    for (const n of ['\'+1', '\'-2', '\'@x', '\'\uFF20x', '\'=1+1']) expect(csv).toContain(`"${n}`)
    expect(csv).not.toMatch(/;"[=+@-]/)
  })
  it('fim da época e mensagens de erro', () => {
    expect(fimPadrao('2026.2')).toBe('2026-12-31')
    expect(fimPadrao('2027.1')).toBe('2027-06-30')
    expect(fimPadrao('sem período')).toBeNull()
    expect(mensagemDeErro('22023', 'Encontro fora da época da turma')).toContain('outro semestre')
    expect(mensagemDeErro('22023', 'Turma não publicada')).toContain('não foi publicada')
    expect(mensagemDeErro('42501', undefined)).toContain('permissão')
    expect(mensagemDeErro(undefined, undefined)).toContain('Tente de novo')
  })
  it('valida o link do termo', () => {
    expect(validarLink('  ')).toEqual({ ok: true, valor: null })
    expect(validarLink('https://drive.google.com/a')).toEqual({ ok: true, valor: 'https://drive.google.com/a' })
    for (const ruim of ['javascript:alert(1)', 'ftp://x.com', 'http://x.com/a', 'https://x.com/a b', 'drive.google.com', 'data:text/html,x'])
      expect(validarLink(ruim).ok).toBe(false)
  })
  // O exceljs é carregado sob demanda (~3,5 s a frio, mais com a máquina ocupada). Carregar aqui, com prazo
  // próprio, tira esse custo do cronômetro do teste, que passa a medir só a geração do arquivo.
  beforeAll(async () => {
    await import('exceljs')
  }, 60000)

  it('Excel: gera um .xlsx de verdade, com texto seguro', async () => {
    const blob = await montarXlsx(
      [{ aprovado_id: 'a', nome: '=1+1', termo_assinado: true, link_termo: 'https://x.com/a' }],
      [{ id: 'e', titulo: 'Aula 1', data: '2026-08-01' }],
      new Set(['a|e']),
    )
    const { default: ExcelJS } = await import('exceljs')
    const livro = new ExcelJS.Workbook()
    await livro.xlsx.load(await blob.arrayBuffer())
    const aba = livro.worksheets[0]
    expect(aba.getRow(2).getCell(1).value).toBe("'=1+1")
    expect(aba.getRow(2).getCell(2).value).toBe('Presente')
    expect(aba.getRow(1).getCell(1).value).toBe('Nome')
  })
})
