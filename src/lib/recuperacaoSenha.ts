import { supabase } from '@/lib/supabase'
import { linkDeAcesso } from '@/lib/linkDeAcesso'

// Guarda de qual usuário veio o link de recuperação aberto nesta aba.
// Estar logado não basta para usar a tela de nova senha.
const CHAVE = 'lida:recuperacao-senha'

const linkProcessado = (async () => {
  const { error } = await supabase.auth.initialize()
  // Sem link na URL (ex.: página recarregada), mantém o que já estava guardado
  if (!linkDeAcesso.veioDeLink) return

  sessionStorage.removeItem(CHAVE)
  if (error || !linkDeAcesso.deRecuperacao) return

  const { data: { session } } = await supabase.auth.getSession()
  if (session) sessionStorage.setItem(CHAVE, session.user.id)
})()

supabase.auth.onAuthStateChange((evento) => {
  if (evento === 'SIGNED_OUT') sessionStorage.removeItem(CHAVE)
})

export async function podeRedefinirSenha() {
  await linkProcessado
  const { data: { session } } = await supabase.auth.getSession()
  return !!session && sessionStorage.getItem(CHAVE) === session.user.id
}

export function encerrarRecuperacao() {
  sessionStorage.removeItem(CHAVE)
}
