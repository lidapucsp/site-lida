# MAIL-02 — Disparo de e-mail em HTML pelo site

Em `/admin`, aba **Comunicados**, a coordenação escolhe um modelo, preenche os campos, vê a prévia, manda um teste para si e só então faz o envio real. Os modelos seguem o desenho do MAIL-01 (`modelos.md`).

> Nada disto foi publicado nem aplicado: a função `send-email`, o SQL e o site novo só valem depois que o usuário publicar (ordem abaixo).

## Como usar

1. `/admin` → **Comunicados** → aba **Enviar** (quem vê: admin e presidente, como antes).
2. **Modelo**: Aula da semana, Convite de evento/oficina, Lembrete, Resultado (aprovado / não aprovado), Materiais da aula, Comunicado geral.
3. Preencha os campos (os obrigatórios têm `*`; links precisam começar com `https://`). O assunto é sugerido pelo modelo e pode ser trocado.
4. Confira a **Prévia** (é gerada pelo mesmo código que monta o e-mail real).
5. **Quem recebe**: todos os cadastrados; por cargo (e área); ou lista de e-mails colada (use para turma). Os modelos de **resultado do processo seletivo** só aceitam lista de e-mails (a função recusa os outros), de preferência uma pessoa por envio.
6. **Enviar teste para mim**: manda o e-mail para o endereço da sua conta, com `[TESTE]` no assunto. Entra no log (sem conteúdo), conta no limite diário e tem teto de 10 por hora por pessoa (`EMAIL_TETO_TESTES_HORA`).
7. Marque "Conferi a prévia e o teste", clique **Enviar** e confirme. A tela mostra o progresso. Se o Gmail avisar do limite, a conexão cair ou a página for recarregada, o envio aparece no topo da tela em **Envios para retomar**, com o botão **Retomar** (continua de onde parou, sem repetir quem já recebeu). O conteúdo fica guardado no navegador (localStorage) para isso; se foi limpo, preencha de novo, exatamente igual, e use **Retomar envio**. Trocar de aba do painel não interrompe nada.

Cada pessoa recebe **o seu próprio e-mail** ("Olá, Nome!"), sem ver os endereços das outras. Todo e-mail tem versão em texto puro e rodapé com o motivo do recebimento e o contato.

**Turma**: não há hoje ligação confiável entre os aprovados da turma (`processo_seletivo_aprovados`) e as contas do site, então "turma" não é uma opção automática. Use a lista de e-mails.

## Limites e segurança

| Limite | Padrão | Segredo/variável da função |
|---|---|---|
| Destinatários por envio | 400 | `EMAIL_TETO_POR_ENVIO` (máx. 2000) |
| E-mails nas últimas 24 h (enviados + o que falta enviar dos envios em andamento + testes) | 450 | `EMAIL_TETO_DIARIO` (máx. 2000) |
| E-mails por chamada da função (lote) | 25 | `EMAIL_TAMANHO_LOTE` |
| Pausa entre e-mails | 600 ms | `EMAIL_PAUSA_MS` |
| Tentativas por e-mail (falha temporária, com espera crescente) | 3 | `EMAIL_TENTATIVAS` |
| Tempo máximo por chamada | 90 s | `EMAIL_ORCAMENTO_MS` |

- **Limite do Gmail** (valores de referência, conferir no Google): conta Gmail comum ~500 destinatários/dia; Google Workspace ~2.000/dia. Os tetos acima (450 por padrão) ficam abaixo do limite de uma conta comum. Se a conta for Workspace, suba `EMAIL_TETO_DIARIO`. Se o Gmail recusar mesmo assim (erro de cota), o envio fica **interrompido** e pode ser retomado depois.
- **Falha permanente** (endereço inexistente): registrada com motivo curto e o envio segue. **Falha temporária**: tenta de novo até 3 vezes.
- Quem chama é conferido no servidor (`requireAdmin`: admin ou presidente). Destinatários, limites e conteúdo são validados na função; o navegador só diz *qual* grupo, nunca a lista de endereços (exceto a lista manual, que é validada).
- Todo campo é escapado antes de entrar no HTML; links só `http(s)`; o assunto não aceita quebra de linha.
- **Log** (`envios_email`): modelo, assunto, um resumo (hash) do conteúdo, destinatários (e-mail e primeiro nome), contagens e falhas com motivo. **Não guarda o texto do e-mail nem os campos.** Só admin e presidente leem, e só a função grava.
- O histórico antigo (`comunicados`) continua na aba **Histórico** e não recebe novos registros.
- **Sem duplicar:** antes de mandar qualquer e-mail de um lote, a função reserva o lote no banco (`bloqueado_ate`, por `orçamento + 60 s`); uma segunda chamada ao mesmo tempo recebe 409 e não envia nada. Um envio novo com o mesmo conteúdo de outro ainda em andamento ou interrompido (últimos 30 min) é recusado; quem criou recebe o caminho para retomar. Se a função cair no meio de um lote, a reserva vence sozinha e a retomada pode repetir, no pior caso, os e-mails desse lote que ainda não tinham sido registrados. Uma disputa rara de dois envios iguais criados no mesmo instante é resolvida pelo registro mais antigo.

## Configuração opcional da função (segredos do Supabase)

Já existem: `GMAIL_EMAIL`, `GMAIL_PASSWORD`. Novos (todos opcionais): `EMAIL_CONTATO` (contato no rodapé; padrão: a conta do Gmail), `EMAIL_REPLY_TO` (para onde vão as respostas, ex.: a Coordenação), `SITE_URL` (padrão `https://site-lida.vercel.app`; a logo é `SITE_URL/LIDA-logo-branco.PNG`), `URL_LINKEDIN_LIDA`, mais os tetos da tabela.

```powershell
npx supabase secrets set EMAIL_CONTATO=contato@exemplo.com EMAIL_REPLY_TO=coordenacao@exemplo.com
```

## Ordem de publicação

1. **SQL**: rode `supabase/migrations/20261224000002_mail02_envio.sql` no SQL Editor (depois a consulta `supabase/auditoria/mail-02-confirmar.sql`: todas as linhas devem dar `true`). Reversão: `supabase/reversao/20261224000002_mail02_envio.sql`.
2. **Função** (depois do SQL, porque ela grava na tabela nova):

```powershell
npx supabase functions deploy send-email
```

3. **Site**: publicar esta branch (a tela nova chama a função nova; o site antigo, que manda `assunto` + `mensagem`, **não funciona** com a função nova, então publique função e site juntos).
4. Mande um **teste para você** em cada modelo e confira no Gmail (web e app), Outlook e no celular, inclusive em modo escuro. Só então faça o primeiro envio real.

## Onde está o código

- `supabase/functions/_shared/emailModelos.ts`: modelos, validação, HTML, texto (também usado pela prévia da tela).
- `supabase/functions/_shared/envioEmail.ts`: lotes, tentativas, limites, destinatários, log.
- `supabase/functions/send-email/index.ts`: autenticação, SMTP e banco.
- `src/components/admin/AdminEnvioEmail.tsx` (tela) e `AdminComunicados.tsx` (abas).
- Testes: `src/lib/emailModelos.test.ts`, `src/lib/envioEmail.test.ts` (SMTP e banco simulados) e `supabase/testes/40_mail02_envio.sql`.

## Não verificado

Envio real por SMTP/Gmail e a função rodando no Deno/Supabase (testadas só com simulações em Node); aparência nos clientes de e-mail reais; a tela no navegador logada; os valores atuais dos limites do Gmail. O logo e o contato do rodapé na prévia são de exemplo.
