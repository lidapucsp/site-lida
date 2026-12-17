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
| `editar_tarefa` | Título, descrição, prazo, prioridade, responsável. |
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

## Edição do conteúdo do site por área (PERM-05)

Diretor e colaborador de uma área editam o conteúdo dela pelo painel `/admin`. Admin e presidente (cargos) editam tudo; o admin atual (`profiles.is_admin`) segue como sempre.

| Área | Edita | Tabelas |
|---|---|---|
| Marketing | eventos e publicações | `eventos`, `publicacoes` |
| Acadêmico | calendário, reuniões e materiais | `calendario`, `aulas`, `materiais` |
| Administrativo | equipe da página Sobre e processo seletivo | `membros`, `processos_seletivos` e as 7 `processo_seletivo_*` |
| Tecnologia, Parcerias | nada do site | |
| Admin e presidente | as três áreas e os eixos | também `eixos` |

**Continuam só do admin atual (`is_admin`):** comunicados, contatos, contas e participantes (função `manage-users`), ecossistema e as tarefas antigas. A presidente que não é `is_admin` **não** vê essas abas: dar a ela isso exige mudar também as funções `manage-users`, `responder-contato` e `send-email`. Eixos ela edita (regra própria).

**Como o banco garante:** `lida_interno.edita_conteudo('<área>')` responde se quem chama (`auth.uid()`) é admin, presidente ou tem cargo naquela área; sem cargo, responde não. Cada tabela ganhou uma regra "Área edita ..." (`for all`, só para `authenticated`) somada às de admin. As de leitura pública, itens ocultos (`ativo`, `exibir_site`) e soft delete não mudaram. A regra vale também para ler, para o editor ver os itens ocultos e conseguir desativá-los. Quem edita também pode apagar de vez, como o admin já podia.

**Na tela:** `/admin` abre para quem é `is_admin` ou tem cargo que edita alguma área, e mostra só as abas da sua área (`src/lib/permissoesConteudo.ts`, que repete a regra do banco). Quem não tem cargo vai para `/membros`. Na Área de Membros o botão "Painel de conteúdo" aparece para essas pessoas. As rotas `/admin/tarefas`, `/admin/contatos` e `/admin/ecossistema` continuam só para `is_admin`.

**Aplicar** (depois das duas migrations do sistema novo), no SQL Editor:

1. `migrations/20261217000000_perm05_edicao_por_area.sql`
2. `auditoria/perm-05-confirmar.sql` (as 5 linhas devem mostrar `ok = true`)

Para desfazer: `reversao/20261217000000_perm05_edicao_por_area.sql` (tira só as regras novas; antes de reverter a `…000002`, reverta esta).

## Telas

| Rota | Quem usa |
|---|---|
| `/quadro` | Quem tem cargo. Link "Tarefas" na Área de Membros e no Painel Admin. |
| `/quadro/pessoas` | Admin, presidência e, na transição, admin do painel (`is_admin`). |
| `/admin` | `is_admin` (tudo) ou quem tem cargo de Marketing, Acadêmico ou Administrativo (só a sua área); admin e presidente (cargos) veem as três áreas e eixos. |

As regras que a tela usa para mostrar botões e explicar recusas estão em
`src/lib/permissoesTarefas.ts`. Elas repetem as do banco: **mudou uma função ou regra aqui,
mude lá também**. Quem decide continua sendo o banco. O acesso aos dados fica em `src/lib/quadro.ts`.
