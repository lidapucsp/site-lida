import { describe, expect, it } from 'vitest'
import { dataPorExtenso, formatarHoras, gerarPdf, lerHoras, podeGerirCertificados, preencherTexto, reduzirImagem, TEXTO_PADRAO } from './certificado'

describe('certificado', () => {
  it('troca as variáveis, sem diferenciar maiúscula, e deixa o resto', () => {
    const t = preencherTexto('{NOME} fez {atividade} em {data} ({horas}) {outra}', { nome: 'Ana', atividade: 'Aula 1', data: '2026-08-01', horas: 2 })
    expect(t).toBe('Ana fez Aula 1 em 1 de agosto de 2026 (2 horas) {outra}')
  })
  it('data por extenso não sofre com fuso', () => {
    expect(dataPorExtenso('2026-12-31')).toBe('31 de dezembro de 2026')
    expect(dataPorExtenso('2026-03-05T00:00:00+00:00')).toBe('5 de março de 2026')
  })
  it('lê horas com vírgula e recusa valores fora da faixa', () => {
    expect(lerHoras('2,5')).toBe(2.5)
    expect(lerHoras(' 4 ')).toBe(4)
    expect(lerHoras('0')).toBeNull()
    expect(lerHoras('201')).toBeNull()
    expect(lerHoras('abc')).toBeNull()
    expect(formatarHoras(1)).toBe('1 hora')
    expect(formatarHoras(1.5)).toBe('1,5 horas')
  })
  it('só presidente, admin e admin do painel gerenciam imagens', () => {
    expect(podeGerirCertificados(true, [])).toBe(true)
    expect(podeGerirCertificados(false, [{ cargo: 'presidente' }])).toBe(true)
    expect(podeGerirCertificados(false, [{ cargo: 'diretor' }, { cargo: 'colaborador' }])).toBe(false)
  })
  it('gera um PDF válido com uma página por pessoa, mesmo com caracteres fora do Latin-1', async () => {
    const bytes = await gerarPdf(
      [
        { nome: 'Ana Souza', atividade: 'Aula 1', data: '2026-08-01', horas: 2, codigo: 'ABCD2345' },
        { nome: 'Zoë 李 Teste', atividade: 'Oficina ✓', data: '2026-08-08', horas: 3.5 },
      ],
      { texto: TEXTO_PADRAO, assinaturas: [{ nome: 'Presidente Fictícia', cargo: 'Presidente', imagem: null }], fundo: null, logo: null, mascote: null },
    )
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-')
    const { PDFDocument } = await import('pdf-lib')
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2)
  })
  it('sem canvas (ou imagem ilegível) a redução devolve a imagem original', async () => {
    const lixo = new Uint8Array([1, 2, 3])
    expect(await reduzirImagem(lixo, 600)).toBe(lixo)
    expect(await reduzirImagem(lixo, 600, true)).toBe(lixo)
  })
})
