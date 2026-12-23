import { describe, expect, it } from 'vitest'
import { LADO_FOTO, ladoFinal, recorteQuadrado, validarArquivoImagem } from './imagemEmail'

describe('imagem do e-mail', () => {
  it('aceita só PNG e JPG de até 2 MB', () => {
    expect(validarArquivoImagem({ type: 'image/png', size: 1000 })).toBeNull()
    expect(validarArquivoImagem({ type: 'image/jpeg', size: 2 * 1024 * 1024 })).toBeNull()
    expect(validarArquivoImagem({ type: 'image/jpeg', size: 2 * 1024 * 1024 + 1 })).toContain('2 MB')
    expect(validarArquivoImagem({ type: 'image/gif', size: 10 })).toContain('PNG ou JPG')
    expect(validarArquivoImagem({ type: 'image/svg+xml', size: 10 })).toContain('PNG ou JPG')
    expect(validarArquivoImagem({ type: 'application/pdf', size: 10 })).toContain('PNG ou JPG')
    expect(validarArquivoImagem({ type: 'image/png', size: 0 })).toContain('vazio')
  })

  it('recorta o quadrado central', () => {
    expect(recorteQuadrado(1000, 500)).toEqual({ x: 250, y: 0, lado: 500 })
    expect(recorteQuadrado(400, 900)).toEqual({ x: 0, y: 250, lado: 400 })
    expect(recorteQuadrado(300, 300)).toEqual({ x: 0, y: 0, lado: 300 })
  })

  it('reduz até o lado máximo e nunca amplia', () => {
    expect(ladoFinal(3000)).toBe(LADO_FOTO)
    expect(ladoFinal(100)).toBe(100)
    expect(ladoFinal(0)).toBe(1)
  })
})
