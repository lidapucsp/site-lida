// Precisa rodar antes de o cliente do Supabase ser criado: ele lê o que vem depois do "#"
// na URL (tokens ou erro do link recebido por e-mail) e em seguida apaga.
export const ROTA_REDEFINIR_SENHA = '/redefinir-senha'

const parametros = new URLSearchParams(window.location.hash.slice(1))

export const linkDeAcesso = {
  veioDeLink: parametros.has('access_token') || parametros.has('error_description'),
  deRecuperacao: parametros.get('type') === 'recovery' && parametros.has('access_token'),
}

// Se o Supabase não aceitar o endereço de retorno, ele manda para a Site URL (página inicial).
// Nesse caso, leva o link de recuperação para a tela certa.
if (linkDeAcesso.deRecuperacao && window.location.pathname !== ROTA_REDEFINIR_SENHA) {
  window.history.replaceState(null, '', ROTA_REDEFINIR_SENHA + window.location.hash)
}
