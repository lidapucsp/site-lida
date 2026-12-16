/**
 * Partes do site escondidas "por enquanto" (pedido de 16/12/2026).
 * Para religar, troque para `true`. O código e os dados continuam intactos.
 * Só esconde a tela: o acesso no banco continua controlado pelas regras (RLS).
 */
export const RECURSOS: Record<'forum' | 'interesses' | 'chatEcossistema', boolean> = {
  /** Aba Fórum da Área de Membros */
  forum: false,
  /** Aba Interesses da Área de Membros e do Painel Admin */
  interesses: false,
  /** Aba Chat do Ecossistema */
  chatEcossistema: false,
}
