const entidades: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

/** Faz o texto aparecer literalmente no e-mail, sem virar HTML. */
export function escapeHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => entidades[c])
}

/** Remove quebras de linha de valores usados em cabeçalhos (ex.: assunto). */
export function umaLinha(texto: string): string {
  return texto.replace(/[\r\n]+/g, ' ')
}
