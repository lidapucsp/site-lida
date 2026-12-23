# Guia de backup do banco do LIDA (OPS-05)

Para quem é iniciante em banco de dados. Tempo: cerca de 10 minutos por backup, depois da primeira configuração (cerca de 30 minutos).

**Resumo em 5 linhas**
1. O plano gratuito do Supabase **não faz backup que você possa usar**. Se o banco for apagado ou corrompido, hoje não há volta sem um backup nosso.
2. Fazemos nosso próprio backup **toda semana** e **antes de rodar qualquer SQL ou migration** no painel.
3. O backup é um arquivo (`lida-AAAA-MM-DD.sql`). Ele tem **dados pessoais** (e-mails, contas, atas): fica fora do git, compactado **com senha**.
4. Guardamos **3 cópias**: no computador, no Drive do LIDA (pasta restrita) e uma terceira mais antiga/offline.
5. Um backup que nunca foi restaurado **não vale nada**. O script `testar-restauracao.ps1` prova que funciona, sem tocar na produção.

---

## 1. O que o backup precisa incluir

| O que | Vai no backup do banco? | Como guardar |
|---|---|---|
| **Tabelas e dados** do Postgres (`public`: membros, tarefas, atas, presenças, processo seletivo, e-mails etc.) | Sim | `backup-banco.ps1` |
| **Contas de login** (`auth.users`: e-mails e senhas já embaralhadas pelo Supabase) | Sim, o script inclui o esquema `auth` | `backup-banco.ps1` |
| **Regras de acesso (RLS), funções, gatilhos** | Sim (fazem parte do esquema) | `backup-banco.ps1` |
| **Esquema `lida_interno`** (cargos e áreas) e `storage` (só a lista de arquivos) | Sim | `backup-banco.ps1` |
| **Arquivos do Storage** (fotos, anexos) | **Não.** O banco só guarda o nome/endereço dos arquivos, não os arquivos | Ver 1.1 |
| **Código das Edge Functions** (`supabase/functions/`) e **migrations** | Já estão no **git** | Nada a fazer: o git é o backup |
| **Segredos e variáveis** do painel (`GMAIL_EMAIL`, `GMAIL_PASSWORD`, chaves, URL do projeto) | **Não, e não devem ir** | Ver 1.2 |
| Senhas de papéis personalizados do banco | Não | Se existirem, anotar/refazer ao restaurar |

O script gera 3 arquivos por backup:

- `lida-AAAA-MM-DD.sql`: esquema + dados (backup completo; é o que o teste de restauração usa).
- `lida-AAAA-MM-DD-dados.sql`: só os dados (para recolocar num projeto Supabase **novo** em que as migrations já foram aplicadas). Ficam de fora dele as tabelas de controle que todo projeto novo já traz preenchidas (`auth.schema_migrations`, `storage.migrations`, `supabase_migrations.*`); sem isso a restauração falharia por chave duplicada.
- `lida-AAAA-MM-DD-contagens.txt`: quantas linhas cada tabela tinha na hora do backup (só números). O teste de restauração compara com isso.

### 1.1 Arquivos do Storage

O código do site não usa Storage (não achei `storage.from(...)` no `src/` nem nas Edge Functions). **Confirme no painel** em *Storage*: se não houver nenhum bucket com arquivos, não há nada a fazer. Se houver, baixe-os à mão (painel > Storage > selecione os arquivos > Download) ou use o comando de cópia do Supabase CLI (`supabase storage cp -r ss:///NOME-DO-BUCKET ./pasta --experimental`; o comando é marcado como experimental, **não testei**) e guarde junto com o backup, com a mesma senha. A documentação do Supabase confirma: backups do banco não incluem os arquivos do Storage.

### 1.2 Segredos e variáveis (fora do backup, de propósito)

Senhas **nunca** entram no backup nem no git. Anote à parte, em um **gerenciador de senhas** (ou cofre do Drive com acesso só da diretoria), esta lista de *nomes*. Os valores ficam só no cofre:

- Senha do banco (Postgres) do Supabase.
- `SUPABASE_URL`, chave `anon` e chave `service_role` (painel > Project Settings > API).
- Secrets das Edge Functions: `GMAIL_EMAIL` e `GMAIL_PASSWORD` (senha de app do Gmail), mais outros que existirem em painel > Edge Functions > Secrets.
- Variáveis do deploy na Vercel (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
- Quem é dono (e-mail) da conta do Supabase, da Vercel, do Gmail e do domínio.

Sem isso, mesmo com o backup, refazer o projeto leva dias.

---

## 2. O que o plano do Supabase oferece (conferido na documentação oficial em 22/12/2026)

Fontes: [Database Backups](https://supabase.com/docs/guides/platform/backups), [Pricing](https://supabase.com/pricing) e [Connect to your database](https://supabase.com/docs/guides/database/connecting-to-postgres).

| Plano | Backup automático | Observações |
|---|---|---|
| **Free** | **Não incluído** | A própria documentação recomenda que projetos Free exportem os dados regularmente com a CLI `db dump` e mantenham cópias fora do Supabase. |
| **Pro** (a partir de **US$ 25/mês**) | **Backup diário, guardado por 7 dias** | Restauração pelo painel (Database > Backups). Esses backups são do tipo "físico": a documentação não oferece botão para baixá-los. |
| **Pro + PITR** (add-on) | Recuperação para **qualquer minuto** (perda máxima em torno de 2 minutos) | Cerca de **US$ 100/mês** para 7 dias de histórico (US$ 200 para 14, US$ 400 para 28). Ligar o PITR substitui os backups diários. |

Valores em dólar, sem impostos, e podem mudar: confira na página de preços antes de contratar.

**Importante:** nem o Pro nem o PITR guardam os arquivos do Storage, e restaurar um backup deixa o projeto fora do ar até terminar.

### Recomendação para você decidir

- **Hoje (Free):** o backup semanal deste guia é obrigatório. Sem ele, qualquer acidente é perda total.
- **Plano Pro (~US$ 25/mês, ~R$ 130-150 com a cotação de hoje; confira):** vale a pena **se** o banco tiver dados que o LIDA não pode perder e refazer à mão (contas, atas, presenças, processo seletivo) **e** houver verba. Ganha-se backup diário automático (perda máxima de 1 dia em vez de até 1 semana) e restauração por clique. Mesmo no Pro, continue baixando seu backup: é a cópia que **você** controla.
- **PITR (+ ~US$ 100/mês):** exagero para um grupo de estudos hoje. Só faria sentido com muitas gravações por dia e zero tolerância a perder horas de trabalho.

**Decisão sugerida:** manter o Free agora com backup semanal rigoroso e reavaliar o Pro se (a) o LIDA tiver verba, ou (b) o uso crescer (muita gente marcando presença e editando atas todo dia). A decisão é sua e da diretoria.

*(Não verifiquei neste levantamento as regras de pausa por inatividade do plano Free. Confira em painel > Project Settings se há aviso de pausa; projeto pausado não aceita backup.)*

---

## 3. Frequência: quando fazer, e por quê

- **Toda semana** (sugestão: segunda-feira). O backup só protege o que existia **até** a hora em que foi feito: com backup semanal, o pior caso é perder 1 semana de dados.
- **Sempre antes de aplicar SQL ou migration** no Supabase (`apply_migration`, SQL Editor, `db push`). É a hora de maior risco: um `UPDATE` ou `DROP` errado vale como desastre. Faça o backup, confira o tamanho, e só então aplique.
- **Depois de um evento grande**: processo seletivo fechado, importação de membros, fim de semestre.
- **Uma vez por mês, teste a restauração** (seção 6) com o backup mais recente.

---

## 4. Onde guardar (e quantas cópias)

**Regra 3-2-1 simplificada para o LIDA:**

| Cópia | Onde | Como |
|---|---|---|
| 1 | **Computador** de quem fez, pasta `C:\Users\SEU-USUARIO\Backups-LIDA` | É a pasta padrão do script. Fica **fora do repositório** e **fora do OneDrive** (OneDrive sincronizaria arquivo sem senha). |
| 2 | **Drive do LIDA**, pasta **restrita** (só diretoria de TI e presidência) | Envie **só o arquivo compactado com senha** (passo 4.1). |
| 3 | Disco externo/pen drive guardado por outra pessoa da diretoria, **uma vez por mês** | Mesmo arquivo com senha. Protege contra perda da conta do Drive. |

**Quantas manter:** as **8 últimas semanais** (cerca de 2 meses) + **1 por mês nos últimos 6 meses**. Apague as mais antigas dos três lugares: é dado pessoal, e a LGPD pede não guardar além do necessário. Apagar do Drive = esvaziar a lixeira também.

### 4.1 Compactar com senha (7-Zip)

1. Instale o [7-Zip](https://www.7-zip.org/) (gratuito).
2. Clique com o botão direito em `lida-AAAA-MM-DD.sql` > **7-Zip > Adicionar ao arquivo...**
3. Formato **7z** (ou zip), em *Criptografia* digite uma **senha forte**, marque **Criptografar nomes de arquivos** (7z) e OK.
4. Envie o `.7z` para o Drive e apague o `.sql` solto do computador depois do teste de restauração (ou mantenha só em disco com BitLocker).
5. Guarde a senha do arquivo no **gerenciador de senhas do LIDA**, **nunca** no mesmo lugar do arquivo nem no registro.

**Pasta restrita no Drive:** crie `LIDA/TI/Backups-banco`, compartilhe só com quem precisa, e desligue "qualquer pessoa com o link".

Se perder a senha do `.7z`, o backup é inutilizável. Por isso o gerenciador de senhas.

---

## 5. Primeira configuração (uma vez)

### Passo 1. Instalar o `pg_dump`

O script usa o `pg_dump`, que vem com o PostgreSQL. **Não precisa de Docker.** (A alternativa `supabase db dump` exige Docker no Windows, por isso não usamos.)

1. Baixe o instalador para Windows em <https://www.postgresql.org/download/windows/>. Use a **versão igual ou mais nova** que a do Supabase (painel > Project Settings > Infrastructure mostra a versão do Postgres; a 17 ou 18 serve).
2. No instalador, na tela de componentes, deixe marcados **"Command Line Tools"** (traz `pg_dump` e `psql`) e **"PostgreSQL Server"** (o teste de restauração cria um servidor temporário com ele). Pode desmarcar *pgAdmin* e *Stack Builder*. O servidor não precisa ficar ligado: o teste cria o próprio e apaga no fim.
3. Teste, em um PowerShell novo:
   ```powershell
   & "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" --version
   ```
   O script acha sozinho a pasta `C:\Program Files\PostgreSQL\NN\bin`; não precisa mexer no PATH.

### Passo 2. Pegar os dados de conexão

1. No painel do Supabase, abra o projeto e clique em **Connect** (no alto da página).
2. Escolha **Session pooler** (porta **5432**) e copie dois valores: o **host** (algo como `aws-0-REGIAO.pooler.supabase.com`) e o **usuário** (`postgres.uyzajikvwtejsnljzbuq`).
3. A **senha do banco** não aparece depois que o projeto é criado. Se não souber, em *Project Settings > Database > Database password* use **Reset database password**, e guarde a nova no gerenciador de senhas. (Isso derruba quem usa a senha antiga, como scripts e integrações: avise antes. O site e as Edge Functions usam chaves da API, não essa senha.)

**Por que Session pooler?** A conexão "direta" (`db.<projeto>.supabase.co`) só funciona por IPv6 no plano Free/Pro, e muitas redes domésticas no Brasil não têm IPv6. O Session pooler (porta 5432) funciona por IPv4 e serve para backup. **Não use a porta 6543** (Transaction pooler): não serve para `pg_dump`. O script recusa essa porta.

### Passo 3. Liberar a execução de scripts (se o PowerShell reclamar)

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

---

## 6. Rotina

### Toda semana (cerca de 10 minutos)

1. Abra o PowerShell na pasta do repositório (`site-lida`).
2. Rode o backup (troque o host pelo copiado no passo 2):
   ```powershell
   .\scripts\backup\backup-banco.ps1 -Servidor aws-0-REGIAO.pooler.supabase.com -Usuario postgres.uyzajikvwtejsnljzbuq
   ```
   Digite a senha do banco quando pedir (**não aparece enquanto você digita**; é normal).
3. Leia o final. Deve aparecer **"Conferencias OK"**, o tamanho dos arquivos e o número de tabelas. Se o tamanho for ridículo (alguns bytes) ou aparecer erro vermelho: **não vale como backup**. Veja "Problemas comuns".
4. Teste a restauração (leva ~1 minuto, não toca no Supabase):
   ```powershell
   .\scripts\backup\testar-restauracao.ps1
   ```
   Deve terminar com **"RESTAURACAO TESTADA COM SUCESSO"**. Todas as tabelas devem aparecer `ok`. *(Faça este teste ao menos 1 vez por mês e sempre no primeiro backup.)*
5. Compacte com senha (7-Zip, seção 4.1) e envie para a **pasta restrita do Drive**.
6. Apague backups velhos (regra da seção 4).
7. Preencha uma linha em [REGISTRO-BACKUPS.md](REGISTRO-BACKUPS.md).

Opcional: `-Compactar` no passo 2 junta os arquivos num `.zip` **sem senha** (o `testar-restauracao.ps1` abre esse zip sozinho). Para o Drive, ainda use o 7-Zip com senha.

### Antes de aplicar SQL/migration

Passos 1 a 3 acima (não precisa compactar). Só rode o SQL depois de ver "Conferencias OK". Se algo der errado, o backup recém-feito é o ponto de volta.

### Em caso de desastre

**Primeiro: respire e não mexa em mais nada.** Cada novo comando pode piorar. Avise a presidência e não tente "consertar" com mais SQL.

**A. Apagaram ou alteraram dados (o projeto continua funcionando)**
1. Se for um erro de poucas linhas: **não restaure tudo**. Restaure o backup no teste local (`testar-restauracao.ps1 -Manter`), consulte a tabela lá e copie só as linhas perdidas de volta.
2. Faça um backup **agora** do estado atual (mesmo estragado): ele guarda o que ainda existe.
3. Se for muita coisa: restaure o último backup bom (ver B).

**B. Projeto corrompido, apagado, ou perdeu tudo (restaurar num projeto novo)**
1. Crie um **projeto novo** no Supabase (Free serve para emergência). Anote a nova senha do banco.
2. Aplique as **migrations** do repositório, em ordem (`supabase/migrations/`), para recriar o esquema do LIDA no projeto novo.
3. Recoloque os **dados** com o arquivo `lida-AAAA-MM-DD-dados.sql` (use o Session pooler do projeto novo):
   ```powershell
   $env:PGOPTIONS = "-c session_replication_role=replica"
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h HOST-DO-PROJETO-NOVO -p 5432 -U postgres.REF-NOVO -d postgres --single-transaction -v ON_ERROR_STOP=1 -f "C:\Users\SEU-USUARIO\Backups-LIDA\lida-AAAA-MM-DD-dados.sql"
   Remove-Item Env:\PGOPTIONS
   ```
   Se aparecer erro de chave duplicada em outra tabela, essa tabela já veio preenchida no projeto novo: gere o dump de novo sem ela (`--exclude-table-data`) ou apague as linhas dela no projeto novo antes. (`session_replication_role=replica` evita que as chaves estrangeiras reclamem pela ordem das tabelas.) Digite a senha quando pedir.
4. Reconfigure: segredos das Edge Functions, `functions deploy`, e as variáveis `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` na Vercel (a seção 1.2 lista tudo).
5. Reenvie os arquivos do Storage (se houver).
6. Teste login, área de membros e admin. As contas voltam, mas confirme que as senhas funcionam; se não, peça redefinição.
7. Se o plano for Pro, a documentação do Supabase também permite restaurar o backup diário **pelo painel** (Database > Backups): é o caminho mais simples, nesse caso.

> **Aviso honesto:** o teste de restauração deste guia roda num PostgreSQL local, e o `-dados.sql` foi recolocado em um banco local com o esquema vazio. A restauração para um **projeto Supabase novo** (passo B) segue a documentação, mas **NÃO foi ensaiada contra o Supabase**. **Ensaie uma vez num projeto Free descartável**, num dia calmo, antes de precisar.

**C. Conta do Supabase perdida ou projeto removido**: os backups no Drive e os segredos no gerenciador de senhas são o que salva. Sem eles não há como recuperar (a exclusão do projeto apaga também os backups do Supabase).

### Problemas comuns

| Mensagem | O que fazer |
|---|---|
| `Nao encontrei o 'pg_dump'` | Instale o PostgreSQL (passo 1). |
| `password authentication failed` | Senha errada. Reset em Project Settings > Database. |
| `could not translate host name` / `Network is unreachable` | Você usou a conexão direta (IPv6). Use o host do **Session pooler**. |
| `Tenant or user not found` | Usuário errado: no pooler é `postgres.REF`, com o ref do projeto. |
| `server version mismatch` / `aborting because of server version mismatch` | O `pg_dump` é mais velho que o Postgres do Supabase. Instale uma versão igual ou maior. |
| Aviso "erros" no teste de restauração só de papéis/extensões | Costuma ser inofensivo. Erro de **tabela** ou contagem diferente **não é**: refaça o backup. |

---

## 7. Cuidados com os dados pessoais

- O backup contém dados pessoais: e-mails, contas, atas, presenças e **os termos assinados** (presença/consentimento). Trate o arquivo inteiro como dado pessoal.
- A pasta do Drive deve ser **restrita** (só quem precisa), sem link público, e o arquivo vai **compactado com senha**.
- **Não renomeie** os arquivos de backup (`lida-AAAA-MM-DD...`): o `.gitignore` e o teste de restauração reconhecem esse nome. Não salve cópias soltas como `dump.sql` ou `backup.sql` dentro do repositório (esses nomes também estão bloqueados no `.gitignore`, mas o certo é guardar fora dele).

## 8. O que o script faz e não faz

- Pede a senha na hora (digitação escondida), usa só durante o `pg_dump` e remove a variável de ambiente que a guarda ao final. **Não existe senha em nenhum arquivo.**
- Recusa gravar dentro do repositório.
- Confere que cada arquivo não está vazio e termina com a marca de dump completo (detecta backup cortado no meio).
- Não altera nada no Supabase: só **lê**.
- O `.gitignore` bloqueia `lida-*.sql`, `*.dump`, `.zip/.7z` de backup e as pastas `Backups-LIDA/` e `backups/`. (Não bloqueamos `*.sql` em geral, porque as migrations são `.sql` e precisam ir para o git.)

**Limites:** o backup lê o banco em momentos ligeiramente diferentes para o `.sql` completo, o de dados e a contagem. Se alguém gravar durante esses segundos, uma contagem pode diferir em 1 linha no teste. Refaça o teste se ocorrer com uma tabela muito movimentada.
