# TAR-07 — Avisar o responsável da tarefa por e-mail

> Nada disto foi publicado nem aplicado: o SQL e a função `send-email` só valem depois que o usuário aplicar/publicar (ordem abaixo).

## Como usar (no quadro, `/quadro`)

- **Cartão aberto → "Avisar por e-mail"** (rodapé do cartão): quem pode é admin, presidência e a **direção da área da tarefa**. Colaborador não vê o botão.
- **Repassar**: a caixa "Avisar a pessoa por e-mail" vem marcada; ao repassar, o aviso sai para a nova pessoa. Se o aviso falhar, a tarefa continua repassada e a tela avisa.
- **Nova tarefa** (criação direta, não pedido de aprovação): a caixa "Avisar quem receber por e-mail" vem marcada; sai um e-mail por cartão criado.
- O botão fica **desabilitado, com a explicação ao lado**, quando: a tarefa não tem responsável, está arquivada/concluída/pendente, o responsável é quem clica, a conta do responsável não tem e-mail válido, ou ele já foi avisado desta tarefa nos últimos **10 minutos** ("tente de novo em N min").
- O link do e-mail abre `/quadro?tarefa=ID`, que abre o cartão (precisa estar logado e ter acesso ao quadro).

## O e-mail

Modelo "tarefa atribuída" (`gerarEmailTarefa` em `supabase/functions/_shared/emailModelos.ts`): título da tarefa, quem atribuiu, prazo (ou "Sem prazo"), botão "Abrir a tarefa". Mesmo visual dos demais modelos; é transacional e **não está na lista de modelos do painel de comunicados** (não aparece lá e não aceita lista de destinatários). O rodapé é o padrão do LIDA (contato por e-mail; não há link de descadastro).

## Como é protegido (tudo no servidor)

1. O navegador manda só `{ "acao": "aviso_tarefa", "tarefa_id": "..." }`. **Destinatário nunca vem do cliente**: o banco devolve o e-mail da conta do responsável da tarefa.
2. A função `send-email` identifica quem chama pelo token e chama `reservar_aviso_tarefa(pessoa, tarefa)` (só o `service_role` executa). O banco confere cargo (admin, presidência ou direção **da área da tarefa**), estado da tarefa, e-mail válido e o limite de 10 min por tarefa+responsável (com a tarefa travada, dois cliques juntos não passam).
3. Reaproveita o MAIL-02: mesmo SMTP/segredos, **teto diário** (`EMAIL_TETO_DIARIO`, conta o aviso) e registro em `envios_email` (modelo `tarefa_atribuida`, sem conteúdo). Os demais fluxos (comunicados em massa, teste) não mudam e continuam exigindo admin/presidente.
4. Se o e-mail não sai, a reserva é desfeita (não trava os 10 minutos). Se sai, fica no **histórico da tarefa**: `acao = 'avisar_email'`, quem avisou e quando ("X avisou Y por e-mail").

## Ordem para colocar no ar

1. SQL: `supabase/migrations/20261227000001_tar07_aviso_email.sql` (depois de TAR-02 e MAIL-02) e `supabase/auditoria/tar-07-confirmar.sql` (4 linhas `ok = true`).
2. Publicar a função `send-email` (nova ação; sem segredos novos).
3. Publicar o site.
Sem o passo 1 ou 2 o botão fica indisponível/erra com mensagem; nada mais quebra. Desfazer: `supabase/reversao/20261227000001_tar07_aviso_email.sql`.
