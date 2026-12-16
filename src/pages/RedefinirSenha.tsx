import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { encerrarRecuperacao, podeRedefinirSenha } from '@/lib/recuperacaoSenha'
import { TelaAcesso } from '@/components/layout/TelaAcesso'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { CheckCircle2, Eye, EyeOff, KeyRound, Link2Off, Loader2 } from 'lucide-react'

type Etapa = 'verificando' | 'invalido' | 'formulario' | 'concluido'

const TAMANHO_MINIMO = 6 // mesmo mínimo da aba Perfil

const TEXTOS: Record<Etapa, { titulo: string; descricao: string }> = {
  verificando: { titulo: 'Nova senha', descricao: 'Conferindo seu link...' },
  invalido: { titulo: 'Link inválido ou expirado', descricao: 'Não foi possível usar este link' },
  formulario: { titulo: 'Nova senha', descricao: 'Escolha a senha que você vai usar para entrar' },
  concluido: { titulo: 'Senha alterada', descricao: 'Tudo certo com a sua conta' },
}

const ICONES = {
  verificando: KeyRound,
  invalido: Link2Off,
  formulario: KeyRound,
  concluido: CheckCircle2,
}

export default function RedefinirSenha() {
  const navigate = useNavigate()
  const [etapa, setEtapa] = useState<Etapa>('verificando')
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [mostrar, setMostrar] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    podeRedefinirSenha()
      .then((pode) => setEtapa(pode ? 'formulario' : 'invalido'))
      .catch((err) => {
        console.error('[SENHA] Erro ao conferir o link:', err)
        setEtapa('invalido')
      })
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (senha.length < TAMANHO_MINIMO) {
      setError(`A senha deve ter no mínimo ${TAMANHO_MINIMO} caracteres.`)
      return
    }
    if (senha !== confirmacao) {
      setError('As senhas não coincidem.')
      return
    }

    setLoading(true)

    // Confere de novo: a sessão pode ter mudado em outra aba
    if (!(await podeRedefinirSenha())) {
      setLoading(false)
      setEtapa('invalido')
      return
    }

    const { error: updateError } = await supabase.auth.updateUser({ password: senha })

    if (updateError) {
      console.error('[SENHA] Erro ao salvar a nova senha:', updateError)
      setLoading(false)
      if (updateError.code === 'same_password') {
        setError('A nova senha precisa ser diferente da atual.')
      } else if (updateError.code === 'weak_password') {
        setError('Senha muito fraca. Use uma senha mais longa, misturando letras e números.')
      } else if (updateError.status === 401 || updateError.status === 403) {
        encerrarRecuperacao()
        setEtapa('invalido')
      } else {
        setError('Não foi possível salvar a nova senha. Tente novamente.')
      }
      return
    }

    // Sai de todos os aparelhos: a pessoa entra de novo com a senha nova
    encerrarRecuperacao()
    await supabase.auth.signOut()
    setLoading(false)
    setEtapa('concluido')
  }

  const handleCancelar = async () => {
    // O link de recuperação deixa a pessoa logada; desistir também encerra essa sessão
    encerrarRecuperacao()
    await supabase.auth.signOut({ scope: 'local' })
    navigate('/login')
  }

  return (
    <TelaAcesso
      selo="Comunidade LIDA"
      icone={ICONES[etapa]}
      titulo={TEXTOS[etapa].titulo}
      descricao={TEXTOS[etapa].descricao}
    >
      {etapa === 'verificando' && (
        <div className="flex justify-center py-6" role="status" aria-label="Carregando">
          <Loader2 className="w-10 h-10 animate-spin text-gold" />
        </div>
      )}

      {etapa === 'invalido' && (
        <div className="space-y-4">
          <Alert variant="destructive">
            <AlertDescription>
              O link de nova senha vale por pouco tempo e só pode ser usado uma vez. Peça um novo
              e abra o e-mail mais recente.
            </AlertDescription>
          </Alert>
          <Button asChild variant="hero" size="lg" className="w-full btn-sweep">
            <Link to="/esqueci-senha">Pedir novo link</Link>
          </Button>
          <div className="text-center">
            <Button asChild variant="ghost" className="text-navy-light hover:text-navy">
              <Link to="/login">Voltar ao login</Link>
            </Button>
          </div>
        </div>
      )}

      {etapa === 'formulario' && (
        <>
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="nova-senha" className="text-navy font-medium">
                Nova senha
              </Label>
              <div className="relative">
                <Input
                  id="nova-senha"
                  type={mostrar ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder={`Mínimo de ${TAMANHO_MINIMO} caracteres`}
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  disabled={loading}
                  className="border-gold/30 focus:border-gold focus:ring-gold pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                  onClick={() => setMostrar(!mostrar)}
                  disabled={loading}
                  aria-label={mostrar ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {mostrar ? (
                    <EyeOff className="h-4 w-4 text-navy-light" />
                  ) : (
                    <Eye className="h-4 w-4 text-navy-light" />
                  )}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmar-senha" className="text-navy font-medium">
                Repita a nova senha
              </Label>
              <Input
                id="confirmar-senha"
                type={mostrar ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmacao}
                onChange={(e) => setConfirmacao(e.target.value)}
                disabled={loading}
                className="border-gold/30 focus:border-gold focus:ring-gold"
              />
            </div>

            <Button type="submit" variant="hero" size="lg" className="w-full btn-sweep" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Salvando...
                </>
              ) : (
                'Salvar nova senha'
              )}
            </Button>
          </form>

          <div className="mt-6 text-center">
            <Button
              type="button"
              variant="ghost"
              onClick={handleCancelar}
              disabled={loading}
              className="text-navy-light hover:text-navy"
            >
              Cancelar
            </Button>
          </div>
        </>
      )}

      {etapa === 'concluido' && (
        <div className="space-y-4">
          <Alert className="border-gold/30">
            <AlertDescription>Sua senha foi alterada. Entre com a senha nova.</AlertDescription>
          </Alert>
          <Button asChild variant="hero" size="lg" className="w-full btn-sweep">
            <Link to="/login">Ir para o login</Link>
          </Button>
        </div>
      )}
    </TelaAcesso>
  )
}
