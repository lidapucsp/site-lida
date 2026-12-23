# MAIL-03 — Modelos reutilizáveis (foto, bio, destaques, predefinições)

Em `/admin` → **Comunicados** → **Enviar**, quem não programa preenche o modelo por formulário, vê a prévia e reaproveita o que já preencheu. O envio continua sendo o do MAIL-02 (lotes, tetos, retomada): nada disso mudou.

> Nada foi publicado nem aplicado. Ordem em "Aplicar" abaixo.

## O que o Felipe faz

1. Escolha **Aula da semana**. Se já houve uma, o formulário abre preenchido com a **última predefinição usada** (um aviso diz qual). Sem predefinição, começa vazio.
2. Troque só o que mudou: data, horário, tema, e o bloco **Quem dá a aula** (nome, **foto**, **mini-bio**, LinkedIn), **Onde será** (formato, local, link do Meet), **Conteúdo** (**destaques**: adicionar, remover e subir/descer; link de materiais).
3. **Foto**: botão "Enviar foto do computador" (PNG ou JPG, até 2 MB; o navegador recorta em quadrado, no centro, e reduz para 320 px) ou cole o endereço `https://` de uma imagem.
4. **Prévia**: botões **Celular (375 px)** e **Computador**. É gerada pelo mesmo código que monta o e-mail.
5. **Predefinições** (cartão abaixo do formulário): *Salvar como nova* (dê um nome), *Atualizar* a que está aberta, *Usar*, *Duplicar* (cria a cópia e abre; troque o que mudou e *Atualizar*) e *Excluir*. Todas as pessoas que enviam e-mails (admin e presidente) veem e usam as mesmas predefinições. Elas **não guardam lista de destinatários**.
6. Teste para si, confirmação e envio: como no MAIL-02 (`MAIL-02.md`).

## Onde cada coisa está

| O quê | Onde |
|---|---|
| Campos de cada modelo (rótulo, tipo, limite, grupo), validação, HTML e texto do e-mail | `supabase/functions/_shared/emailModelos.ts` (uma só definição; o formulário, a prévia e a função `send-email` usam a mesma) |
| Tipos de campo novos | `imagem` (https), `lista` (itens de uma linha, `max` itens). Os valores continuam `Record<string,string>`: a lista é guardada com `\n` entre os itens, então o resumo (hash) e a retomada do MAIL-02 não mudam |
| Formulário | `src/components/admin/email/CampoEmail.tsx`, `AdminEnvioEmail.tsx` |
| Predefinições | `src/components/admin/email/PredefinicoesEmail.tsx`, `src/hooks/useModelosEmail.ts`, `src/lib/predefinicoesEmail.ts` |
| Foto | `src/lib/imagemEmail.ts` (valida, recorta, reduz, envia) |
| Banco | `supabase/migrations/20261227000000_mail03_modelos.sql`, reversão e `auditoria/mail-03-confirmar.sql` |

## Validação (no formulário e de novo na função)

- Todo campo `url` e `imagem` só aceita **https** (não aceita `http`, `javascript:`, `data:`, `//...`, endereço com aspas ou espaço). Isso vale para todos os modelos (antes aceitava `http`).
- Limites: texto 200 caracteres, parágrafos 2000, mini-bio 500, lista até 8 itens de 200 caracteres.
- Todo valor é escapado antes de entrar no HTML (nome, bio, itens, endereço da foto); o texto puro não tem HTML.

## Avaliação dos outros modelos

- **Comunicado geral**: ganhou o campo opcional "Lista de pontos" (até 8 itens, aparece como "Em resumo"). Foto não faz sentido nele.
- **Processo seletivo (aprovado / não aprovado)**: não mudou. O texto é fixo e individual, com poucos campos, e a lista de próximos passos já vem pronta. Predefinição vale (por exemplo, a edição e o link), mas lista e foto só atrapalhariam, e são mensagens sensíveis.
- **Convite, Lembrete, Materiais**: sem mudança de campos; usam as predefinições.

## Banco e arquivos

- `public.modelos_email_predefinicoes` (modelo, nome, campos jsonb, assunto, criado_por, datas, `ultimo_uso_em`). RLS: só quem já pode enviar comunicados (`lida_interno.envios_email_le()`: admin do painel e presidente) lê, cria, altera e apaga. Visitante, diretor e membro não veem nada. `criado_por` e `criado_em` não mudam depois de criados.
- Bucket **público** `email-imagens` (público porque o e-mail carrega a foto pelo endereço): 2 MB, só PNG e JPG, escrita só em `fotos/` por quem envia e-mails. **Atenção:** qualquer pessoa com o endereço exato da foto pode vê-la; não envie foto de quem não autorizou o uso. Para tirar uma foto de circulação, apague o arquivo em Storage → email-imagens.

## Aplicar (ordem)

1. SQL no Editor do Supabase: `migrations/20261227000000_mail03_modelos.sql` (depois do MAIL-02), depois `auditoria/mail-03-confirmar.sql` (9 linhas `true`). No Supabase real, confira em Storage que o bucket `email-imagens` existe e está **público**.
2. Função `send-email` (para validar os campos novos): `npx supabase functions deploy send-email`.
3. Site: publicar a branch. Função e site juntos, como no MAIL-02.
4. Mande um teste para si no modelo da aula, com foto, e confira no Gmail (web e app), Outlook e celular, inclusive modo escuro.

Reversão: `reversao/20261227000000_mail03_modelos.sql` (apaga as predefinições; as fotos do bucket são removidas à mão no painel).

## Não verificado

Upload real para o Storage do Supabase (a regra foi testada só no Postgres local, com Storage simulado; o redimensionamento foi testado no navegador); a tela logada com o banco real; a função `send-email` com os campos novos no Deno; aparência da foto e da lista nos clientes de e-mail reais (só no navegador). Em clientes que bloqueiam imagens, a foto some e fica o nome e a bio.
