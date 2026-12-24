# Checklist de lançamento — PR `develop` → `main` (QA-01)

Roteiro para o Eduardo seguir **com calma**, antes e depois de abrir o PR. Não precisa ser tudo no mesmo dia: cada parte tem um ponto de parada seguro.

**Como ler**
- `- [ ]` é uma caixa para marcar. Cada item tem **Esperado**: o que você deve ver. Se não for isso, **pare** e vá para a seção "Se algo quebrar" (parte D.7).
- 🔎 **NÃO VERIFIQUEI** = o arquiteto não conseguiu conferir (não tem acesso ao Supabase, à Vercel nem ao Gmail de verdade). Olhe esses com mais atenção.
- Nada aqui apaga dados sozinho. Os SQLs são todos de **acrescentar** (e têm arquivo de reversão).
- Este documento foi escrito em 23/12/2026 a partir do `BACKLOG.md`, do código da `develop` (atualizado em 23/12 com a DOC-01a e a limpeza técnica) e das pastas `supabase/` e `docs/`.

**Caminho da pasta do projeto** (usado nos comandos `notepad`):
`C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida`
Antes de abrir arquivos, deixe essa pasta na branch `develop` e atualizada (`git checkout develop` e `git pull`), senão os arquivos novos não existem lá. Depois do `git pull`, rode `npm install` (o pacote agora se chama `site-lida`, mudança da limpeza técnica CHORE-01) e `npm run build` para ver que compila.

---

## PARTE A — ANTES DE ABRIR O PR

### A.1 Backup novo (obrigatório antes de qualquer SQL)

O único backup registrado é o de 23/12, feito **antes** das mudanças do HIST-03 (ver `docs/backup/REGISTRO-BACKUPS.md`). Faça outro agora.

- [ ] Seguir o passo a passo de `docs/backup/GUIA-BACKUP.md` (cerca de 10 minutos).
  - Esperado: 3 arquivos novos (`lida-AAAA-MM-DD.sql`, `-dados.sql`, `-contagens.txt`), o `.sql` com tamanho maior que zero.
- [ ] Rodar o teste de restauração do guia (não toca na produção).
  - Esperado: as contagens de tabelas batem com o arquivo `-contagens.txt`.
- [ ] Compactar com senha e guardar uma cópia no Drive do LIDA (pasta restrita).
  - Esperado: 2 cópias (computador + Drive). 🔎 O registro de 23/12 diz "cópia no Drive a confirmar".
- [ ] Acrescentar uma linha em `docs/backup/REGISTRO-BACKUPS.md` (sem senha): data, tipo "antes de migration", tamanho, onde está.
- [ ] Anotar os **nomes** (não os valores) dos segredos no cofre de senhas (lista na seção 1.2 do guia).

### A.2 O que já está aplicado em produção (conferência rápida, só leitura)

Segundo o BACKLOG, estas migrations **já foram aplicadas**. Rodar o arquivo de confirmação de cada uma só **lê** o banco e mostra `ok = true` ou `false`. Faça isso uma vez, para garantir que o que o BACKLOG diz é verdade.

Como rodar qualquer confirmação: abra o arquivo com o `notepad`, copie tudo, cole no **SQL Editor** do Supabase e clique em Run.

| Migration (pasta `supabase\migrations`) | Confirmação (pasta `supabase\auditoria`) | Esperado | BACKLOG diz |
|---|---|---|---|
| `20261205000000_seg02_corrige_rls` e `20261205000001_seg02_endurece_rls` | `seg-02-confirmar.sql` | 8 linhas `true` | SEG-02 "8 de 8" |
| `20261206000000_seg03_visibilidade` | `seg-03-confirmar.sql` | 4 linhas `true` | SEG-03 "4 de 4" |
| `20261210000000_site06_participacao_eventos` | `site-06-confirmar.sql` | 2 linhas `true` | no ar 10/12 |
| `20261210000001_site07_categoria_calendario` | `site-07-confirmar.sql` | 2 linhas `true` | no ar 10/12 |
| `20261210000002_perm02_areas_cargos` e `…000003_tar02_quadro_tarefas` | `perm-02-confirmar.sql` | 10 linhas `true` | aplicado 16/12 |
| `20261216000000_site08_evento_organizado` | `site-08-confirmar.sql` | 1 linha `true` | no ar 16/12 |
| `20261217000000_perm05_edicao_por_area` | `perm-05-confirmar.sql` | todas `true` | aplicado 22/12 |
| `20261222000000_reu01_reunioes_internas` | `reu-01-confirmar.sql` | 8 linhas `true` | aplicado |
| `20261222000001_pres01_presenca` | `pres-01-confirmar.sql` | 10 linhas `true` | aplicado 22/12 |
| `20261223000000_reu02_participantes_encaminhamentos` | `reu-02-confirmar.sql` | 5 linhas `true` | aplicado 22/12 |
| `20261224000000_seg04_defeitos_menores` | `seg-04-confirmar.sql` | 8 linhas `true` | aplicado 23/12, "8 ok" |
| `20261224000001_tar04_redistribuicao_prazos` | `tar-04-confirmar.sql` | 5 linhas `true` | aplicado 23/12, "5 ok" |

Abrir cada arquivo (exemplo; troque só o nome do final):

```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\auditoria\seg-02-confirmar.sql"
```

- [ ] Rodei as 12 confirmações acima.
  - Esperado: tudo `true`. Se alguma der `false`, **não aplique as novas ainda**: anote qual e veja "Achados" no fim.
  - 🔎 NÃO VERIFIQUEI: nenhuma foi rodada por mim no Supabase real. A lista "aplicadas" vem só do BACKLOG.

### A.3 Migrations PENDENTES (aplicar nesta ordem, uma por vez)

São **7** (a DOC-01a já está na `develop`). Regras:
- Um arquivo de cada vez, no SQL Editor, **na ordem da tabela**. Depois de cada um, rode a confirmação. Só siga para o próximo se tudo der `true`.
- Cada migration é "idempotente" (rodar duas vezes não estraga), e se uma pré-condição faltar ela **aborta sem mudar nada**, com uma mensagem dizendo o que aplicar antes.

| # | Migration (`supabase\migrations\`) | Precisa que já exista | Confirmação (`supabase\auditoria\`) | Esperado |
|---|---|---|---|---|
| 1 | `20261224000002_mail02_envio.sql` (MAIL-02: registro de envios de e-mail) | PERM-02 | `mail-02-confirmar.sql` | 7 linhas `true` |
| 2 | `20261225000000_hist03_turmas.sql` (HIST-03/04: turmas e acessos extras) | PERM-02, PERM-05, REU-01 | `hist-03-confirmar.sql` | linhas 1 a 13 `true`; a 14 só vira `true` depois de ligar as contas às turmas (D.1) |
| 3 | `20261226000000_auto02_certificados.sql` (AUTO-02: certificados) | PERM-02, PRES-01 | `auto-02-confirmar.sql` | 8 linhas `true` |
| 4 | `20261227000000_mail03_modelos.sql` (MAIL-03: modelos de e-mail e bucket de fotos) | **#1 (MAIL-02)** | `mail-03-confirmar.sql` | 9 linhas `true` (a 8 só vale no Supabase real) |
| 5 | `20261227000001_tar07_aviso_email.sql` (TAR-07: aviso por e-mail de tarefa) | TAR-02 e **#1 (MAIL-02)** | `tar-07-confirmar.sql` | 4 linhas `true` |
| 6 | `20261227000002_hist02_historico.sql` (HIST-02: tela de histórico) | **#2 (HIST-03)** | `hist-02-confirmar.sql` | 5 linhas `true` |
| 7 | `20261228000000_doc01_termos.sql` (DOC-01a: termos de adesão assinados) | PRES-01, **#2 (HIST-03)**, PERM-02 | `doc-01-confirmar.sql` | 9 linhas `true` |

Por que essa ordem: o nome dos arquivos já está na ordem certa. As ligações são: 4 e 5 dependem do 1; 6 e 7 dependem do 2; 3 só depende de coisas já aplicadas.

Comandos para abrir (copie um de cada vez):

**#1 MAIL-02**
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\migrations\20261224000002_mail02_envio.sql"
```
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\auditoria\mail-02-confirmar.sql"
```
- [ ] Aplicada e confirmada. Esperado: 7 linhas `true`. Efeito visível: nenhum ainda (cria a tabela `envios_email`).

**#2 HIST-03 / HIST-04**
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\migrations\20261225000000_hist03_turmas.sql"
```
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\auditoria\hist-03-confirmar.sql"
```
- [ ] Aplicada e confirmada. Esperado: linhas 1 a 13 `true`. A linha 14 pode ficar `false` por enquanto.
- [ ] Se a linha 12 ou 13 der `false`: **pare**. Sobrou uma regra antiga de "leitura aberta" (aulas, materiais ou perfis) e o filtro por turma não valeria. Rode `supabase\auditoria\seg-02-consultas.sql` e procure a regra que sobrou (`SISTEMA_NOVO_BANCO.md`, seção HIST-03).
- [ ] Esta migration **aborta sozinha** se não achar nenhuma regra antiga de leitura aberta em `aulas`, `materiais` ou `profiles` (de propósito). Se abortar, nada mudou: leia a mensagem.
- Esperado do efeito: **nada muda para ninguém**, porque o interruptor do filtro por turma nasce DESLIGADO.
- Nascem as turmas 2026.1 (encerrada, vazia) e 2026.2.

**#3 AUTO-02 (certificados)**
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\migrations\20261226000000_auto02_certificados.sql"
```
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\auditoria\auto-02-confirmar.sql"
```
- [ ] Aplicada e confirmada. Esperado: 8 linhas `true`.
- [ ] No painel do Supabase > **Storage**: existe o bucket `certificados` e está **privado**. Esperado: cadeado/“Private”. 🔎 NÃO VERIFIQUEI (o teste do arquiteto usou Storage simulado).

**#4 MAIL-03 (modelos de e-mail)**
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\migrations\20261227000000_mail03_modelos.sql"
```
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\auditoria\mail-03-confirmar.sql"
```
- [ ] Aplicada e confirmada. Esperado: 9 linhas `true`.
- [ ] Storage: existe o bucket `email-imagens` e está **público** (precisa ser, o e-mail carrega a foto pelo endereço). 🔎 NÃO VERIFIQUEI.

**#5 TAR-07 (aviso de tarefa por e-mail)**
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\migrations\20261227000001_tar07_aviso_email.sql"
```
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\auditoria\tar-07-confirmar.sql"
```
- [ ] Aplicada e confirmada. Esperado: 4 linhas `true`.

**#6 HIST-02 (histórico)**
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\migrations\20261227000002_hist02_historico.sql"
```
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\auditoria\hist-02-confirmar.sql"
```
- [ ] Aplicada e confirmada. Esperado: 5 linhas `true`.

**#7 DOC-01a (termos de adesão)**

**Antes de aplicar**, procure links de termo antigos que comecem com `http://` (a migration passa a aceitar só `https://`). No SQL Editor, rode:
```sql
select aprovado_id, link_termo from public.presenca_termos where link_termo !~* '^https://' and link_termo is not null;
```
- [ ] Rodei a consulta acima. Esperado: **nenhuma linha**. Se houver linhas: troque cada `http://` por `https://` (ou apague o link) **antes**; senão a migration só dá um aviso (NOTICE) e deixa a regra "não validada" para as linhas antigas. Depois de trocar, rode: `alter table public.presenca_termos validate constraint presenca_termos_link_http;`

```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\migrations\20261228000000_doc01_termos.sql"
```
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\auditoria\doc-01-confirmar.sql"
```
- [ ] Aplicada e confirmada. Esperado: 9 linhas `true`. Quem já estava com "assinado" na Presença vira "entregue" (sem mudar quem marcou nem quando).
- [ ] **Muda o comportamento da PRES-01:** só Administrativo, presidente e admin passam a ver e marcar o termo (estado e link). Acadêmico, Marketing, Tecnologia e Parcerias **deixam de ver** a coluna Termo em `/presenca` e nos arquivos exportados (CSV e Excel). A presença em si não muda para ninguém. Avise a diretoria Acadêmica antes, para não acharem que o termo sumiu.
- Reversão: `supabase\reversao\20261228000000_doc01_termos.sql` (some só o "dispensado" e o motivo; "entregue" volta como `assinado` + link).
- Sem a migration, a tela `/termos-de-adesao` mostra erro de carregamento e a Presença segue como era.

### A.4 Como desfazer (reversão)

Cada migration tem um arquivo irmão em `supabase\reversao\` com o **mesmo nome**. Rodam no SQL Editor, como as outras.
**Desfaça na ordem inversa**, e só o que precisar:

`#7 DOC-01a` → `#6 HIST-02` → `#5 TAR-07` → `#4 MAIL-03` → `#3 AUTO-02` → `#2 HIST-03` → `#1 MAIL-02`

Regras de ouro:
- Não desfaça a #1 sem desfazer a #4 e a #5 antes (elas usam a tabela de envios). Não desfaça a #2 sem desfazer a #6 e a #7 antes.
- **Apaga dados**: a reversão da #1 apaga o registro de envios; a #2 apaga turmas, vínculos conta↔turma e acessos extras; a #3 apaga os registros de certificados; a #4 apaga as predefinições de e-mail. Arquivos em Storage (fotos, assinaturas, fundos) saem à mão no painel. Por isso o backup da A.1.
- A #2 devolve as regras antigas de leitura aberta de aulas, materiais e perfis.
- Exemplo (abrir a reversão do HIST-02):
```powershell
notepad "C:\Users\zdusa\OneDrive\Documentos\ZDU\01 - Vida\LIDA\Repos\site-lida\supabase\reversao\20261227000002_hist02_historico.sql"
```
- [ ] Li esta seção e sei onde ficam os arquivos de reversão.

### A.5 Funções Edge a publicar

O site mora na Vercel, mas as 3 funções moram no Supabase e **são publicadas à mão**. No terminal, dentro da pasta do projeto, com o Supabase CLI logado e ligado ao projeto (🔎 NÃO VERIFIQUEI se a CLI está logada neste computador; se pedir, use `npx supabase login` e `npx supabase link`).

Ver o que está no ar hoje (data da última publicação de cada uma):
```powershell
npx supabase functions list
```
- [ ] Anotei a data/versão atual das 3 funções (para saber voltar). Esperado: `send-email`, `manage-users` e `responder-contato` aparecem como ACTIVE.

Publicar **depois** de todas as migrations (as 7) (a nova `send-email` grava nas tabelas novas):
```powershell
npx supabase functions deploy send-email
```
```powershell
npx supabase functions deploy manage-users
```
```powershell
npx supabase functions deploy responder-contato
```

| Função | O que muda | Muda o comportamento da antiga? |
|---|---|---|
| `send-email` | Reescrita (MAIL-02/03, TAR-07): modelos HTML, envio em lotes, teste "para mim", teto diário, registro em `envios_email`, ação nova `aviso_tarefa` | **SIM, e quebra o site antigo.** O site antigo manda `assunto` + `mensagem`; a função nova não entende. **Publique a função e o site juntos** (ver A.8). Aviso de tarefa é liberado também à direção da área (conferido no banco); o resto continua só admin e presidente. |
| `manage-users` | Aceita `turma_id` (conta nova já nasce ligada à turma); presidente não remove admin nem a si mesma | Não: sem `turma_id` funciona como antes. A criação e a remoção seguem exigindo admin ou presidente. |
| `responder-contato` | Nenhuma mudança de código própria; usa a verificação compartilhada (`_shared/auth.ts`), que passou a aceitar presidente | Não. Republicar é só para garantir que está igual ao código. |

- [ ] `send-email` publicada. Esperado: "Deployed Functions on project …".
- [ ] `manage-users` publicada.
- [ ] `responder-contato` publicada.
- 🔎 NÃO VERIFIQUEI qual versão está no ar hoje (o BACKLOG diz "funções publicadas em 22/12", mas parte do código de presidente é posterior a esse merge). Por isso republicar as 3 é o mais seguro.
- As 3 estão com `verify_jwt = false` no `supabase/config.toml` **de propósito**: cada função confere o token por conta própria. Não religar sem mexer no código.

### A.6 Variáveis e segredos (só os nomes; nunca cole valores aqui)

**Supabase > Edge Functions > Secrets**

| Nome | Obrigatório? | Para quê |
|---|---|---|
| `GMAIL_EMAIL` | Sim | Conta que envia os e-mails |
| `GMAIL_PASSWORD` | Sim | **Senha de app** do Gmail (não a senha normal) |
| `SUPABASE_URL` | Sim (o Supabase já preenche sozinho) | Endereço do projeto |
| `SUPABASE_SERVICE_ROLE_KEY` | Sim (o Supabase já preenche sozinho) | Chave que as funções usam; **nunca vai ao navegador** |
| `EMAIL_CONTATO` | Não | Contato no rodapé (padrão: a conta do Gmail) |
| `EMAIL_REPLY_TO` | Não | Para onde vão as respostas |
| `SITE_URL` | Não | Endereço do site nos e-mails (padrão `https://site-lida.vercel.app`; a logo vem daí) |
| `URL_LINKEDIN_LIDA` | Não | LinkedIn no rodapé |
| `EMAIL_TETO_POR_ENVIO` (400), `EMAIL_TETO_DIARIO` (450), `EMAIL_TAMANHO_LOTE` (25), `EMAIL_PAUSA_MS` (600), `EMAIL_TENTATIVAS` (3), `EMAIL_ORCAMENTO_MS` (90000), `EMAIL_TETO_TESTES_HORA` (10) | Não | Limites do envio; os números entre parênteses são os padrões |

- [ ] Conferi no painel que `GMAIL_EMAIL` e `GMAIL_PASSWORD` existem. Esperado: os dois listados. 🔎 NÃO VERIFIQUEI.

**Vercel > Project > Settings > Environment Variables**

| Nome | Obrigatório? |
|---|---|
| `VITE_SUPABASE_URL` | Sim |
| `VITE_SUPABASE_ANON_KEY` | Sim (só a chave `anon`; a `service_role` **nunca** aqui) |
| `VITE_GOOGLE_CALENDAR_URL` | Não (vazio esconde o cartão "adicionar ao Google Calendar") |

- [ ] Conferi as duas obrigatórias na Vercel. Esperado: valores preenchidos para **Production** (e Preview, se for testar pela prévia). 🔎 NÃO VERIFIQUEI.

**Supabase > Authentication** (recuperação de senha; deveria estar pronto desde 16/12, só confirme):
- [ ] URL Configuration: Site URL `https://site-lida.vercel.app` e a Redirect URL `https://site-lida.vercel.app/redefinir-senha`. Esperado: as duas lá. (Guia: `supabase/recuperacao-de-senha.md`.)
- [ ] SMTP próprio ligado (Gmail). Esperado: "Enable Custom SMTP" ligado. 🔎 NÃO VERIFIQUEI.

### A.7 Avisos antes do PR

- [ ] Avisar a Giovanna (e a Comunicação) que os e-mails passam a sair no formato novo, com teste antes do envio. O BACKLOG pede esse aviso **antes** de publicar MAIL-02.
- [ ] Combinar com 1 ou 2 pessoas (um diretor, um colaborador) para fazerem o roteiro da Parte B com as contas delas, se possível. Ajuda a pegar o que só aparece para quem tem aquele cargo.
- [ ] Lembrar a equipe: durante a troca (A.8) o botão **Enviar** de Comunicados pode falhar por alguns minutos.

### A.8 Ordem de publicação (resumo para o dia)

1. Backup (A.1).
2. As 7 migrations, uma por vez, com confirmação (A.3).
3. Abrir o PR `develop` → `main`. **Não faça o merge ainda.**
4. Testar na **prévia** da Vercel (se existir), Parte B. 🔎 NÃO VERIFIQUEI se a Vercel gera prévia para esse PR. Na prévia, os testes de senha por e-mail e de envio **não** valem (os endereços da prévia não estão na lista do Supabase; e a função nova ainda não foi publicada).
5. Publicar as 3 funções (A.5).
6. **Logo em seguida**, fazer o merge (a Vercel publica o site novo). É nesse intervalo de 1 a 3 minutos que o envio de comunicados fica instável.
7. Repetir os testes da Parte B no endereço de verdade e fazer a Parte C.

Antes do SQL, o site novo já "se defende": telas que dependem de migration mostram "indisponível" em vez de quebrar. Mas não conte só com isso: aplique o SQL primeiro.

---

## PARTE B — NO AR, POR PERFIL

### B.0 Preparar as contas de teste

Use **contas de teste suas** (um e-mail de verdade que você controla, no estilo `seunome+membro@gmail.com`, `+diretor`, etc.; o Gmail entrega tudo na sua caixa). Crie em `/admin` > **Membros** > **Participantes** (marque a turma 2026.2 quando houver o campo "Turma"). Depois dê os cargos em `/quadro/pessoas`.

- [ ] Contas criadas: **membro comum**, **ex-membro**, **colaborador Acadêmico**, **diretor de Marketing**, **diretor Acadêmico**, **diretor Administrativo**, **diretor de Tecnologia**, **diretor de Parcerias** (as duas últimas só para ver que NÃO entram no painel), **presidente**. O admin é você.
- [ ] Anotar as senhas só no cofre. Ao fim, **apagar as contas de teste** (Participantes > remover) para não ficarem como "membros" no banco.
- **Ex-membro**: neste sistema é uma conta mantida, sem cargo, ligada à turma anterior (ou marcada como "desligado"). Com o filtro por turma DESLIGADO (como nasce), ele enxerga o mesmo que um membro comum. A diferença só aparece em janeiro (D.2). Aqui, você confere só que ele **não** entra em nada interno.
- Use uma **janela anônima** por perfil (ou saia e entre de novo), senão o login anterior atrapalha.

Legenda das telas: **Cabeçalho** = menu do site; **/membros** = Área de Membros; **painel** = `/admin`.

### B.1 Visitante (sem login, janela anônima)

- [ ] `/`, `/sobre`, `/eixos`, `/publicacoes`, `/eventos`, `/calendario`, `/processo-seletivo`, `/contato`, `/links`, `/conceitos`, `/privacidade`, `/cookies`, `/termos` abrem.
  - Esperado: sem tela em branco; capa com "Laboratório de Inteligência Artificial Aplicada no Direito" e **sem** botão "Ver Edital".
- [ ] `/sobre`: equipe aparece antes de missão/visão. Esperado: fotos e cargos corretos (conferir a Presidência e a professora Clarisse).
- [ ] `/eventos`: aparece a separação "LIDA participou ou foi parceiro" e eventos gerais; data do evento não está um dia errada.
- [ ] `/calendario`: abas **Aulas**, **Oficinas**, **Eventos** com o histórico de 2026.2 (4 aulas e 2 oficinas).
- [ ] `/processo-seletivo`: mostra os 48 aprovados de 2026.2, **sem** botão de edital. Se houver um seletivo marcado como oculto, ele **não** aparece.
- [ ] `/contato`: enviar uma mensagem de teste (ver B.12). Esperado: confirmação na tela.
- [ ] `/verificar/ABCD2345` (um código que não existe): Esperado: mensagem de "não encontrado", sem erro técnico.
- NÃO deve aparecer: link de Fórum, Interesses ou Chat em lugar nenhum.
- Deve ser negado (ver Parte C): `/membros`, `/admin`, `/quadro`, `/presenca` etc. mandam para `/login`.

### B.2 Membro comum (sem cargo)

- [ ] Login em `/login`. Esperado: entra em `/membros`.
- [ ] Abas visíveis em `/membros`: **Materiais, Reuniões, Comunicados, Membros, Ecossistema, Perfil**. Esperado: **sem** Fórum nem Interesses.
- [ ] Materiais: abre a lista e consegue abrir um material. Reuniões (aulas): data correta (não um dia a menos).
- [ ] Comunicados (leitura): lista abre.
- [ ] Membros: vê os perfis. Esperado (filtro desligado): todos.
- [ ] Perfil: consegue editar o próprio nome/foto e salvar.
- [ ] `/membros/historico`: abre; mostra as pastas por semestre (com 2026.1 vazia). Esperado: aulas e materiais por turma, abas Aulas, Materiais, Membros e Diretoria.
- NÃO deve aparecer: botão/link para `/admin`, `/quadro`, `/presenca`, `/turmas`, `/reunioes-internas` nos atalhos internos.
- Deve ser negado (digite o endereço na barra):
  - [ ] `/admin` → volta para `/membros`.
  - [ ] `/quadro` → aviso "Sem acesso ao quadro".
  - [ ] `/quadro/pessoas` → aviso "Sem acesso".
  - [ ] `/presenca` → aviso "Acesso restrito" ("só para quem tem cargo").
  - [ ] `/reunioes-internas` → aviso de acesso restrito (sem lista de reuniões).
  - [ ] `/turmas` → sem abas de gestão (aviso ou tela vazia, **nunca** a lista de contas).
  - [ ] `/admin/tarefas`, `/admin/contatos`, `/admin/ecossistema` → voltam para `/membros`.
  - [ ] `/termos-de-adesao` → aviso de acesso restrito, sem lista de nomes.

### B.3 Ex-membro (conta mantida, turma anterior)

- [ ] Login e `/membros`: entra e vê o mesmo que o membro comum (o filtro por turma está desligado).
- [ ] Todos os itens "Deve ser negado" do B.2 continuam negados.
- [ ] `/membros/historico` abre. Esperado: pastas visíveis; nada de edição.
- [ ] (Só em janeiro, D.2) Com o filtro ligado: vê só o conteúdo da turma dele, o conteúdo geral e acessos extras.

### B.4 Colaborador (use o Acadêmico)

- [ ] Tudo do B.2 continua funcionando.
- [ ] `/membros`: aparecem atalhos internos (Quadro, Presença, Reuniões internas).
- [ ] `/admin`: entra, e **só** vê as abas do Acadêmico: **Calendário, Materiais, Reuniões** (sem Comunicados, sem Participantes, sem Dashboard completo).
  - Esperado: criar, editar e **desativar** um material de teste funciona.
  - [ ] **Apagar** o material de teste → **negado** (colaborador não apaga). Esperado: mensagem de erro/permissão.
- [ ] `/quadro`: vê **só as tarefas atribuídas a ele**. Não vê o botão "Avisar por e-mail" no cartão.
- [ ] `/presenca`: entra e **marca** presença (Acadêmico marca). Botão de certificado (medalha) aparece; assinatura e fundo (cadastro) **não**. **Não aparece a coluna Termo** (nem no CSV/Excel exportado): o termo é só do Administrativo.
- [ ] `/reunioes-internas`: vê as reuniões abertas; **sem** botão de criar/editar e **sem** reuniões restritas.
- [ ] `/turmas`: vê a aba **Turmas** e **Ligar contas** (Acadêmico gerencia turmas), **sem** "Acessos extras" e sem o interruptor do filtro.
- [ ] Negado: `/quadro/pessoas` ("Só admin e presidência dão e tiram cargos"), `/admin/tarefas`, `/admin/contatos`, `/admin/ecossistema` (voltam para `/membros`).

### B.5 Diretor de cada área

Faça uma conta por área e confira o que **aparece** no painel. A regra: cada diretor só vê as abas da própria área.

| Área | Abas do `/admin` que devem aparecer | Pode apagar de vez? | Presença/certificados | Turmas |
|---|---|---|---|---|
| **Marketing** | Publicações, Eventos | Sim, só nessas | Só **ver** presença (sem coluna Termo); sem marcar, sem certificado | Aba Turmas e Ligar contas (todo diretor); acessos extras também |
| **Acadêmico** | Calendário, Materiais, Reuniões | Sim, só nessas | Marca presença e emite certificado; **sem coluna Termo** | Idem |
| **Administrativo** | Membros (com Participantes) e Processo Seletivo | Sim, só nessas | Marca presença e emite certificado; **vê e edita a coluna Termo** | Idem |
| **Tecnologia** | **Nenhuma** (`/admin` volta para `/membros`) | — | Só **ver** presença | Idem (diretor) |
| **Parcerias** | **Nenhuma** (`/admin` volta para `/membros`) | — | Só **ver** presença | Idem (diretor) |

Para cada diretor:
- [ ] Login, `/membros` e atalhos internos aparecem.
- [ ] `/admin`: abas exatamente como na tabela. Esperado: **sem** Comunicados nem Dashboard completo.
- [ ] `/quadro`: vê **a própria área**; consegue criar tarefa para si, para uma pessoa do time ou para o time todo; ao criar para **outra área**, a tarefa nasce em "Pendentes de aprovação".
- [ ] Cartão da tarefa: botão **Avisar por e-mail** aparece (TAR-07). Colaborador não vê.
- [ ] `/reunioes-internas`: cria, edita e arquiva reunião; **não** apaga de vez (só presidente e admin) e vê as restritas.
- [ ] `/turmas`: abas Turmas, Ligar contas e **Acessos extras**; **sem** o interruptor do filtro (só admin e presidente).
- [ ] `/membros/historico`: abre; vê todas as turmas.
- [ ] Negado: `/quadro/pessoas`, `/admin/tarefas`, `/admin/contatos`, `/admin/ecossistema`, Comunicados (envio de e-mail em massa). Esperado: aviso ou volta para `/membros`.
- [ ] Diretor de Marketing tenta abrir `/presenca` e clicar para marcar → não consegue marcar (só vê).

### B.6 Presidente

- [ ] `/admin`: **todas** as abas, inclusive Comunicados, Participantes, Processo Seletivo e Dashboard. Esperado: igual ao admin.
- [ ] `/admin/tarefas`, `/admin/contatos`, `/admin/ecossistema` abrem.
- [ ] `/quadro`: vê tudo, abre mostrando a própria área; filtros por área e por pessoa; aprova pedidos e revisões de outros.
- [ ] `/quadro/pessoas`: concede e retira cargos (com confirmação). **Não** consegue conceder o cargo de **admin**.
- [ ] Participantes: cria uma conta de teste e remove outra. **Não** consegue remover um admin nem a si mesma (mensagem "Só o admin remove outro admin" / "Você não pode remover a própria conta").
- [ ] `/turmas`: tem também o **interruptor do filtro** (deixe **desligado**).
- [ ] `/presenca`: marca, exporta, abre o botão de certificado e **cadastra assinatura e fundo**.
- [ ] `/reunioes-internas`: apaga de vez uma reunião de teste.

### B.7 Admin (você)

- [ ] Tudo o que a presidente faz, mais: conceder o cargo de admin em `/quadro/pessoas` e remover outro admin em Participantes.
- [ ] Dashboard do `/admin` abre sem erro. (Já se sabe que "Equipes: 4" e "Tarefas Ativas: -" são valores fixos.)
- [ ] Abrir cada aba do painel uma vez: Eixos, Publicações, Eventos, Calendário, Materiais, Reuniões, Membros, Comunicados, Processo Seletivo. Esperado: nenhuma tela de erro.

### B.8 Roteiro por área do site (para quem tem acesso)

**Institucional** — coberto no B.1. Conferir também no celular (B.9).

**/membros** — coberto no B.2. Conferir: aba Ecossistema abre sem Chat; cabeçalho no celular não corta.

**/quadro (tarefas)**
- [ ] Criar uma tarefa de teste para uma conta de teste. Esperado: cartão aparece em "A fazer" na conta dela.
- [ ] Mover: A fazer → Em andamento → Revisão. Quem criou aprova → Concluído.
- [ ] Repassar para outro colaborador da mesma área. Esperado: mostra "repassada por", quem recebeu e prazo; fica no histórico.
- [ ] Colaborador **não** consegue devolver um cartão que mandou para revisão. Esperado: botão ausente ou explicação do motivo.
- [ ] Arquivar e restaurar um cartão. Esperado: some da lista e volta pelo filtro de arquivadas.
- [ ] Tarefa com aviso por e-mail → ver B.12.

**/reunioes-internas**
- [ ] Criar reunião: data, pauta, ata. Participantes por **seleção de nome** (busca entre cadastrados) + campo de texto para externos. Encaminhamentos em 3 colunas (quem, o quê, até quando) com botão adicionar.
  - Esperado: salva; ao reabrir, mostra tudo. A **data não aparece um dia antes**.
- [ ] Marcar como restrita: a conta de colaborador **não** vê.

**/presenca**
- [ ] Escolher a turma e marcar 2 pessoas em uma aula. Esperado: marcação fica ao recarregar.
- [ ] Exportar **CSV** e **Excel**. Esperado: os dois abrem com os mesmos dados.
- [ ] Como **Administrativo/presidente/admin**: aparece a coluna **Termo** com a caixa e o link do Drive; o link aceita só `https://` (um `http://` é recusado). Um termo marcado **dispensado** aparece com a caixa travada e a legenda "Dispensado: veja em Termos de adesão" (link para a tela de termos).
- [ ] Como **Acadêmico** (conta de teste): **sem** a coluna Termo, no CSV e no Excel exportados também.
- [ ] Texto explicando que a presença não é obrigatória em tudo aparece, sem tom de julgamento.

**/turmas**
- [ ] Aba Turmas: aparecem 2026.1 (encerrada) e 2026.2. **Não** criar nem encerrar turma agora.
- [ ] Aba Ligar contas: mostra sugestões por nome (sem e-mail). **Só olhe**; ligar de verdade é na Parte D.
- [ ] Acessos extras (diretor, presidente, admin): conceder um acesso de teste a uma conta de teste com motivo; depois **revogar**. Esperado: fica como revogado, não some.

**/membros/historico** — pastas por semestre, contagens, busca (digite uma palavra sem acento e uma com). Esperado: 2026.1 vazia; 2026.2 com aulas e materiais.

**/termos-de-adesao** (atalho "Termos de adesão" nos cabeçalhos internos)
- [ ] Administrativo, presidente e admin: abrem, escolhem a turma e mudam o estado (pendente / entregue / dispensado).
- [ ] Marcar **entregue** com link do Drive `https://`. Esperado: salva e mostra a data. Link `http://` é recusado.
- [ ] Marcar **dispensado**: exige motivo (3 a 300 letras). Esperado: sem motivo, recusa.
- [ ] Voltar em `/presenca`: o dispensado aparece travado com a legenda, e desmarcar pela Presença **não** desfaz a dispensa.
- [ ] Acadêmico, Marketing, Tecnologia, Parcerias, colaborador sem Administrativo e membro: **negado** (aviso, sem nomes).
- [ ] O link guardado é do Drive privado; o site **não** guarda o PDF.
- 🔎 NÃO VERIFIQUEI se a pasta do Drive é "restrita" (o site não consegue saber; a tela só avisa).

**Certificados e /verificar**
- [ ] Em `/presenca`: clicar no ícone de medalha de uma aula/oficina. Esperado: janela com atividade, pessoas (as com presença), horas, texto e **Pré-visualizar**.
- [ ] Gerar para **1 pessoa de teste**. Esperado: baixa um PDF com 1 página, com o **código** impresso.
- [ ] Abrir `/verificar/CODIGO` (sem login, janela anônima). Esperado: mostra só nome, atividade, data e horas.
- [ ] Tentar gerar de novo para a mesma pessoa/atividade. Esperado: ela vem **desmarcada**, "já emitido", e exige confirmar "emitir outro com novo código".
- [ ] Nome com acento (ex.: "João", "Conceição") sai certo no PDF. Esperado: sem "?" (caracteres fora do Latin-1 saem como "?", é limite conhecido).
- [ ] Colaborador de Marketing **não** vê o botão de certificado.
- Apague o teste: cada emissão fica registrada no banco. Se foi só um teste, avise que o registro permanece (não há tela para apagar; a reversão da #3 apaga todos). Prefira testar com a **conta de teste** e uma atividade de teste.

**Comunicados e envio de e-mail** (só admin e presidente)
- [ ] `/admin` > Comunicados > **Enviar**. Escolher "Aula da semana", preencher, ver a **Prévia** em "Celular (375 px)" e "Computador".
  - Esperado: logo, cores navy/dourado, botões; sem texto cortado.
- [ ] **Enviar teste para mim** (ver B.12).
- [ ] Aba **Histórico**: continua mostrando os comunicados antigos.
- [ ] Diretor, colaborador e membro **não** veem Comunicados no painel.

**Participantes** (admin e presidente; Administrativo vê a aba Membros)
- [ ] Criar conta de teste (com turma escolhida). Esperado: conta criada e a resposta confirma que foi ligada à turma. Se disser "não foi possível ligar a conta à turma", ligar depois em `/turmas`.
- [ ] Remover a conta de teste. Esperado: some da lista.
- [ ] A senha **não** é mostrada de novo em tela. (Ponto conhecido: o e-mail de boas-vindas ainda manda a senha em texto; só marque "enviar e-mail" para contas de teste suas.)

**Processo seletivo**
- [ ] Painel > Processo Seletivo (Administrativo, presidente, admin): abre, edita um campo de teste e volta ao original.
- [ ] Página pública `/processo-seletivo` reflete: aprovados, sem edital, datas **não confirmadas não aparecem**.
- [ ] Seletivo oculto: deixar um marcado como oculto por 1 minuto e conferir em janela anônima que ele (e aprovados, cronograma) **não** aparecem. Depois reverter.

### B.9 Testes no celular (375 px)

No computador: Chrome, F12, ícone de celular, largura **375**. Se puder, repita **num celular de verdade**.

- [ ] `/` e `/sobre`: sem rolagem para os lados; menu abre e fecha.
- [ ] `/eventos`, `/calendario`, `/processo-seletivo`, `/contato`: legíveis, botões tocáveis.
- [ ] `/login` e o fluxo de senha (B.10): campos e botão visíveis com o teclado aberto.
- [ ] `/membros`: o cabeçalho **não** corta o nome nem os botões; abas rolam.
- [ ] `/quadro`: colunas rolam/empilham; cartão abre e dá para mover.
- [ ] `/presenca`: lista rolável, caixas de marcar clicáveis.
- [ ] `/membros/historico`: pastas e abas legíveis.
- [ ] Comunicados > Enviar > Prévia em **Celular (375 px)**: o e-mail inteiro cabe na largura.
- [ ] O botão flutuante (se houver) e o rodapé não escondem texto. Esperado: sem sobreposição.
- Esperado em todos: nada de texto sobreposto, nada cortado. 🔎 NÃO VERIFIQUEI nenhuma tela no celular de verdade.

### B.10 Recuperação de senha

- [ ] Em `/login`, clicar em **Esqueci minha senha** e pedir o link para uma conta de teste sua. Esperado: aviso "e-mail enviado" (a mesma frase mesmo para e-mail que não existe).
- [ ] O e-mail chega (olhe também o spam) com o título "LIDA: crie uma nova senha". Esperado: em até alguns minutos; há um intervalo de cerca de 60 s entre pedidos.
- [ ] Clicar no link. Esperado: abre `/redefinir-senha` no site de verdade.
- [ ] Definir uma nova senha e entrar com ela. Esperado: entra em `/membros`.
- [ ] Clicar no mesmo link uma segunda vez. Esperado: aviso de link inválido/vencido, sem erro técnico.
- [ ] Repetir no celular.
- Só funciona no endereço oficial (na prévia da Vercel não vale).
- 🔎 NÃO VERIFIQUEI a configuração atual do Supabase (SMTP e endereços), conforme A.6.

### B.11 Filtro por turma: não ligar agora

- [ ] Em `/turmas` (admin/presidente), confirmar que o interruptor do filtro está **DESLIGADO**.
  - Esperado: com ele desligado, **nada muda** para ninguém (todo logado vê aulas, materiais e perfis como antes). A ligação é em janeiro (D.2).

### B.12 E-mail de teste "para mim" e tarefa com aviso por e-mail

**Teste para mim**
- [ ] `/admin` > Comunicados > Enviar > modelo "Aula da semana", com foto (PNG/JPG até 2 MB), mini-bio e 2 destaques > **Enviar teste para mim**.
  - Esperado: chega **só para a sua conta**, com **[TESTE]** no assunto, com logo, botões e a foto.
- [ ] Abrir o e-mail no Gmail do computador, no app do celular e (se tiver) Outlook; também em **modo escuro**. Esperado: texto legível, foto aparece (se imagens estiverem bloqueadas, ficam nome e bio).
- [ ] Repetir com os modelos "Comunicado geral" e "Lembrete". Os modelos de **resultado do processo seletivo** só aceitam lista de e-mails.
- [ ] Tentar mais de 10 testes em 1 hora. Esperado: recusa (limite).
- [ ] Salvar uma **predefinição**, duplicar e excluir. Esperado: funciona; **não** guarda lista de destinatários.
- [ ] Conferir (opcional) no Supabase, tabela `envios_email`: a linha do teste, **sem** o texto do e-mail.

**Tarefa com aviso por e-mail (TAR-07)**
- [ ] Como presidente/diretor, crie uma tarefa para a conta de teste (caixa "Avisar quem receber por e-mail" marcada).
  - Esperado: chega um e-mail "tarefa atribuída" com título, quem atribuiu, prazo e botão **Abrir a tarefa**.
- [ ] O botão abre `/quadro?tarefa=ID` e o cartão abre (logado como a conta de teste).
- [ ] Clicar **Avisar por e-mail** de novo no mesmo cartão. Esperado: botão desabilitado "tente de novo em N min" (limite de 10 min).
- [ ] Repassar a tarefa para outra pessoa com a caixa marcada. Esperado: o aviso sai para a **nova** pessoa; se o aviso falhar, a tarefa continua repassada e a tela avisa.
- [ ] Tarefa sem responsável, arquivada ou para si mesmo: botão desabilitado **com explicação**.
- [ ] Histórico da tarefa: "X avisou Y por e-mail".
- [ ] Colaborador: não vê o botão.

---

## PARTE C — CHECAGENS DE SEGURANÇA (só com o navegador)

Cada item: janela anônima ou login com o perfil indicado. **Esperado** vem ao lado.

**C.1 Deslogado (janela anônima)**
- [ ] `/membros` → vai para `/login`.
- [ ] `/admin`, `/admin/tarefas`, `/admin/contatos`, `/admin/ecossistema` → vão para `/login?admin=true`.
- [ ] `/quadro`, `/quadro/pessoas`, `/presenca`, `/turmas`, `/reunioes-internas`, `/reunioes-internas/QUALQUER-COISA`, `/membros/historico` → vão para `/login`.
- [ ] `/termos-de-adesao` → vai para `/login`.
- [ ] `/verificar/ABCD2345` → abre (é público de propósito), mostra "não encontrado".
- [ ] Digitar uma rota que não existe (`/qualquer`) → página "não encontrada", sem erro técnico.

**C.2 Membro comum tentando entrar onde não pode** (B.2, "Deve ser negado")
- [ ] `/admin` volta para `/membros`.
- [ ] `/quadro`, `/presenca`, `/reunioes-internas`, `/quadro/pessoas`: aviso de acesso, **sem lista de dados** por baixo (fique atento a nomes, tarefas ou atas aparecendo antes do aviso).
- [ ] Menu do navegador: **Ver código-fonte** (Ctrl+U) em `/admin` não mostra segredo nenhum (só a chave `anon`, que é pública de propósito).

**C.3 Diretor e colaborador**
- [ ] Diretor de Marketing abre `/admin` e digita na barra a rota de outra área: o `/admin` é uma tela só com abas; ele **só vê as abas dele**. Tentar editar um evento é permitido; tentar mexer em Calendário/Participantes não aparece.
- [ ] Colaborador tenta **apagar** conteúdo: negado.
- [ ] Diretor de Marketing/Acadêmico abre `/termos-de-adesao`: aviso de acesso, sem lista.
- [ ] Colaborador abre uma tarefa por link direto `/quadro?tarefa=ID` de **outra pessoa**: o cartão **não** abre ou mostra "sem acesso".
- [ ] Diretor de uma área tenta conceder cargo em `/quadro/pessoas`: negado.

**C.4 Presidente**
- [ ] Tenta conceder o cargo **admin**: negado.
- [ ] Tenta remover um admin: negado.

**C.5 E-mail**
- [ ] Diretor/colaborador/membro: aba Comunicados **não** existe.
- [ ] Nenhum e-mail enviado nos testes B.12 foi para alguém além do que você escolheu. Esperado: só você recebeu.

**C.6 Página pública não vaza**
- [ ] Em janela anônima, `/processo-seletivo` não lista seletivo oculto (B.8).
- [ ] `/contato`: enviar o formulário não mostra a lista de contatos de ninguém.

**C.7 Sessão**
- [ ] Sair (logout) e apertar **Voltar** no navegador. Esperado: não reabre tela interna com dados.

**C.8 Console do navegador (opcional)**
- [ ] F12 > Console numa tela interna logada: sem erros vermelhos de "permission denied" para o perfil que **deveria** ter acesso. Esperado: nenhum erro vermelho nas telas permitidas; os negados mostram aviso amigável.

---

## PARTE D — DEPOIS DO PR

### D.1 Ligar os 67 cargos e as turmas (ordem sugerida)

1. [ ] Backup rápido (A.1) se passou mais de uma semana ou antes de mexer em muitas contas.
2. [ ] **Cargos primeiro**, em `/quadro/pessoas`: admin (você) → presidente (Giovanna, também diretora de Marketing) → diretores das 5 áreas → colaboradores de cada área.
   - Esperado: cada pessoa que recebeu o cargo passa a ver o quadro e as abas da área (peça para um diretor confirmar).
   - Cuidado: uma pessoa pode ter mais de um cargo.
3. [ ] **Depois as turmas**, em `/turmas`:
   1. Conferir que a turma 2026.2 aponta para o seletivo certo.
   2. Aba **Ligar contas**: usar as **sugestões por nome**, conferindo uma a uma (podem errar com nomes parecidos ou repetidos).
   3. Ligar as contas da turma 2026.2 (as 48 aprovadas; os veteranos têm duas ligações).
   4. Classificar o **conteúdo antigo** (aulas e materiais) por período para a turma certa.
   5. Rodar de novo `hist-03-confirmar.sql`. Esperado: a **linha 14** (contas sem cargo e sem turma) agora `true`.
4. [ ] Combinar com a Presidência se os de 2026.1 (excluídos) serão recadastrados.

### D.2 Ligar o filtro por turma (só em janeiro)

- [ ] Só ligar depois de D.1 completo e conferido. Em `/turmas` (admin/presidente) ligar o interruptor.
- [ ] Testar na hora: conta de **membro 2026.2** (vê geral + a turma dela), conta **ex-membro** (só o geral + acessos extras), conta **diretor** (vê todas as turmas), **acesso extra** concedido (vê só aquele item).
  - Esperado: cada um vê só o que a tabela de `SISTEMA_NOVO_BANCO.md` (seção HIST-03) diz.
- [ ] Se alguém sumir do site por engano: **desligar o interruptor** (volta tudo ao normal na hora) e corrigir os vínculos.

### D.3 Certificados: assinaturas e fundo

- [ ] Em `/presenca` > janela de certificado (presidente/admin): enviar as **assinaturas** (PNG/JPG até 2 MB cada) e marcar a padrão.
- [ ] Enviar o **fundo** (ou usar o padrão do LIDA).
- [ ] Gerar um certificado de teste e conferir assinaturas e fundo. Esperado: PDF leve (cerca de 200 kB para 1 pessoa), assinaturas no lugar certo.
- [ ] Definir com a Presidência: regra de horas, texto final, quem assina. (O BACKLOG diz que ainda faltam; **uso real só no semestre que vem**.)
- Esses arquivos ficam no bucket privado `certificados`, nunca em `public/` nem no git.

### D.4 Primeiro envio real de e-mail (lote pequeno)

- [ ] Avisar a Giovanna e a Comunicação (se ainda não).
- [ ] Mandar **teste para si** do mesmo modelo (B.12) no mesmo dia.
- [ ] Primeiro envio real: **lista de 3 a 5 e-mails** conhecidos (lista colada, sem "todos os cadastrados"). Marcar "Conferi a prévia e o teste" e confirmar.
  - Esperado: a tela mostra o progresso; cada pessoa recebe **o seu e-mail** ("Olá, Nome!") sem ver os outros endereços; cai na caixa de entrada, não no spam.
- [ ] Pedir confirmação por mensagem a essas pessoas ("chegou? formato bom no celular?").
- [ ] Conferir em `envios_email`: contagem de enviados e falhas.
- [ ] Só então aumentar: um grupo de 20 a 30, depois a turma toda. O limite padrão é **450 e-mails em 24 h** (conta Gmail comum aguenta cerca de 500). 🔎 NÃO VERIFIQUEI o limite atual do Gmail da conta usada.
- [ ] Se aparecer erro de cota do Gmail: o envio fica "interrompido", e dá para **Retomar** depois (aparece no topo da tela). Não reenvie do zero.
- Atenção: os e-mails de **resultado do processo seletivo** são sensíveis. Uma pessoa por vez, lista de e-mails, conferindo cada um.

### D.5 Acompanhar nas primeiras 24 horas

- [ ] 1 h depois do merge: abrir `/`, `/membros`, `/admin` e o quadro com a sua conta.
- [ ] No Supabase: **Logs** (Edge Functions: `send-email`, `manage-users`) e **Logs > Postgres**. Esperado: sem pilha de erros repetidos.
- [ ] Na Vercel: aba do deploy sem erro e sem página 404 estranha nos acessos.
- [ ] Perguntar à diretoria: "algum botão sumiu? alguma tela deu erro?" (um grupo de WhatsApp de aviso ajuda).
- [ ] Repetir no fim do dia 1 e na manhã do dia 2.
- [ ] Anotar problemas no `BACKLOG.md` (OPS-03 acompanha as ferramentas).

### D.6 Marcar como concluído

- [ ] Atualizar o `BACKLOG.md`: SEG-04, TAR-04, TAR-07, MAIL-02, MAIL-03, HIST-02, HIST-03/04, AUTO-02, DOC-01a → "no ar em AAAA-MM-DD"; QA-01 → ☑.
- [ ] Apagar as contas de teste (B.0).
- [ ] Anotar o novo backup no `REGISTRO-BACKUPS.md` (feito) e planejar o **backup semanal**.
- [ ] Atualizar o `database_schema.md` (hoje defasado, não lista `materiais`, o Ecossistema nem as tabelas novas).

### D.7 Se algo quebrar: como voltar atrás

Escolha a menor volta que resolve:

| Problema | Volta | Dados perdidos? |
|---|---|---|
| Alguém sumiu de aulas/materiais depois de ligar o filtro | Desligar o interruptor em `/turmas` | Não |
| E-mail novo não envia ou envia errado | Parar de usar Enviar; ver os logs da função. Voltar a função antiga só reverte se o site também voltar (a função antiga não funciona com o site novo) | Não |
| Site novo com erro grave | Na Vercel > Deployments, **promover** o deploy anterior para produção (volta o site; o banco continua novo, e o site antigo aguenta as tabelas novas porque elas só acrescentam) | Não |
| Uma migration com erro | Reversão correspondente (A.4), na ordem inversa | Sim, só o que aquela migration criou |
| Banco corrompido | Restaurar o backup da A.1 (guia em `docs/backup/GUIA-BACKUP.md`); o projeto fica fora do ar até terminar | Tudo depois do backup |
| Conta bloqueada, sem acesso ao painel | Pelo SQL Editor: conferir `profiles.is_admin` do seu usuário e `pessoas_cargos` | Não |

Atenção: depois de a Vercel voltar o site e **antes** de a função `send-email` voltar, o botão de enviar comunicados do site antigo **não funcionará** com a função nova. Se voltar o site, **evite enviar e-mails** até resolver.

- [ ] Guardei o número do commit/deploy anterior da Vercel antes do merge. 🔎 NÃO VERIFIQUEI se "promover deploy anterior" está disponível no plano da Vercel do LIDA.

---

## ACHADOS (inconsistências e pontos de atenção — nada foi corrigido)

1. **DOC-01a já está na `develop`** (resolvido em 23/12): a rota `/termos-de-adesao`, a migration `20261228000000_doc01_termos.sql` e a confirmação `doc-01-confirmar.sql` entraram. Pontos a lembrar: a migration muda a visibilidade do termo (só Administrativo, presidente e admin) e avisa, sem abortar, se houver `link_termo` com `http://`; ver A.3 #7.
2. **O BACKLOG só tem "aplicado" por memória.** Todas as migrations de SEG-02 a TAR-04 estão como aplicadas, mas nada garante isso senão rodar as confirmações da A.2. Em particular: a confirmação `site-08-confirmar.sql` tem uma só linha; `tar-02` não tem arquivo próprio (é coberto por `perm-02-confirmar.sql`); não há confirmação para a recuperação de senha (PERM-03 é configuração do painel, não migration).
3. **Versão das funções no ar incerta.** O BACKLOG diz "PERM-05: funções publicadas em 22/12", mas o código que deixa a **presidente** passar em `requireAdmin` (e a trava "só admin remove admin") entra em commits posteriores ao merge do PERM-05 (`08c2e79`). Não dá para saber qual versão está no ar; por isso a A.5 manda republicar as 3.
4. **Backup defasado.** O único backup registrado (23/12) foi "antes das mudanças do HIST-03", mas o BACKLOG diz que SEG-04 e TAR-04 foram aplicados em 23/12; a ordem entre o backup e esses dois SQLs não está registrada. A cópia no Drive consta como "a confirmar".
5. **Rotas internas só protegidas por login na rota.** `/quadro`, `/quadro/pessoas`, `/presenca`, `/turmas`, `/reunioes-internas`, `/reunioes-internas/:id` e `/membros/historico` usam `<ProtectedRoute>` sem exigir cargo; a negação é feita **dentro da tela** (aviso "Sem acesso") e no **banco** (RLS). Não é furo se o RLS estiver certo (o CLAUDE.md diz isso mesmo), mas qualquer membro chega à tela e só depois vê o aviso. A Parte C confere que nenhum dado aparece por baixo do aviso. `/admin/tarefas`, `/admin/contatos` e `/admin/ecossistema` exigem admin/presidente já na rota.
6. **Nome do arquivo vs data de aplicação.** `20261223000000_reu02_...` aparece como aplicada em 22/12 no BACKLOG, antes da data do nome do arquivo; não afeta nada (as migrations são idempotentes), só a ordem cronológica no texto.
7. **Ordem de publicação estreita.** A função nova de `send-email` e o site novo precisam entrar juntos (o site antigo não conversa com a função nova). Há uma janela de minutos em que o Enviar falha. O BACKLOG já pede publicar "site e função juntos, só depois do aviso à Giovanna".
8. **Ressalva do QA do MAIL-02 (BACKLOG):** o mesmo texto para outro grupo em menos de 30 min é recusado. Não é erro, mas surpreende no D.4: espere 30 min ou mude o assunto.
9. **Pendências conhecidas que continuam:** o e-mail de boas-vindas de `manage-users` envia a **senha em texto**; o dashboard tem "Equipes: 4" e "Tarefas Ativas: -" fixos; `database_schema.md` está defasado; 85 erros e 25 avisos de lint (`docs/LINT-PENDENTE.md`); 11 vulnerabilidades de `npm audit` que exigem upgrade grande (`docs/AUDITORIA-NPM.md`).
10. **`.env.example`** tem caracteres quebrados (acentos) no comentário da variável `VITE_GOOGLE_CALENDAR_URL`. Sem efeito no site.
11. **Regra por perfil não confirmada em tela:** o que a conta de colaborador de Tecnologia e Parcerias vê em `/turmas` e `/presenca` foi deduzido das funções `podeGerenciarTurmas`/`podeVerPresenca` (qualquer cargo vê presença; turmas: só diretor, Administrativo e Acadêmico gerenciam). Confirme na prática; se não bater, é defeito.
12. **Tudo isto é leitura de código e documentos.** Nada foi rodado no Supabase, na Vercel nem no Gmail reais; os itens marcados 🔎 dependem de você.
