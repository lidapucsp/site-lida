import { useState } from 'react'
import { Link } from 'react-router-dom'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { ROTA_REDEFINIR_SENHA } from '@/lib/linkDeAcesso'
import { TelaAcesso } from '@/components/layout/TelaAcesso'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Loader2, Mail } from 'lucide-react'

export default function EsqueciSenha() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const { error: envioError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + ROTA_REDEFINIR_SENHA,
    })
    setLoading(false)

    if (envioError) {
      console.error('[SENHA] Erro ao pedir recuperação:', envioError)
      // Só avisa quando o pedido nem chegou ao servidor. Qualquer outra resposta (como o
      // limite de envios) pode acontecer apenas para e-mails cadastrados e entregaria isso.
      if (isAuthRetryableFetchError(envioError) && !envioError.status) {
        setError('Não foi possível conectar. Confira sua internet e tente novamente.')
        return
      }
    }

    setEnviado(true)
  }

  return (
    <TelaAcesso
      selo="Comunidade LIDA"
      icone={Mail}
      titulo={enviado ? 'Confira seu e-mail' : 'Esqueci minha senha'}
      descricao={
        enviado
          ? 'O próximo passo está na sua caixa de entrada'
          : 'Informe o e-mail da sua conta para receber o link de nova senha'
      }
    >
      {enviado ? (
        <div className="space-y-4">
          <Alert className="border-gold/30">
            <AlertDescription>
              Se houver uma conta com o e-mail <strong className="break-all">{email.trim()}</strong>,
              você vai receber um link para criar uma nova senha. Olhe também a caixa de spam.
            </AlertDescription>
          </Alert>
          <Button
            type="button"
            variant="outline"
            className="w-full border-gold/30"
            onClick={() => setEnviado(false)}
          >
            Não chegou? Tentar novamente
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="email" className="text-navy font-medium">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="seu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
              className="border-gold/30 focus:border-gold focus:ring-gold"
            />
          </div>

          <Button type="submit" variant="hero" size="lg" className="w-full btn-sweep" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Enviando...
              </>
            ) : (
              'Enviar link'
            )}
          </Button>
        </form>
      )}

      <div className="mt-6 text-center">
        <Button asChild variant="ghost" className="text-navy-light hover:text-navy">
          <Link to="/login">Voltar ao login</Link>
        </Button>
      </div>
    </TelaAcesso>
  )
}
