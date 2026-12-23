/**
 * Certificados (AUTO-02): texto com variáveis, horas e desenho do PDF no navegador.
 * O PDF é desenhado na hora com `pdf-lib` (import dinâmico: só baixa ao gerar ou pré-visualizar) e não é guardado.
 * O que fica no banco é só o registro da emissão (tabela `certificados`).
 */
import type { Cargo } from '@/lib/quadro'

export const HORAS_PADRAO = '2'
export const TEXTO_PADRAO =
  'Certificamos que {nome} participou da atividade "{atividade}", realizada em {data}, promovida pelo LIDA — Laboratório de Inteligência e Direito Aplicado (PUC-SP), com carga horária de {horas}.'
export const VARIAVEIS = ['{nome}', '{atividade}', '{data}', '{horas}'] as const

/** Cadastra e remove assinaturas e fundos: presidente, admin (cargo) e admin do painel. Mesma regra do banco (pode_gerir_certificados). */
export const podeGerirCertificados = (adminDoPainel: boolean, cargos: Pick<Cargo, 'cargo'>[]) =>
  adminDoPainel || cargos.some((c) => c.cargo === 'admin' || c.cargo === 'presidente')

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "2026-08-01" → "1 de agosto de 2026" (sem passar por Date: não sofre com fuso). */
export function dataPorExtenso(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  if (!a || !m || !d) return iso
  return `${d} de ${MESES[m - 1]} de ${a}`
}

/** "2" → 2; aceita vírgula; de 0,5 a 200, uma casa decimal. Fora disso: null. */
export function lerHoras(texto: string): number | null {
  const n = Number(texto.trim().replace(',', '.'))
  if (!Number.isFinite(n) || n < 0.5 || n > 200) return null
  return Math.round(n * 10) / 10
}

export function formatarHoras(h: number): string {
  return `${h.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${h === 1 ? 'hora' : 'horas'}`
}

export interface ValoresDoTexto {
  nome: string
  atividade: string
  data: string // ISO
  horas: number
}

/** Troca {nome}, {atividade}, {data} e {horas} (sem diferenciar maiúscula). O resto fica como foi escrito. */
export function preencherTexto(texto: string, v: ValoresDoTexto): string {
  const mapa: Record<string, string> = {
    nome: v.nome,
    atividade: v.atividade,
    data: dataPorExtenso(v.data),
    horas: formatarHoras(v.horas),
  }
  return texto.replace(/\{(nome|atividade|data|horas)\}/gi, (_, k: string) => mapa[k.toLowerCase()])
}

export interface AssinaturaPdf {
  nome: string
  cargo: string
  imagem: Uint8Array | null
}
export interface ItemPdf extends ValoresDoTexto {
  /** Sem código = pré-visualização. */
  codigo?: string
}
export interface OpcoesPdf {
  texto: string
  assinaturas: AssinaturaPdf[]
  /** Imagem de fundo enviada; sem ela, desenha o fundo padrão do LIDA. */
  fundo: Uint8Array | null
  /** Imagens públicas do site (logo e mascote), usadas só no fundo padrão. */
  logo: Uint8Array | null
  mascote: Uint8Array | null
}

// Cores do site (index.css): navy, gold, cream
const COR = {
  navy: [0.14, 0.27, 0.44],
  navyDeep: [0.04, 0.07, 0.16],
  gold: [0.8, 0.67, 0.47],
  goldDark: [0.72, 0.56, 0.28],
  cream: [0.97, 0.96, 0.93],
} as const

const epng = (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47

/**
 * Reduz a imagem antes de embutir: o PDF é desenhado uma vez por página, mas a imagem entra uma só vez no arquivo.
 * `jpeg` converte para JPEG (fundo sem transparência); senão mantém PNG (assinatura, logo e mascote têm transparência).
 * Sem canvas (testes) ou se falhar, devolve a original.
 */
export async function reduzirImagem(bytes: Uint8Array, maiorLado: number, jpeg = false): Promise<Uint8Array> {
  try {
    if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return bytes
    const bmp = await createImageBitmap(new Blob([bytes.slice().buffer]))
    const k = Math.min(1, maiorLado / Math.max(bmp.width, bmp.height))
    if (k === 1 && !jpeg) return bytes
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(bmp.width * k))
    c.height = Math.max(1, Math.round(bmp.height * k))
    const x = c.getContext('2d')
    if (!x) return bytes
    if (jpeg) {
      x.fillStyle = '#fff'
      x.fillRect(0, 0, c.width, c.height)
    }
    x.drawImage(bmp, 0, 0, c.width, c.height)
    bmp.close()
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, jpeg ? 'image/jpeg' : 'image/png', 0.85))
    if (!blob) return bytes
    const novo = new Uint8Array(await blob.arrayBuffer())
    return novo.length < bytes.length || jpeg ? novo : bytes
  } catch {
    return bytes
  }
}

/** Devolve o PDF com uma página por item. */
export async function gerarPdf(itens: ItemPdf[], op: OpcoesPdf): Promise<Uint8Array> {
  if (itens.length === 0) throw new Error('Nenhum certificado para gerar')
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const cor = (c: readonly number[]) => rgb(c[0], c[1], c[2])
  const doc = await PDFDocument.create()
  doc.setTitle('Certificado LIDA')
  doc.setCreator('Site LIDA')
  const normal = await doc.embedFont(StandardFonts.TimesRoman)
  const negrito = await doc.embedFont(StandardFonts.TimesRomanBold)
  const italico = await doc.embedFont(StandardFonts.TimesRomanItalic)
  const embutir = (b: Uint8Array) => (epng(b) ? doc.embedPng(b) : doc.embedJpg(b))
  // cada imagem entra uma vez no arquivo e as páginas só a desenham de novo; antes, reduz o tamanho
  const fundo = op.fundo ? await embutir(await reduzirImagem(op.fundo, 2000, true)) : null
  const logo = !fundo && op.logo ? await embutir(await reduzirImagem(op.logo, 300)) : null
  const mascote = !fundo && op.mascote ? await embutir(await reduzirImagem(op.mascote, 600)) : null
  const imagensAssin = await Promise.all(op.assinaturas.map(async (a) => (a.imagem ? embutir(await reduzirImagem(a.imagem, 600)) : null)))

  // Fontes padrão só escrevem Latin-1: o que não couber vira "?" em vez de quebrar a geração
  const seguro = (f: typeof normal, t: string) => {
    try {
      f.widthOfTextAtSize(t, 10)
      return t
    } catch {
      return [...t].map((ch) => { try { f.widthOfTextAtSize(ch, 10); return ch } catch { return '?' } }).join('')
    }
  }

  const L = 841.89
  const A = 595.28
  let feitos = 0
  for (const item of itens) {
    // devolve o controle à aba de vez em quando (lote grande não congela a tela)
    if (feitos++ % 25 === 24) await new Promise((r) => setTimeout(r))
    const pg = doc.addPage([L, A])
    if (fundo) {
      const k = Math.max(L / fundo.width, A / fundo.height)
      pg.drawImage(fundo, { x: (L - fundo.width * k) / 2, y: (A - fundo.height * k) / 2, width: fundo.width * k, height: fundo.height * k })
    } else {
      pg.drawRectangle({ x: 0, y: 0, width: L, height: A, color: cor(COR.cream) })
      if (mascote) {
        const h = 330
        const w = (mascote.width / mascote.height) * h
        pg.drawImage(mascote, { x: L - w - 40, y: 70, width: w, height: h, opacity: 0.1 })
      }
      pg.drawRectangle({ x: 18, y: 18, width: L - 36, height: A - 36, borderColor: cor(COR.navy), borderWidth: 5 })
      pg.drawRectangle({ x: 28, y: 28, width: L - 56, height: A - 56, borderColor: cor(COR.gold), borderWidth: 1.2 })
      for (const [cx, cy] of [[28, 28], [L - 28, 28], [28, A - 28], [L - 28, A - 28]]) {
        pg.drawRectangle({ x: cx - 5, y: cy - 5, width: 10, height: 10, color: cor(COR.goldDark) })
      }
      if (logo) {
        const h = 70
        pg.drawImage(logo, { x: (L - (logo.width / logo.height) * h) / 2, y: A - 48 - h, width: (logo.width / logo.height) * h, height: h })
      }
    }

    const centro = (t: string, y: number, f: typeof normal, tam: number, c: readonly number[]) => {
      const s = seguro(f, t)
      pg.drawText(s, { x: (L - f.widthOfTextAtSize(s, tam)) / 2, y, size: tam, font: f, color: cor(c) })
    }
    centro('CERTIFICADO', A - 170, negrito, 40, COR.navy)
    pg.drawRectangle({ x: L / 2 - 40, y: A - 182, width: 80, height: 2, color: cor(COR.goldDark) })

    // Texto: o nome sai em negrito; quebra por palavra
    const marca = '\u0001'
    const preenchido = preencherTexto(op.texto, { ...item, nome: marca })
    const partes = preenchido.split(marca)
    const palavras: { t: string; neg: boolean }[] = []
    partes.forEach((p, i) => {
      for (const w of p.split(/\s+/).filter(Boolean)) palavras.push({ t: w, neg: false })
      if (i < partes.length - 1) for (const w of item.nome.split(/\s+/).filter(Boolean)) palavras.push({ t: w, neg: true })
    })
    const larg = 600
    let tam = 20
    let linhas: { t: string; neg: boolean }[][] = []
    for (; tam >= 11; tam -= 1) {
      linhas = []
      let atual: { t: string; neg: boolean }[] = []
      let usado = 0
      const esp = normal.widthOfTextAtSize(' ', tam)
      for (const w of palavras) {
        const f = w.neg ? negrito : normal
        const lw = f.widthOfTextAtSize(seguro(f, w.t), tam)
        if (atual.length && usado + esp + lw > larg) {
          linhas.push(atual)
          atual = []
          usado = 0
        }
        usado += (atual.length ? esp : 0) + lw
        atual.push(w)
      }
      if (atual.length) linhas.push(atual)
      if (linhas.length * tam * 1.55 <= 170) break
    }
    let y = A - 225
    for (const ln of linhas) {
      const esp = normal.widthOfTextAtSize(' ', tam)
      const total = ln.reduce((s, w, i) => s + (w.neg ? negrito : normal).widthOfTextAtSize(seguro(w.neg ? negrito : normal, w.t), tam) + (i ? esp : 0), 0)
      let x = (L - total) / 2
      for (const w of ln) {
        const f = w.neg ? negrito : normal
        const s = seguro(f, w.t)
        pg.drawText(s, { x, y, size: tam, font: f, color: cor(w.neg ? COR.navy : COR.navyDeep) })
        x += f.widthOfTextAtSize(s, tam) + esp
      }
      y -= tam * 1.55
    }

    // Assinaturas: lado a lado, centralizadas
    const n = op.assinaturas.length
    if (n > 0) {
      const colunas = Math.min(n, 4)
      const largura = Math.min(220, (L - 160) / colunas)
      op.assinaturas.slice(0, 4).forEach((a, i) => {
        const cx = L / 2 + (i - (colunas - 1) / 2) * (largura + 20)
        const img = imagensAssin[i]
        if (img) {
          const k = Math.min(160 / img.width, 62 / img.height)
          pg.drawImage(img, { x: cx - (img.width * k) / 2, y: 112, width: img.width * k, height: img.height * k })
        }
        pg.drawRectangle({ x: cx - largura / 2, y: 108, width: largura, height: 0.8, color: cor(COR.navy) })
        const nome = seguro(negrito, a.nome)
        const cargo = seguro(normal, a.cargo)
        pg.drawText(nome, { x: cx - negrito.widthOfTextAtSize(nome, 11) / 2, y: 93, size: 11, font: negrito, color: cor(COR.navyDeep) })
        pg.drawText(cargo, { x: cx - normal.widthOfTextAtSize(cargo, 10) / 2, y: 80, size: 10, font: normal, color: cor(COR.navy) })
      })
    }

    const origem = typeof window !== 'undefined' ? window.location.origin.replace(/^https?:\/\//, '') : ''
    centro(item.codigo ? `Código de verificação: ${item.codigo}${origem ? ` · ${origem}/verificar/${item.codigo}` : ''}` : 'PRÉ-VISUALIZAÇÃO · sem código', 44, italico, 9, COR.navy)
  }
  return doc.save({ objectsPerTick: 100 })
}
