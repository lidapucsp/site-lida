# Recuperação de senha: o que configurar no Supabase

Fazer no painel do Supabase (https://supabase.com/dashboard), no projeto do site.
Sem os passos 1 e 2 a recuperação de senha **não funciona para os membros**.

## 1. Endereços (Authentication > URL Configuration)

- **Site URL:** `https://site-lida.vercel.app`
- **Redirect URLs** (botão *Add URL*), adicionar as duas:
  - `https://site-lida.vercel.app/redefinir-senha`
  - `http://localhost:8080/redefinir-senha` (para testar no computador)

Se o site ganhar outro domínio, repetir aqui com o endereço novo.

## 2. SMTP próprio é obrigatório (Authentication > Emails > SMTP Settings)

O serviço de e-mail que vem com o Supabase é só para teste: envia apenas para quem é da
equipe do projeto no Supabase e cerca de **2 e-mails por hora** no projeto inteiro.
Os membros não receberiam nada.

Dá para usar o mesmo Gmail que o site já usa nos outros e-mails:

1. Na conta Google desse Gmail, com a verificação em duas etapas ligada, criar uma
   **senha de app** em https://myaccount.google.com/apppasswords (uma nova, só para isso).
2. No Supabase, ligar **Enable Custom SMTP** e preencher:

| Campo | Valor |
|---|---|
| Sender email | o endereço do Gmail |
| Sender name | `LIDA PUC-SP` |
| Host | `smtp.gmail.com` |
| Port | `465` |
| Username | o endereço do Gmail |
| Password | a senha de app (não é a senha normal da conta) |

3. Salvar.

## 3. Limites (Authentication > Rate Limits)

Com SMTP próprio, o Supabase começa com **30 e-mails por hora**, o que basta para o grupo.
Há também um intervalo mínimo (cerca de 60 segundos) entre dois pedidos da mesma pessoa.
O Gmail comum tem limite próprio, de algumas centenas por dia, somado aos outros e-mails do site.

## 4. Modelo do e-mail (Authentication > Emails > Templates > Reset password)

Fazer depois do passo 2 (no plano gratuito, o Supabase pode bloquear a edição enquanto
não houver SMTP próprio).

**Subject:**

```
LIDA: crie uma nova senha
```

**Body:**

```html
<h2>Crie uma nova senha</h2>
<p>Olá!</p>
<p>Recebemos um pedido para trocar a senha da sua conta na Área de Membros do LIDA.</p>
<p><a href="{{ .ConfirmationURL }}">Criar nova senha</a></p>
<p>O link vale por tempo limitado e só pode ser usado uma vez.</p>
<p>Se você não fez esse pedido, ignore este e-mail: sua senha continua a mesma.</p>
<p>LIDA · Laboratório de Inteligência Artificial Aplicada no Direito · PUC-SP</p>
```

Não apagar nem alterar o `{{ .ConfirmationURL }}`.

A validade do link fica em Authentication > Sign In / Providers > Email
(*Email OTP Expiration*). O padrão é 3600 segundos (1 hora).

## 5. Testar (depois de publicar)

1. Abrir https://site-lida.vercel.app/login no celular e tocar em **Esqueci minha senha**.
2. Pedir o link para o **seu próprio** e-mail.
3. Abrir o e-mail, tocar no link, definir a senha nova e entrar com ela.
4. Tocar de novo no mesmo link: deve aparecer "Link inválido ou expirado".

Se o link do e-mail da faculdade já chegar "expirado" no primeiro toque, provavelmente o
filtro de segurança do e-mail abriu o link antes da pessoa. Avisar a TI: a solução é
trocar o link por um código digitado na tela.
