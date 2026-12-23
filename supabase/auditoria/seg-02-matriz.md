# SEG-02: matriz de acesso e riscos

Base: levantamento de 05/12/2026 (feito antes da correção urgente) + `seg-urgente.sql` aplicado.
**V** = visitante sem login, **M** = membro logado, **A** = admin. "próprio" = só o que é da pessoa.
A tabela mostra o estado **depois** das duas migrations; o "antes" está na lista de riscos.

| Tabela | Lê | Cria | Altera | Apaga |
|---|---|---|---|---|
| profiles | M, A (todos os perfis) | A | próprio (sem admin, cargo, vínculo, username); A | A |
| contatos | A | V, M, A (sem status/resposta) | A | ninguém |
| materiais | M (ativos); A | A | A | A |
| aulas | M (ativas); A | A | A | A |
| eixos, eventos, publicacoes, membros, calendario | V, M, A (só ativos) | A | A | A |
| processos_seletivos e as 7 `processo_seletivo_*` | V, M, A (só com "Exibir no site"; A vê tudo, SEG-03) | A | A | A |
| comunicados (e-mails) | A | A | A | A |
| tarefas (diretoria) | M, A (todas) | A | A | A |
| forum_posts, forum_comentarios | M (ativos); A | M (próprio) | próprio (sem destaque/contadores); A | próprio; A |
| forum_curtidas | M, A | próprio | ninguém | próprio |
| areas_interesse | M, A | ninguém | ninguém | ninguém |
| membros_interesses | M, A (todos) | próprio | ninguém | próprio |
| equipes, funcoes_equipe | M, A | A | A | A |
| membros_equipe, metricas_membros | próprio; A | A | A | A |
| tarefas_ecossistema | sua equipe ou atribuída; A | A | responsável (só status); A | A |
| entregas | próprio; A | próprio, em tarefa visível, sem avaliação | A | ninguém |
| chat_mensagens | sua equipe; A | sua equipe, em nome próprio; A | próprio; A só as próprias | ninguém |
| comunicados_ecossistema | destinatários; A | A | M só marca como lido; A | ninguém |

Storage: não há buckets. Tempo real: só `realtime.messages` está publicado (o chat por `postgres_changes` provavelmente não atualiza sozinho).

## Riscos encontrados

| Gravidade | Antes | Situação |
|---|---|---|
| Crítica | Usuário comum virava admin (`Users can update own profile`) | Corrigido (urgente) |
| Crítica | `materiais` sem RLS: visitante lia, alterava e apagava | Corrigido (urgente) |
| Crítica | Cadastro público ligado | Desligado no painel |
| Alta | Qualquer logado alterava qualquer comunicado do ecossistema | Migration 000001 |
| Média | Usuário alterava o próprio cargo, vínculo de diretoria e username | Migration 000001 |
| Média | Entrega podia nascer "aprovada" e em tarefa alheia | Migration 000001 |
| Média | Chat aceitava mensagem em nome de outra pessoa | Migration 000001 |
| Média | Responsável mudava qualquer campo da tarefa | Migration 000001 |
| Média | Autor fixava o próprio post e inflava contadores | Migration 000001 |
| Baixa | Contato podia ser enviado já como "respondido" | Migration 000001 |
| Baixa | Permissões de base totais para `anon`; funções definer sem `search_path` | Migration 000001 |

**Dados pessoais:** `contatos` (nome, e-mail, mensagem) e `comunicados` (lista de e-mails) só são lidos por admin.
`profiles` não tem e-mail e não é lido por visitante. `processo_seletivo_aprovados` (nome e instituição) é público.

## Pendente de decisão (não alterado)

1. ~~Processo seletivo oculto pode ser lido por qualquer pessoa.~~ Resolvido na SEG-03 (`20261206000000`).
2. Todo membro lê as tarefas da diretoria (`tarefas`).
3. Responsável por tarefa do ecossistema pode marcá-la como concluída ou cancelada, sem revisão.

## Fora do escopo (problemas que já existiam)

- ~~Contadores do fórum não sobem quando quem curte ou comenta não é o autor do post (função sem `security definer`).~~ Resolvido na SEG-04 (`20261224000000`).
- ~~Admin não consegue desativar eixos, eventos, publicacoes, membros e calendario.~~ Resolvido na SEG-03.
- ~~`autor_nome` e `autor_avatar` (fórum e chat) vêm do navegador e podem ser falsificados.~~ Resolvido na SEG-04, junto com datas, reativação de conteúdo moderado, entrega em tarefa alheia e Realtime do chat.
- Formulário de contato não tem limite de tamanho nem proteção contra spam.

## O que facilita PERM-01/02

- Trocar as verificações repetidas `exists(... is_admin = true)` por funções únicas (`is_admin`, depois `tem_nivel(...)`).
- Criar `profiles.nivel` (enum) e `profiles.area_id`, protegidos pelo gatilho `guarda_profiles`.
- Ligar `equipes.diretor_id` à regra de "diretor da área".
- Manter o esquema versionado em `supabase/migrations/` (hoje a maior parte só existe no banco).
