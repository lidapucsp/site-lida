// MAIL-03: foto do professor para o e-mail. Confere o arquivo, recorta em quadrado e reduz no navegador,
// e envia para o bucket público "email-imagens" (só quem envia comunicados consegue gravar; ver a migration MAIL-03).

export const BUCKET_IMAGENS_EMAIL = 'email-imagens'
export const LIMITE_BYTES_IMAGEM = 2 * 1024 * 1024
export const TIPOS_IMAGEM = ['image/png', 'image/jpeg']
/** Lado da foto quadrada enviada (a foto aparece com 80 px no e-mail; o dobro e mais deixa nítida em tela de alta resolução) */
export const LADO_FOTO = 320

/** Devolve a mensagem de erro (em português) ou null se o arquivo pode ser usado. */
export function validarArquivoImagem(arq: { type: string; size: number; name?: string }): string | null {
  if (!TIPOS_IMAGEM.includes(arq.type)) return 'Use uma imagem PNG ou JPG.'
  if (arq.size <= 0) return 'O arquivo está vazio.'
  if (arq.size > LIMITE_BYTES_IMAGEM) return 'A imagem passa de 2 MB. Escolha uma menor.'
  return null
}

/** Quadrado central (recorte "cover") da imagem original: origem e lado, em pixels. */
export function recorteQuadrado(largura: number, altura: number): { x: number; y: number; lado: number } {
  const lado = Math.min(largura, altura)
  return { x: Math.floor((largura - lado) / 2), y: Math.floor((altura - lado) / 2), lado }
}

/** Lado final: nunca amplia a imagem. */
export function ladoFinal(ladoOriginal: number, maximo = LADO_FOTO): number {
  return Math.max(1, Math.min(ladoOriginal, maximo))
}

/** Recorta em quadrado e reduz para JPEG (fundo branco, para PNG com transparência). */
export async function reduzirFoto(arq: File): Promise<Blob> {
  const bmp = await createImageBitmap(arq)
  try {
    const { x, y, lado } = recorteQuadrado(bmp.width, bmp.height)
    const final = ladoFinal(lado)
    const canvas = document.createElement('canvas')
    canvas.width = final
    canvas.height = final
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Seu navegador não conseguiu preparar a imagem.')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, final, final)
    ctx.drawImage(bmp, x, y, lado, lado, 0, 0, final, final)
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.86))
    if (!blob) throw new Error('Não foi possível reduzir a imagem.')
    return blob
  } finally {
    bmp.close()
  }
}

/** Valida, reduz e envia. Devolve o endereço público (https) da foto. */
export async function enviarFotoEmail(arq: File): Promise<string> {
  const erro = validarArquivoImagem(arq)
  if (erro) throw new Error(erro)
  let blob: Blob
  try {
    blob = await reduzirFoto(arq)
  } catch (e) {
    throw new Error(e instanceof Error && e.message ? e.message : 'Não foi possível ler a imagem. Tente outro arquivo.')
  }
  const { supabase } = await import('@/lib/supabase') // só aqui, para as regras puras acima rodarem sem ligar ao Supabase
  const caminho = `fotos/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(BUCKET_IMAGENS_EMAIL).upload(caminho, blob, { contentType: 'image/jpeg', upsert: false })
  if (error) {
    console.error('[EMAIL-IMAGEM]', error)
    throw new Error('Não foi possível enviar a foto. Confira sua conexão e se você tem permissão para enviar e-mails.')
  }
  return supabase.storage.from(BUCKET_IMAGENS_EMAIL).getPublicUrl(caminho).data.publicUrl
}
