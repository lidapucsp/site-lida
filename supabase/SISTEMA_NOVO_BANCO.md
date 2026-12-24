# Banco do sistema novo: cargos e quadro de tarefas

Regras do negócio: `Planejamentos/SISTEMA-NOVO.md`. Aqui está como o banco as guarda.
Nada disto muda o site atual: `tarefas`, `tarefas_ecossistema`, `equipes` e `profiles.is_admin` continuam iguais.

## Tabelas

| Tabela | O que guarda |
|---|---|
| `areas` | As 5 áreas: Marketing, Acadêmico, Administrativo, Tecnologia, Parcerias. |
| `pessoas_cargos` | Quem é o quê. Uma linha por cargo; a mesma pessoa pode ter várias. |
| `quadro_tarefas` | Os cartões do quadro. |
| `quadro_tarefas_historico` | O que aconteceu em cada cartão: quem fez, quando, de qual coluna para qual, e o comentário. |

**Cargos:** `admin` e `presidente` (sem área), `diretor` e `colaborador` (sempre com área).
Quem não tem nenhuma linha é **membro** e não vê o quadro.
Exemplo: a presidente que também dirige o Marketing tem duas linhas.

## Quem pode o quê

| | Vê | Cria | Move e edita | Aprova pedido e entrega | Arquiva e exclui | Mexe em cargos |
|---|---|---|---|---|---|---|
| Admin | tudo | para qualquer um, direto | qualquer tarefa | qualquer um | qualquer tarefa | todos |
| Presidente | tudo | para qualquer um; em área alheia escolhe pedir aprovação ou criar direto | qualquer tarefa | qualquer um | qualquer tarefa | todos, menos o de admin |
| Diretor | a própria área e o que pediu a outras | para si, para alguém do time ou o time todo; para outra área, vira pedido | as da própria área (finalizar, só a sua) | pedidos para a sua área; entregas conforme a regra abaixo | o que criou na própria área, e o próprio pedido ainda não aprovado | não |
| Colaborador | só as próprias, já aprovadas | não | só move as próprias | não | não | não |
| Membro | nada | não | não | não | não | não |
| Admin do painel atual (`is_admin`) sem cargo | nada no quadro | não | não | não | não | todos (para fazer a transição) |

**Quem é chamado a aprovar a entrega (coluna Revisão).** Admin e presidente podem aprovar qualquer uma, inclusive a própria; a regra abaixo diz de quem se espera a revisão:

- criou para si mesmo: ninguém, vai direto para Concluído;
- criada para uma pessoa: quem criou;
- criada para área ou grupo, feita por colaborador: a direção da área (num pedido entre áreas, a de destino);
- criada para área ou grupo, feita por diretor: a presidência;
- se a regra apontar para a própria pessoa: quem criou;
- se quem revisaria saiu ou perdeu o cargo: presidência ou direção da área.

Quem pede a outra área **não** reabre a tarefa depois de concluída lá.

**Tarefa "só para a presidente" não tem área** (`area_id` vazio): só presidência e admin mexem, e nenhuma direção a vê.
O mesmo vale para o cartão de grupo de uma presidente sem área. **Na tela:** filtrando por área ela não aparece, então "minha área" deve incluir também as tarefas atribuídas à própria pessoa.

## Arquivar e excluir

- **Arquivar** é o caminho normal: a tarefa sai do quadro (`arquivada_em` preenchido) e o histórico fica. Arquivada não anda nem é editada.
- **Restaurar** devolve para a mesma coluna.
- **Excluir** apaga a tarefa e o histórico, sem volta.
- As três seguem a mesma permissão.

O banco continua devolvendo as arquivadas a quem podia vê-las: **a tela precisa filtrar** `arquivada_em` vazio no quadro.

## Por que não dá para burlar

As tabelas de tarefas são **somente leitura** pela API. Toda mudança passa por uma função que confere o cargo:

| Função | Faz |
|---|---|
| `criar_tarefas` | Cria (um cartão por pessoa) ou abre um pedido. |
| `mover_tarefa` | Única forma de mudar de coluna: iniciar, enviar para revisão, aprovar, devolver, recusar... |
| `editar_tarefa` | Título, descrição, prazo, prioridade, responsável. (A tela deixou de trocar o responsável por aqui: usa `repassar_tarefa`.) |
| `repassar_tarefa` | Passa a tarefa para outra pessoa da área, com registro no histórico (TAR-04). |
| `arquivar_tarefa` | Tira do quadro, guardando o histórico. |
| `restaurar_tarefa` | Traz de volta. |
| `excluir_tarefa` | Apaga o cartão e o histórico dele. |

Na tela:

```ts
await supabase.rpc('criar_tarefas', { p_titulo: 'Ata da reunião', p_destino: 'time', p_area: 'academico' })
await supabase.rpc('mover_tarefa', { p_tarefa: id, p_acao: 'finalizar' })
```

Erros: código `42501` = sem permissão; `22023` = falta ou está errado algum dado. A mensagem já vem em português.

## Como aplicar

No SQL Editor do Supabase, um arquivo de cada vez, nesta ordem:

1. `migrations/20261210000002_perm02_areas_cargos.sql`
2. `migrations/20261210000003_tar02_quadro_tarefas.sql`
3. `auditoria/perm-02-confirmar.sql` (as 10 linhas devem mostrar `ok = true`)

Para desfazer: `reversao/…000003` e depois `reversao/…000002`.

## Primeiros cargos

Depois de aplicar, ninguém tem cargo. Veja os ids e cadastre (troque os textos entre `<>`):

```sql
select id, username, full_name, is_admin from public.profiles order by full_name;

insert into public.pessoas_cargos (pessoa_id, cargo, area_id) values
  ('<id de quem desenvolve>', 'admin', null),
  ('<id da presidente>', 'presidente', null),
  ('<id da presidente>', 'diretor', 'marketing'),
  ('<id de um diretor>', 'diretor', 'academico'),
  ('<id de um colaborador>', 'colaborador', 'academico');
```

## Trazer os dados atuais (proposta, nada foi migrado)

Fazer só depois que a tela nova estiver no ar, num script próprio, revisado antes de rodar. As tabelas antigas ficam intactas.

**Cargos.** Não há como deduzir com segurança: `is_admin` está em 5 contas e `equipes`/`membros_equipe` têm vínculos errados (PERM-04). Cadastrar à mão, a partir da lista confirmada pelos diretores. `membros_equipe` serve só de rascunho.

| `equipes.nome` | `areas.id` |
|---|---|
| Acadêmica | `academico` |
| Marketing | `marketing` |
| Administrativa | `administrativo` |
| Tech | `tecnologia` |
| (não existe) | `parcerias` |

**Tarefas.** Trazer só as que ainda estão abertas; as concluídas ficam como arquivo nas tabelas antigas.

| Origem | Status antigo | Vira |
|---|---|---|
| `tarefas_ecossistema` | `pendente` | `a_fazer` |
| | `em_andamento` | `em_andamento` |
| | `em_revisao` | `revisao` |
| | `concluida` | `concluido` (se for trazer) |
| | `cancelada` | não trazer |

- `atribuido_para` → `responsavel_id`; `criado_por` → `criador_id`; `equipe_id` → `area_id` pela tabela acima.
- `prioridade = 'urgente'` → `alta`.
- `criada_para = 'pessoa'` (quem criou revisa).
- Sem responsável ou sem área: listar e decidir uma a uma.
- `tarefas` (diretoria): mesma ideia; não tem área, então usar a área do responsável. Conferir os valores de `status` no banco antes.
- Registrar no histórico uma linha com `acao = 'migrar'`.

## Testes

`bash supabase/testes/rodar.sh` cria um PostgreSQL temporário, aplica as migrations (inclusive a PERM-05, sobre tabelas de conteúdo simuladas com as regras de hoje), testa a reversão e simula cada cargo, inclusive as tentativas que devem ser negadas (`10_regras_quadro.sql` e `20_edicao_por_area.sql`).

## Edição do conteúdo do site por área e poderes da presidente (PERM-05)

### Conteúdo por área

Diretor e colaborador de uma área editam o conteúdo dela pelo painel `/admin`.

| Área | Edita | Tabelas |
|---|---|---|
| Marketing | eventos e publicações | `eventos`, `publicacoes` |
| Acadêmico | calendário, reuniões e materiais | `calendario`, `aulas`, `materiais` |
| Administrativo | equipe da página Sobre e processo seletivo | `membros`, `processos_seletivos` e as 7 `processo_seletivo_*` |
| Tecnologia, Parcerias | nada do site | |

| | Vê (inclusive ocultos) | Cria | Altera e desativa | **Apaga de vez** |
|---|---|---|---|---|
| Colaborador da área | sim | sim | sim | **não** |
| Diretor da área | sim | sim | sim | sim |
| Presidente, admin (cargo), admin do painel (`is_admin`) | sim | sim | sim | sim |
| Quem não tem cargo, ou é de outra área | só o que já era público | não | não | não |

Cada tabela tem 4 regras ("Área vê/cria/altera/apaga <tabela>"), somadas às de admin. Leitura pública, itens ocultos (`ativo`, `exibir_site`) e soft delete não mudaram. `eixos`: só admin e presidente (cargos).

**Cascata:** apagar um `processos_seletivos` leva junto aprovados, FAQ e os demais itens dele. Como o colaborador não apaga o processo, não dispara a cascata; o diretor do Administrativo, a presidente e o admin sim, e isso é esperado. Prefira desativar (`exibir_site`).

### Presidente: quase tudo que o admin faz

O cargo `presidente` vê e faz tudo no painel: comunicados, participantes (contas), contatos, ecossistema, tarefas antigas e resumo, além das três áreas e dos eixos. **Única trava: só o admin concede ou retira o acesso de admin** (`profiles.is_admin`, e o cargo `admin` em `pessoas_cargos`, que já era só do admin).

No banco: regra "Presidência gerencia <tabela>" em `comunicados`, `contatos`, `tarefas`, `equipes`, `funcoes_equipe`, `membros_equipe`, `metricas_membros`, `tarefas_ecossistema`, `entregas` e `comunicados_ecossistema`; "Presidência edita perfis" em `profiles` (só alterar). Os gatilhos `guarda_profiles`, `guarda_comunicados_ecossistema` e `guarda_tarefas_ecossistema` passam a tratar a presidente como admin, **menos** `guarda_profiles` no `is_admin`, no `id` e no `created_at`. Ficaram de fora o fórum, o chat e os interesses (desligados no site).

Nas Edge Functions, `_shared/auth.ts` aceita `is_admin` **ou** cargo `presidente`, consultado no banco com a service role pelo token do chamador (nunca por dado do cliente). `manage-users`: a presidente cria contas, mas não remove um admin (`is_admin` ou cargo `admin`) nem a si mesma. `responder-contato` e `send-email` aceitam a presidente.

O cargo `admin` sozinho (sem `is_admin`) continua só com as três áreas e os eixos: o painel de hoje segue amarrado a `is_admin`.

### Na tela

`/admin` abre para `is_admin`, presidente ou quem tem cargo de Marketing, Acadêmico ou Administrativo (só a sua área). `/admin/tarefas`, `/admin/contatos` e `/admin/ecossistema` abrem para `is_admin` e presidente. O botão de apagar some para quem não pode (`src/hooks/usePodeApagar.tsx`) e o interruptor "Admin" dos participantes só aparece para `is_admin`. As regras da tela estão em `src/lib/permissoesConteudo.ts` e repetem as do banco: mudou lá, mude aqui.

### Aplicar e desfazer

No SQL Editor, depois das duas migrations do sistema novo:

1. `migrations/20261217000000_perm05_edicao_por_area.sql`
2. `auditoria/perm-05-confirmar.sql` (as 9 linhas devem mostrar `ok = true`)

Depois, publicar as funções (ver o relatório do PERM-05): `supabase functions deploy manage-users responder-contato send-email`.

Desfazer: `reversao/20261217000000_perm05_edicao_por_area.sql` (devolve os 3 gatilhos ao que a SEG-02 deixou; antes de reverter a `…000002`, reverta esta). Se as funções já foram publicadas, republique a versão anterior delas: a presidente deixa de passar pelo banco, mas as funções ainda a aceitariam.

## Reuniões internas e atas (REU-01)

Tabela `reunioes_internas`: data, título, participantes, pauta, ata, transcrição, encaminhamentos (textos), `anexos` (lista de links do Drive, `{titulo, url}`), `restrita` (só diretoria), `arquivada_em`, `criado_por`. O autor e a data de alteração são carimbados pelo banco (gatilho), não vêm do navegador.

| | Vê as abertas | Vê as restritas | Cria, edita, arquiva | **Apaga de vez** |
|---|---|---|---|---|
| Admin, presidente, admin do painel (`is_admin`) | sim | sim | sim | **sim** |
| Diretor de qualquer área | sim | sim | sim | **não** |
| Colaborador | sim | **não** | não | não |
| Membro sem cargo, visitante | não | não | não | não |

Funções novas (`lida_interno`): `reunioes_ve`, `reunioes_edita`, `reunioes_apaga`, `eh_diretor_de_alguma_area`. Regras: "Reuniões: cargo vê abertas", "diretoria vê todas", "diretoria cria", "diretoria edita", "presidência apaga". Migration aditiva: não altera nenhuma tabela nem regra existente (a tabela `aulas`, das reuniões públicas do site, segue igual).

**Na tela:** `/reunioes-internas` (lista com busca por título e texto, arquivadas, nova reunião) e `/reunioes-internas/:id` (detalhe, editar, arquivar, apagar). Link "Reuniões" na Área de Membros e no Painel Admin só para quem pode ver. Regras da tela em `src/lib/reunioes.ts` (repetem as do banco: mudou lá, mude aqui). Links de anexo só abrem se forem http(s).

**Aplicar:** depois das migrations do sistema novo, no SQL Editor: `migrations/20261222000000_reu01_reunioes_internas.sql` e `auditoria/reu-01-confirmar.sql` (as 7 linhas devem mostrar `ok = true`). **Desfazer:** `reversao/20261222000000_reu01_reunioes_internas.sql` (apaga a tabela e as atas dentro dela). Testes: `30_reunioes_internas.sql`, chamado por `rodar.sh`.

### Participantes por pessoa e encaminhamentos estruturados (REU-02)

Acrescenta colunas a `reunioes_internas` (as regras da REU-01 valem para elas, sem mudança):

| Coluna | O que guarda |
|---|---|
| `participantes_ids` (`uuid[]`) | Pessoas cadastradas que participaram, por id. O texto livre `participantes` segue para externos e quem não tem conta. |
| `encaminhamentos_lista` (`jsonb`) | Lista de `{quem_id, quem_nome, o_que, ate_quando}`. `quem_id` (pessoa cadastrada) **ou** `quem_nome` (digitado); `ate_quando` é `AAAA-MM-DD` ou nulo. O CHECK `reunioes_encaminhamentos_lista_ok` recusa o que fugir disso. |
| `encaminhamentos` (texto) | Vira "texto antigo": nada é apagado nem migrado; a tela mostra se tiver conteúdo, e o formulário deixa o texto para ser passado à lista. |

**Lista de pessoas:** a função `public.pessoas_para_reunioes()` devolve só `id` e `nome` (nome completo, ou usuário se não houver) de todos os perfis, e **só para quem já tem cargo** (ou é admin do painel); quem não tem cargo recebe lista vazia e o visitante não executa. Não expõe e-mail nem outros dados.

**Aplicar:** `migrations/20261223000000_reu02_participantes_encaminhamentos.sql` e `auditoria/reu-02-confirmar.sql` (5 linhas `ok = true`). **Desfazer:** `reversao/20261223000000_reu02_participantes_encaminhamentos.sql` (apaga as duas colunas novas e a função; o texto antigo e a REU-01 ficam).

Ideias fora do escopo: resumo automático da transcrição por IA e integração com o Google Meet.

## Telas

| Rota | Quem usa |
|---|---|
| `/quadro` | Quem tem cargo. Link "Tarefas" na Área de Membros e no Painel Admin. |
| `/presenca` | Quem tem cargo (e `is_admin`) vê; marcam Administrativo, Acadêmico, presidente e admin. Link "Presença" na Área de Membros e no Painel Admin. |
| `/turmas` | Quem liga contas e cuida das turmas: admin, presidente, diretores, Administrativo e Acadêmico. Acessos extras: admin, presidente e diretores. Link "Turmas" nos cabeçalhos. |
| `/reunioes-internas` | Quem tem cargo e admin do painel; criar e editar, só diretor, presidente e admin. |
| `/quadro/pessoas` | Admin, presidência e, na transição, admin do painel (`is_admin`). |
| `/admin` | `is_admin` e presidente (tudo); quem tem cargo de Marketing, Acadêmico ou Administrativo (só a sua área); o cargo `admin` sozinho vê as três áreas e eixos. |

As regras que a tela usa para mostrar botões e explicar recusas estão em
`src/lib/permissoesTarefas.ts`. Elas repetem as do banco: **mudou uma função ou regra aqui,
mude lá também**. Quem decide continua sendo o banco. O acesso aos dados fica em `src/lib/quadro.ts`.

## Presença das aulas e oficinas (PRES-01)

Substitui a planilha. Tela `/presenca`: escolhe a turma e vê uma tabela com um aprovado por linha e uma aula ou oficina (do `calendario`, `categoria` aula/oficina, ou o tipo Reunião/Estudo) por coluna. A caixa salva na hora; há total por pessoa e por encontro, busca por nome, "termo assinado" e exportar CSV.

| Tabela | O que guarda |
|---|---|
| `presencas` | Uma linha = a pessoa esteve naquele encontro: `aprovado_id`, `calendario_id`, `marcado_por`, `marcado_em`. Desmarcar apaga a linha. |
| `presenca_termos` | Termo assinado (sim/não) por `aprovado_id`, com o link opcional do documento (`link_termo`) e `marcado_por` e `marcado_em`. |

**Só chaves**: nenhum nome, e-mail ou telefone é copiado. O nome vem de `processo_seletivo_aprovados` pela função `presenca_alunos(p_processo)`; as turmas, por `presenca_turmas()` (só quem pode ver executa; as regras das tabelas dos aprovados não mudaram).

| | Vê | Marca, desmarca e marca o termo |
|---|---|---|
| Admin, presidente, `is_admin` | sim | sim |
| Diretor e colaborador de Administrativo e de Acadêmico | sim | sim |
| Diretor e colaborador de Marketing, Tecnologia e Parcerias | sim | **não** |
| Sem cargo, visitante | não | não |

Quem marcou e quando são carimbados por um gatilho (o cliente não escolhe); o cliente só envia as duas chaves. Ninguém altera o carimbo, e o termo não se apaga. Apagar um encontro do calendário ou um aprovado leva junto as presenças dele.

**Só vale o que faz sentido** (gatilho `presenca_valida`): presença só em aula ou oficina **ativa** (categoria; sem categoria, Reunião e Estudo contam como aula), da **mesma época da turma** (`periodo` "2026.2" = julho a dezembro de 2026) e de turma **publicada** (`exibir_site`). Turma não publicada só aparece e só recebe marcação de admin, presidente e `is_admin`. Para isso a turma precisa estar publicada no painel antes de marcar.

**Link do termo:** campo opcional (Drive etc.). O banco só aceita `http://` ou `https://`, sem espaços e até 500 caracteres (`CHECK presenca_termos_link_http`); `javascript:`, `data:` e `ftp:` são recusados. Quem pode marcar a presença edita o link; quem só vê tem o atalho. Na tela, ícone de corrente ao lado da caixa do termo.

**Exportar:** botões CSV e Excel (.xlsx). O Excel usa `exceljs`, carregado só ao clicar. Nas duas saídas, texto que começa com `=`, `+`, `-`, `@` ou `＠` ganha um apóstrofo (evita fórmula). O `exceljs` traz avisos do `npm audit` em dependências dele (`unzipper`, `uuid`); o site só **escreve** planilhas, nunca abre arquivo de fora, e o código só roda no navegador de quem exporta.

**Tom:** a presença não é obrigatória em tudo (há quem participe só pelo online). A tela diz isso no topo e mostra os percentuais só como controle: sem cores de alerta nem faixa mínima.

**Termo (gravação):** o site grava com `update` e, se não existir linha, `insert`. O `upsert` do PostgREST não funciona de propósito: ele tenta atualizar também a chave (`aprovado_id`), e o banco só libera a coluna `assinado`.

**Para o AUTO-02 (certificados, já feito; ver a seção própria abaixo):** presença de uma pessoa = `select count(*) from presencas where aprovado_id = ...`; encontros da turma = `calendario` ativo de aula/oficina no período. O percentual da tela usa os encontros ativos desde a data escolhida (padrão: 1º/jan ou 1º/jul do ano da turma, pelo `periodo` "2026.2").

Aplicar (depois de PERM-02 e SITE-07): `migrations/20261222000001_pres01_presenca.sql`, depois `auditoria/pres-01-confirmar.sql` (10 linhas `ok = true`). Desfazer: `reversao/20261222000001_pres01_presenca.sql` (apaga as presenças marcadas). Regras da tela em `src/lib/presenca.ts`: mudou lá no banco, mude aqui. Testes: `testes/30_presenca.sql`.

## Defeitos menores da SEG-02 (SEG-04)

Fórum, chat e entregas (recursos hoje desligados no site, mas o banco está ativo). Não mexe nas tabelas do sistema novo.

| Defeito | Causa | O que o banco faz agora |
|---|---|---|
| Contadores do fórum não subiam | A função antiga rodava com o direito de quem curtia/comentava; o RLS só deixa o autor alterar o post, então o `update` atingia 0 linhas sem erro | Gatilhos `zz_seg04_contadores` **recalculam** (count) com função `security definer`; o valor final é sempre a contagem real. A migration também corrige os contadores já defasados |
| Autor reativava post/comentário moderado | `guarda_forum` não olhava `ativo` | Quem não é admin não altera conteúdo desativado (nem reativa, nem edita). Autor ainda desativa o próprio conteúdo ativo |
| Data, nome e avatar falsificáveis | Vinham do navegador | Gatilho `seg04_carimba_autoria` (fórum, chat, entregas): `created_at`/`updated_at` = agora; `autor_nome`/`autor_avatar` vêm do `profiles` (nome, senão username, senão "Membro"). Nome/avatar/data não mudam na edição; no chat, só texto e anexo mudam. SQL Editor e service role ficam livres |
| Entrega em tarefa de outra pessoa | A regra só exigia enxergar a tarefa | Exige `tarefas_ecossistema.atribuido_para = auth.uid()` (mantém as travas anteriores) |
| Chat não atualizava sozinho | `chat_mensagens` não estava na publicação `supabase_realtime` | Tabela adicionada à publicação; o Realtime respeita o RLS |

Aplicar (depois da SEG-02): `migrations/20261224000000_seg04_defeitos_menores.sql`, depois `auditoria/seg-04-confirmar.sql` (9 linhas `ok = true`). Desfazer: `reversao/20261224000000_seg04_defeitos_menores.sql` (atenção ao último passo: tira o chat do Realtime). Testes: `bash supabase/testes/rodar-seg04.sh` (PostgreSQL local; tabelas simuladas a partir do que a SEG-02 documenta, não da produção).

Não mudou o schema (`src/types/database.ts` igual). O gatilho antigo do contador não está no repositório e continua no banco: não atrapalha, pois o novo roda por último e recalcula.

## Repasse de tarefas e prazos (TAR-04)

**Repassar** = trocar o responsável de uma tarefa já aprovada, deixando registrado quem fez isso.

| Quem | Pode repassar? |
|---|---|
| Admin, presidência | Sim, para qualquer pessoa da área da tarefa (inclusive outro diretor). |
| Direção da área da tarefa | Sim, para si ou para colaborador da própria área. Não para outro diretor. |
| Colaborador, membro sem cargo, direção de outra área | Não (a tarefa nem aparece para quem não a vê: "não encontrada"). |

Mais regras: só tarefa **a fazer, em andamento ou em revisão**, e não arquivada (pedido pendente se aprova; concluída se reabre). Quem recebe tem de ser da **área da tarefa**; tarefa da presidência (sem área) só vai para presidente. Em revisão, o repasse volta para "A fazer" (a entrega era de outra pessoa).

**O que fica gravado:** em `quadro_tarefas_historico`, uma linha `acao = 'repassar'` com `autor_id` (quem repassou), `detalhes = {de, para}`, `responsavel_id` (novo), `comentario` (recado, opcional) e `created_at`. Em `quadro_tarefas`, `repassada_por` e `repassada_em` guardam só o último repasse, para o cartão mostrar sem ler o histórico. Se o responsável mudar por outro caminho (`editar_tarefa`, aprovar pedido), um gatilho limpa esses dois campos.

**Tela:** o cartão mostra responsável, "Criada por" (ou "Repassada por"), e o prazo com destaque discreto: vencida e "vence hoje" em vermelho, "vence em até 3 dias" em dourado, o resto só a data. Há filtro por prazo (vencidas; vencidas e próximos 7 dias; sem prazo), ordem por prazo, o filtro por pessoa de antes, e o botão **Meus prazos** (minhas tarefas abertas vencidas ou que vencem em até 7 dias). O cartão aberto mostra o **Histórico** em linha do tempo. Regras da tela: `src/lib/permissoesTarefas.ts` (`candidatosAoRepasse`, espelho de `motivo_sem_repasse`) e `src/lib/prazos.ts`. Mudou no banco, mude lá.

**Aplicar** (depois da TAR-02): `migrations/20261224000001_tar04_redistribuicao_prazos.sql`, depois `auditoria/tar-04-confirmar.sql` (5 linhas `ok = true`). Só acrescenta: duas colunas, um gatilho e duas funções; nada existente muda. Desfazer: `reversao/20261224000001_tar04_redistribuicao_prazos.sql` (os registros `repassar` já gravados ficam no histórico). Testes: `testes/40_repasse_tarefas.sql` (inclui colaborador repassando, pessoa de outra área e membro sem cargo).

## Acesso por semestre: turmas e acessos extras (HIST-03 e HIST-04)

Desenho e decisões: `Planejamentos/HIST-03-desenho.md`. Cada pessoa continua com a conta ao fim do semestre e vê só o conteúdo da turma dela, mais o conteúdo geral e o que for liberado como exceção.

**O interruptor `acesso_config.filtro_ativo` nasce DESLIGADO.** Desligado, aplicar a migration não muda nada para ninguém (aulas, materiais e perfis seguem visíveis a todo logado). Liga-se em janeiro, depois de ligar as contas às turmas; desligar de novo é a reversão imediata (tela `/turmas`, aba Turmas, só admin e presidente).

| Tabela | O que guarda |
|---|---|
| `turmas` | Um semestre (`codigo` "2026.2", início, fim, situação, `processo_id` do seletivo, opcional). A **turma atual é a de início mais recente**. Nascem 2026.1 (encerrada, vazia: ninguém recadastrado) e 2026.2. |
| `turma_membros` | Conta ↔ turma, só chaves (`pessoa_id`, `turma_id`, `aprovado_id` opcional, `situacao` ativo/desligado). Veterano = duas linhas. Quem ligou e quando vêm do banco. |
| `acessos_extras` | Libera a uma pessoa **uma** turma, **uma** aula ou **um** material (CHECK). Motivo obrigatório, validade opcional, revogar só marca `revogado_em` (nada se apaga). |
| `acesso_config` | Uma linha: o interruptor. |
| `aulas.turma_id`, `materiais.turma_id` | Turma do conteúdo. **Nulo = geral** (todo membro vê). `calendario` não tem turma (é público). |

### Quem vê o quê (com o filtro ligado)

| | Aulas e materiais ativos | Perfis (aba Membros) |
|---|---|---|
| Admin (`is_admin`), presidente, qualquer cargo (diretor, colaborador) | todas as turmas | todos |
| Membro de uma ou mais turmas (ativo) | geral + turma(s) dele + acessos extras vigentes | ele, a própria(s) turma(s) e a diretoria (quem tem cargo) |
| Membro `desligado` ou conta sem vínculo e sem cargo | só o geral + acessos extras | ele mesmo e a diretoria |
| Visitante | nada | nada |

As regras "Área vê/cria/altera/apaga" (PERM-05) não mudam: quem edita o Acadêmico continua vendo e editando tudo.

| Ação | Quem |
|---|---|
| Criar e encerrar turma, ligar conta, classificar conteúdo por período | admin, presidente, qualquer diretor, Administrativo e Acadêmico (`lida_interno.gerencia_turmas`) |
| Conceder e revogar acesso extra | admin, presidente e **todos os diretores**; colaborador não (`concede_acesso`) |
| Ligar e desligar o filtro; apagar turma vazia | admin e presidente (`altera_filtro`) |

### Regras do banco

- `lida_interno.ve_conteudo(turma, tipo, item)` decide aulas e materiais; `lida_interno.ve_perfil(pessoa)` decide os perfis. Regras novas: "Membro vê aulas da turma", "Membro vê materiais da turma", "Perfis: própria turma ou cargo".
- **A migration retira as regras antigas de leitura aberta** (`ativo = true` em aulas e materiais; `true` em profiles), achando-as pelo texto, não pelo nome (o nome da de `aulas` e a de `profiles` não estavam no repositório). Ela avisa quantas retirou. Se a confirmação mostrar `false` nas linhas 12 ou 13, ainda sobra uma regra aberta e o filtro não valeria: rode `auditoria/seg-02-consultas.sql` e retire a que sobrou.
- `public.sugerir_vinculos(turma)`: pares conta × aprovado pelo nome (sem acento, sem "de/da"; palavras em comum ÷ palavras do conjunto, mínimo 40%). **Não usa e-mail**: o aprovado não tem e-mail, e nada foi importado. Só sugere; quem liga é uma pessoa, na tela.
- `public.classificar_conteudo(tipo, turma, de, até)`: põe a turma em aulas ou materiais sem turma de um período. Vale o RLS de quem chama (só o Acadêmico e acima alteram).
- Conta nova (função `manage-users`, campo `turma_id`) já nasce ligada à turma escolhida em Participantes. Se a ligação falhar, a conta fica criada e a resposta avisa.

### Telas

`/turmas` (abas Turmas, Ligar contas, Acessos extras); `FiltroTurma` nas abas de aulas e materiais da Área de Membros (quem tem cargo abre na turma atual, com "outras turmas" e "todas"; membro com uma turma só não vê o filtro); campo Turma nos formulários de aulas e materiais do Painel (padrão: turma atual; "Todas as turmas" = geral); coluna Turma nas listas. As regras da tela estão em `src/lib/turmas.ts` e repetem as do banco: mudou lá, mude aqui. O front funciona antes da migration (esconde o que depende dela).

### Aplicar (ordem)

1. `migrations/20261225000000_hist03_turmas.sql` (depois de PERM-05 e REU-01). Com o filtro desligado, nada muda.
2. `auditoria/hist-03-confirmar.sql`: 13 linhas `ok = true` (12 e 13 acusam qualquer regra de leitura aberta, inclusive `IS TRUE`, `IS NOT NULL`); a 14 (contas sem cargo e sem turma) só fica `true` depois de ligar as contas.
3. Publicar a função: `supabase functions deploy manage-users`.
4. Em `/turmas`: conferir o seletivo de cada turma, ligar as contas (sugestões por nome), classificar o conteúdo antigo por período. Em janeiro, ligar o filtro.

Desfazer: `reversao/20261225000000_hist03_turmas.sql` (apaga turmas, vínculos e acessos extras; devolve a leitura aberta). Testes: `testes/50_hist03_turmas.sql`, chamado por `rodar.sh`.

**Ajustes do QA (HIST-03):** a migration **aborta** (nada muda) se não achar nenhuma regra de leitura aberta em `aulas`, `materiais` ou `profiles`; reconhece `true`, `ativo = true`, `ativo IS TRUE`, `id IS NOT NULL`, `auth.uid() IS NOT NULL` e combinações com AND (`lida_interno.politica_aberta`). Rodar de novo depois de aplicada é seguro. O mesmo acesso extra não pode estar ativo duas vezes (revogue para liberar de novo). `manage-users` confere a turma antes de criar a conta. Quem está na mesma equipe do Ecossistema (os dois **ativos**, `ativo is not false`) continua vendo o perfil do colega, mesmo de outra turma e sem cargo. O colega de equipe vê o perfil inteiro, não só o nome: é o mesmo que um colega de turma já vê (decisão aceita).

## Certificados em PDF (AUTO-02)

Gera o certificado **no navegador** (biblioteca `pdf-lib`, carregada só ao abrir a janela; cerca de 175 kB comprimidos), a partir da presença marcada em `/presenca`. Sem serviço externo, sem e-mail por enquanto. **O PDF não é guardado**: o banco guarda só o registro de cada emissão e as configurações.

**Na tela `/presenca`** (só quem marca presença vê): ícone de medalha na coluna de cada aula/oficina (todos os presentes) e na linha de cada pessoa (só habilitado se ela tem presença). A janela deixa escolher a atividade, desmarcar pessoas, ajustar **horas**, **texto**, **assinaturas** e **fundo**, e tem "Pré-visualizar". Ao gerar, baixa um PDF com uma página por pessoa. As horas e o texto já vêm do último certificado emitido; pessoas que já receberam aparecem com "já emitido", **vêm desmarcadas**, e marcá-las exige confirmar "emitir outro com novo código" (o anterior continua válido). Lote misto: os novos emitem e os já emitidos só com a confirmação.

**Texto:** variáveis `{nome}`, `{atividade}`, `{data}` (por extenso) e `{horas}`. O registro guarda o texto com as variáveis.

**Fundo:** o padrão do LIDA é **desenhado pelo site** (creme, borda navy e dourada, logo e mascote de `public/`). Outras imagens enviadas viram opções na escolha do fundo.

| Tabela | O que guarda |
|---|---|
| `certificados` | Uma linha por emissão: `codigo` (8 letras/números sem 0, O, 1, I; único), `aprovado_id`, `calendario_id`, **`nome` e `atividade` copiados** (o registro vale mesmo se a turma ou a aula mudar), `data_atividade`, `horas`, `texto`, `assinaturas` (nomes usados), `emitido_por`, `emitido_em`. Contém o nome de quem recebeu. |
| `certificado_assinaturas` | `nome`, `cargo`, `arquivo` (caminho no bucket), `padrao` (já vem marcada), `ordem`. |
| `certificado_fundos` | `nome`, `arquivo` (caminho no bucket). |

**Arquivos:** bucket **privado** `certificados` do Supabase Storage (pastas `assinaturas/` e `fundos/`, só PNG/JPG, até 2 MB). Nunca em `public/` nem no git. O navegador baixa a imagem com a sessão de quem está logado e a embute no PDF.

| | Emite e lê (assinaturas, fundos, registros, arquivos) | Cadastra e remove assinaturas e fundos |
|---|---|---|
| Admin, presidente, `is_admin` | sim | **sim** |
| Diretor e colaborador de Administrativo e de Acadêmico | sim | não |
| Marketing, Tecnologia, Parcerias | não | não |
| Sem cargo, visitante | não | não |

**Emitir só pela função** `emitir_certificados(p_calendario, p_aprovados, p_horas, p_texto, p_assinaturas, p_reemitir)`: ninguém insere nem altera `certificados` direto. A função confere a permissão (`pode_marcar_presenca`), que a atividade é aula/oficina **e está ativa no calendário**, que a pessoa **tem presença marcada** nela e que a turma está publicada (turma oculta: só admin e presidência); **pega nome, atividade e data do banco** (o cliente não escolhe) e gera o código. **Quem já recebeu certificado da atividade é recusado**, a menos que `p_reemitir = true` (a janela só manda `true` depois da confirmação); a recusa cancela o lote inteiro. Horas de 0,5 a 200; texto até 2000 caracteres; até 300 pessoas por vez. O site usa o que a função devolveu para desenhar o PDF, então o código impresso é sempre o registrado.

**Verificação pública (opcional, feita):** `/verificar/CODIGO` chama `verificar_certificado(codigo)`, que o visitante pode executar e devolve **só** nome, atividade, data e horas do código exato, ou nada. O PDF traz o código e o endereço. Se não quiser a página, basta tirar a rota; o banco continua igual.

**Limites conhecidos:** as fontes do PDF (Times) só escrevem Latin-1; caractere fora disso (por exemplo, nome em outro alfabeto) sai como "?". **Tamanho do PDF:** as imagens entram uma só vez no arquivo (as páginas só as desenham de novo) e são reduzidas antes (mascote 600 px, logo 300 px, assinatura 600 px, fundo enviado 2000 px em JPEG). Medido no navegador: 1 certificado ≈ 195 kB, 48 ≈ 280 kB, 300 ≈ 740 kB, sem travar a aba. Se a geração do PDF falhar depois de o banco registrar, os registros ficam e a pessoa gera de novo (com outro código). Sem validade/revogação de código nesta versão.

Aplicar (depois de PERM-02 e PRES-01): `migrations/20261226000000_auto02_certificados.sql`, depois `auditoria/auto-02-confirmar.sql` (9 linhas `ok = true`). No Supabase real, confirmar em Storage que o bucket `certificados` existe e está privado. Desfazer: `reversao/20261226000000_auto02_certificados.sql` (apaga os registros; os arquivos do bucket precisam ser removidos no painel). Regras da tela em `src/lib/certificado.ts` (`podeGerirCertificados` repete `pode_gerir_certificados`). Testes: `testes/50_certificados.sql`, `src/lib/certificado.test.ts`, `src/pages/Presenca.test.tsx`.

## Histórico por semestre (HIST-02)

Tela `/membros/historico` (link no alto da Área de Membros). Cada semestre é uma **pasta** (turma), da mais nova para a mais antiga; a mais nova é a **turma atual** (destacada e já aberta). Dentro: abas **Aulas**, **Materiais**, **Membros** e **Diretoria**, com contagens no cabeçalho, busca por texto (sem acento) e estado vazio (a turma 2026.1 aparece vazia). Conteúdo sem turma, ou liberado por acesso extra a uma aula ou material de turma que a pessoa não abre, fica na pasta **Conteúdo geral e liberados**.

**Quem vê o quê** (é a regra do HIST-03; nada novo foi aberto):

| | Pastas | Membros da turma |
|---|---|---|
| Admin, presidente, qualquer cargo | todas | todos (quem tem cargo aparece em Diretoria, não em Membros) |
| Membro com vínculo ativo (inclui ex-membro de conta mantida e veterano) | a(s) turma(s) dele | só os da(s) turma(s) dele |
| Acesso extra à turma inteira | essa turma, aulas e materiais | **não vê nomes nem a contagem** (mostra "—") |
| Desligado, ou conta sem vínculo e sem cargo | só "Geral e liberados" | nenhum |
| Filtro desligado (como nasce) | todas | todos |

A **diretoria** (quem tem cargo: diretor, colaborador, presidente, admin) é visível a todo logado, como já é nos perfis. Aulas e materiais são lidos direto pela RLS; as contagens saem só do que chegou.

**Migration `20261227000002_hist02_historico.sql`** (só acrescenta duas funções; nenhuma tabela, regra ou dado muda): `public.historico_turmas()` (pastas que a pessoa abre e se vê as pessoas, repetindo `ve_conteudo`) e `public.historico_pessoas()` (ids de membros por turma e da diretoria). Existem porque `turma_membros` deixa o membro ler só o próprio vínculo; as funções são `security definer` com `search_path` fixo, só `authenticated` executa. Os nomes vêm de `profiles`, sob a regra de perfis. Sem a migration a tela mostra "Histórico indisponível" e o resto do site segue igual.

Aplicar (depois da HIST-03): `migrations/20261227000002_hist02_historico.sql`, depois `auditoria/hist-02-confirmar.sql` (5 linhas `ok = true`). Desfazer: `reversao/20261227000002_hist02_historico.sql`. Testes: `testes/60_hist02_historico.sql` (29 verificações: membro, veterano, desligado, sem vínculo, acesso extra, vencido, revogado, diretor, presidente, admin, visitante). Regras da tela em `src/lib/historico.ts` (`src/lib/historico.test.ts`); hook `useHistorico`.

## Predefinições de e-mail e fotos (MAIL-03)

Tabela `modelos_email_predefinicoes` (modelo, nome, `campos` jsonb, assunto, `criado_por`, `ultimo_uso_em`) para salvar, duplicar e reutilizar o preenchimento dos modelos de e-mail. **Quem acessa:** só quem já pode enviar comunicados (`lida_interno.envios_email_le()`: admin do painel e presidente), com leitura, criação, alteração e exclusão; diretor, colaborador, membro e visitante não veem nada. `criado_por` deve ser quem está criando e `criado_em`/`criado_por` não mudam depois. Não guarda destinatários. O bucket **público** `email-imagens` guarda as fotos dos professores (2 MB, PNG/JPG, escrita só em `fotos/` por quem envia e-mails). Detalhes e uso: `docs/emails/MAIL-03.md`.

Aplicar (depois do MAIL-02): `migrations/20261227000000_mail03_modelos.sql`, depois `auditoria/mail-03-confirmar.sql` (9 linhas `ok = true`). Desfazer: `reversao/20261227000000_mail03_modelos.sql` (apaga as predefinições; as fotos do bucket saem à mão no painel). Testes: `testes/60_mail03_modelos.sql`.

## Aviso por e-mail ao atribuir/repassar tarefa (TAR-07)

Direção da área da tarefa, presidência e admin podem **avisar o responsável por e-mail** (botão no cartão, opção marcada ao repassar e ao criar). Colaborador não avisa. O envio é pela função `send-email` (ação `aviso_tarefa`, mesmo SMTP, teto diário e log `envios_email` do MAIL-02); o navegador manda só o id da tarefa.

**No banco** (migration `20261227000001_tar07_aviso_email.sql`, sem tabela nova): `pode_avisar_tarefa(tarefa)` (logado: "posso?" e por quê, sem devolver o e-mail), `reservar_aviso_tarefa(pessoa, tarefa)` e `cancelar_aviso_tarefa(historico)` (**só `service_role`**). Regras: tarefa a fazer/em andamento/revisão, não arquivada, com responsável diferente de quem avisa, conta do responsável com e-mail válido (`auth.users.email`) e **no máximo 1 aviso por tarefa+responsável a cada 10 minutos**. O aviso fica no `quadro_tarefas_historico` (`acao = 'avisar_email'`, `autor_id` = quem avisou, `responsavel_id` = quem recebeu); se o e-mail não sai, a reserva é apagada.

**Aplicar:** a migration (depois de TAR-02 e MAIL-02), `auditoria/tar-07-confirmar.sql` (4 linhas `ok = true`), publicar `send-email`. Desfazer: `reversao/20261227000001_tar07_aviso_email.sql`. Testes: `testes/40_tar07_aviso.sql`, `src/lib/avisoTarefa.test.ts`, `src/pages/quadro/Quadro.test.tsx`. Detalhes de uso: `docs/emails/TAR-07.md`.

## Termos de adesão assinados (DOC-01a)

Checklist de quem entregou o termo e quem falta, por turma, na tela `/termos-de-adesao` (atalho "Termos de adesão" nos cabeçalhos). O **termo continua no Drive privado**; o site guarda só o estado, o link e quem mudou. Não há tabela nova: reaproveita `presenca_termos` (PRES-01), que ganhou 3 colunas.

| Coluna | Para quê |
|---|---|
| `estado` | `pendente` (padrão), `entregue` ou `dispensado`. `assinado` (usado na Presença) é sempre `estado = 'entregue'`: um gatilho mantém os dois de acordo, então a caixa "termo assinado" da Presença continua funcionando. |
| `entregue_em` | Data (fuso de São Paulo) em que passou a entregue. Preenchida pelo banco. |
| `dispensa_motivo` | Obrigatório (3 a 300 letras) quando dispensado; vazio nos outros estados. |

Quem mudou e quando: `marcado_por` e `marcado_em`, carimbados pelo banco a cada mudança (guardam só a última; não há histórico completo).

**Quem vê e edita:** diretor e colaborador do **Administrativo**, **presidente**, **admin** (cargo) e `is_admin`, pela função `lida_interno.pode_gerir_termos()`. Os outros não leem a tabela nem pela API. **Muda a PRES-01:** antes, qualquer cargo via o termo (estado e link); agora a lista da Presença (`presenca_alunos`) devolve "não assinado" e sem link para quem não gerencia, e a coluna do termo some da tela e da exportação. Acadêmico continua marcando presença normalmente, mas deixa de marcar termo. O membro comum nunca viu nada disso.

**Funções:** `termos_lista()` (todas as pessoas das turmas publicadas, com turma do HIST-03, estado, link, data, motivo e nome de quem mudou; presidente e admin veem também turma não publicada) e `termo_registrar(aprovado, estado, link, motivo)`. O navegador **não** escreve nas colunas novas direto: só por `termo_registrar`, que exige o motivo na dispensa e guarda o link só quando entregue. O banco (`presenca_termos_link_http`, trocado nesta migration) e a tela só aceitam **https**; links `http://` antigos, se houver, não são mexidos: a migration avisa e deixa a validação para depois que forem trocados. **Dispensado é protegido na Presença:** a caixa e o link da Presença não desfazem a dispensa (o gatilho recusa, erro 22023) e a tela mostra "Dispensado: veja em Termos de adesão"; `presenca_alunos` ganhou a coluna `termo_dispensado`. Desmarcar pela Presença zera o link, como `termo_registrar`. O site não consegue saber se o link do Drive é "qualquer pessoa com o link": o aviso na tela pede só pasta restrita.

**Aplicar (depois de PRES-01 e HIST-03):** `migrations/20261228000000_doc01_termos.sql`, depois `auditoria/doc-01-confirmar.sql` (9 linhas `ok = true`). Quem já estava com "assinado" vira "entregue", sem mudar quem marcou nem quando. Sem a migration, a tela mostra erro de carregamento e a Presença segue como era. Desfazer: `reversao/20261228000000_doc01_termos.sql` (some só o "dispensado" e o motivo; "entregue" fica como `assinado` + link). Testes: `testes/70_doc01_termos.sql` (~70 verificações) e `src/lib/termos.test.ts`, `src/pages/TermosAdesao.test.tsx`. A auditoria `pres-01-confirmar.sql` passou a aceitar `pode_gerir_termos` nas regras do termo.
