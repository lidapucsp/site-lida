# Modelos de e-mail do LIDA (MAIL-01)

Texto-base dos e-mails institucionais do **Laboratório de Inteligência Artificial Aplicada no Direito (LIDA, PUC-SP)**. Este documento é só o desenho dos modelos: nada aqui é enviado, e o código do site e das funções não foi alterado. O disparo pelo site é o MAIL-02.

**Como ler**
- `{{campo}}` é um campo variável. Os campos marcados com **(Adm)** são preenchidos pelo Administrativo a cada envio; os demais são automáticos (nome do destinatário, links do site) ou fixos.
- Campos automáticos comuns a todos os modelos: `{{nome}}` (primeiro nome do destinatário), `{{url_site}}`, `{{email_contato}}`, `{{url_linkedin_lida}}`, `{{assinatura}}` e `{{cargo_remetente}}` (quem envia; ver "Quem envia" em cada modelo).
- Tom: institucional, claro, formal sem rigidez. Tratamento por "você", frases curtas, uma ação principal por e-mail (um botão).
- Todos os exemplos usam dados fictícios. Nenhum dado pessoal real consta neste documento.
- Previsão visual: `previa-aula.html` e `previa-comunicado.html` (mesma pasta) mostram o layout dos dois primeiros modelos. Os demais reaproveitam o mesmo esqueleto (cabeçalho, bloco de informações, botão, assinatura, rodapé), trocando só o texto.

---

## 1. Aviso da aula da semana

- **Assunto sugerido:** `LIDA · Aula {{data_aula}}: {{tema_aula}}`
- **Quando usar:** semanalmente, de 3 a 5 dias antes da aula.
- **Quem envia:** Coordenação (Felipe ou Elisa).
- **Campos (Adm):** `{{data_aula}}`, `{{horario_aula}}`, `{{tema_aula}}`, `{{palestrante}}`, `{{linkedin_palestrante}}` (opcional), `{{formato}}` (Online ou Presencial), `{{local_ou_plataforma}}` (sala/prédio ou plataforma), `{{link_aula}}` (botão "Entrar na aula"; no presencial, link do mapa ou da confirmação).

> Olá, {{nome}}!
>
> Nesta semana, o LIDA recebe **{{palestrante}}** para conversar sobre **{{tema_aula}}**. A participação é aberta a todos os membros — esperamos você!
>
> **Data:** {{data_aula}} · **Horário:** {{horario_aula}}
> **Formato:** {{formato}} — {{local_ou_plataforma}}
> **Palestrante:** {{palestrante}} ([LinkedIn]({{linkedin_palestrante}}))
>
> [ Entrar na aula ]({{link_aula}})
>
> Após a aula, enviaremos os materiais por e-mail e na Área de Membros do site.
>
> Atenciosamente,
> {{assinatura}} · {{cargo_remetente}} · LIDA PUC-SP

## 2. Convite de evento ou oficina

- **Assunto sugerido:** `Convite · {{nome_evento}} — {{data_evento}}`
- **Quando usar:** ao abrir a divulgação de um evento, oficina ou workshop; reenviar uma vez, até 7 dias antes, se houver vagas.
- **Quem envia:** Coordenação ou Comunicação.
- **Campos (Adm):** `{{nome_evento}}`, `{{data_evento}}`, `{{horario_evento}}`, `{{local_evento}}`, `{{formato}}`, `{{descricao_evento}}` (2 a 3 linhas), `{{publico}}` (ex.: membros e convidados), `{{vagas}}` (opcional), `{{prazo_inscricao}}`, `{{link_inscricao}}`.

> Olá, {{nome}}!
>
> O LIDA convida você para **{{nome_evento}}**.
>
> {{descricao_evento}}
>
> **Data:** {{data_evento}} · **Horário:** {{horario_evento}}
> **Local/formato:** {{local_evento}} ({{formato}})
> **Público:** {{publico}} · **Vagas:** {{vagas}}
>
> As inscrições vão até **{{prazo_inscricao}}**.
>
> [ Quero me inscrever ]({{link_inscricao}})
>
> Será um prazer receber você.
>
> Atenciosamente,
> {{assinatura}} · {{cargo_remetente}} · LIDA PUC-SP

## 3. Lembrete (véspera e no dia)

Um mesmo modelo, com duas variações de abertura. Vale para aula ou evento.

- **Assunto sugerido:**
  - Véspera: `Lembrete · amanhã, {{tema_ou_evento}}`
  - No dia: `Hoje · {{tema_ou_evento}} às {{horario}}`
- **Quando usar:** véspera (final da tarde) e no dia (manhã). Enviar só aos inscritos ou membros ativos, para não gerar ruído.
- **Quem envia:** a mesma pessoa que enviou o aviso original.
- **Campos (Adm):** `{{momento}}` ("amanhã" ou "hoje"), `{{tema_ou_evento}}`, `{{horario}}`, `{{formato}}`, `{{local_ou_plataforma}}`, `{{link_aula_ou_evento}}`.

> Olá, {{nome}}!
>
> Um lembrete rápido: **{{momento}}** acontece **{{tema_ou_evento}}**, às **{{horario}}** ({{formato}} — {{local_ou_plataforma}}).
>
> [ Acessar ]({{link_aula_ou_evento}})
>
> *(Só na versão "no dia":)* Recomendamos entrar com 10 minutos de antecedência.
>
> Até já!
> {{assinatura}} · LIDA PUC-SP

## 4. Confirmação de inscrição

- **Assunto sugerido:** `Inscrição confirmada · {{nome_evento}}`
- **Quando usar:** logo após a pessoa se inscrever em evento, oficina ou processo seletivo. É o único modelo que pode sair automaticamente (1 destinatário por vez).
- **Quem envia:** automático, em nome da Coordenação.
- **Campos (Adm):** `{{nome_evento}}`, `{{data_evento}}`, `{{horario_evento}}`, `{{local_evento}}`, `{{instrucoes}}` (opcional: o que levar, como acessar), `{{link_detalhes}}`.

> Olá, {{nome}}!
>
> Recebemos a sua inscrição em **{{nome_evento}}** e ela está **confirmada**.
>
> **Data:** {{data_evento}} · **Horário:** {{horario_evento}} · **Local:** {{local_evento}}
>
> {{instrucoes}}
>
> [ Ver detalhes ]({{link_detalhes}})
>
> Se não puder comparecer, avise-nos respondendo este e-mail, para liberarmos a vaga.
>
> Atenciosamente,
> Equipe LIDA PUC-SP

## 5. Resultado do processo seletivo

Dois textos, um para cada resultado. Sempre envio individual (nunca em lote com todos os endereços visíveis), e somente após aprovação da Diretoria.

### 5a. Aprovado

- **Assunto sugerido:** `LIDA · Resultado do processo seletivo {{edicao}}: bem-vindo(a)!`
- **Quem envia:** Coordenação, com cópia à Diretoria.
- **Campos (Adm):** `{{edicao}}`, `{{eixo_ou_area}}` (se houver), `{{data_primeira_reuniao}}`, `{{horario_primeira_reuniao}}`, `{{local_ou_plataforma}}`, `{{prazo_confirmacao}}`, `{{link_boas_vindas}}` (grupo/cadastro na Área de Membros).

> Olá, {{nome}}!
>
> É com alegria que informamos: você foi **aprovado(a)** no processo seletivo {{edicao}} do LIDA. Parabéns e seja bem-vindo(a)!
>
> Os próximos passos são:
> 1. Confirmar sua participação até **{{prazo_confirmacao}}**;
> 2. Acessar sua conta na Área de Membros;
> 3. Participar da primeira reunião, em **{{data_primeira_reuniao}}, às {{horario_primeira_reuniao}}** ({{local_ou_plataforma}}).
>
> [ Confirmar participação ]({{link_boas_vindas}})
>
> Estamos ansiosos para trabalhar com você.
>
> Atenciosamente,
> {{assinatura}} · {{cargo_remetente}} · LIDA PUC-SP

### 5b. Não aprovado

- **Assunto sugerido:** `LIDA · Resultado do processo seletivo {{edicao}}`
- **Quem envia:** Coordenação.
- **Campos (Adm):** `{{edicao}}`, `{{proxima_oportunidade}}` (opcional: previsão da próxima turma), `{{link_eventos}}`.

> Olá, {{nome}}!
>
> Agradecemos o seu interesse e o empenho ao longo do processo seletivo {{edicao}} do LIDA. Nesta edição, não foi possível aprovar a sua candidatura, pois o número de vagas é limitado.
>
> Esperamos que você continue conosco: nossos eventos e conteúdos abertos seguem disponíveis para todos. {{proxima_oportunidade}}
>
> [ Conhecer os próximos eventos ]({{link_eventos}})
>
> Obrigado por ter participado.
>
> Atenciosamente,
> {{assinatura}} · {{cargo_remetente}} · LIDA PUC-SP

## 6. Envio de materiais da aula

- **Assunto sugerido:** `Materiais · Aula {{data_aula}}: {{tema_aula}}`
- **Quando usar:** até 48 horas depois da aula.
- **Quem envia:** Coordenação (Felipe ou Elisa).
- **Campos (Adm):** `{{data_aula}}`, `{{tema_aula}}`, `{{palestrante}}`, `{{link_gravacao}}` (opcional), `{{link_slides}}`, `{{lista_leituras}}` (itens com link), `{{link_area_membros}}`, `{{proxima_aula}}` (opcional: data e tema).

> Olá, {{nome}}!
>
> Obrigado por participar da aula **{{tema_aula}}**, com {{palestrante}}. Seguem os materiais:
>
> - Gravação: {{link_gravacao}}
> - Slides: {{link_slides}}
> - Leituras indicadas: {{lista_leituras}}
>
> Tudo também fica disponível na [Área de Membros]({{link_area_membros}}).
>
> Na próxima semana: {{proxima_aula}}.
>
> Atenciosamente,
> {{assinatura}} · {{cargo_remetente}} · LIDA PUC-SP

## 7. Comunicado geral

- **Assunto sugerido:** `LIDA · {{titulo}}`
- **Quando usar:** avisos que não cabem nos demais modelos (mudança de data, recesso, abertura de vagas, pesquisa).
- **Quem envia:** Coordenação, Diretoria ou Comunicação, conforme o assunto.
- **Campos (Adm):** `{{titulo}}`, `{{paragrafo_1}}`, `{{paragrafo_2}}` (opcional), `{{destaque}}` (opcional: data/prazo em evidência), `{{texto_botao}}` e `{{link_botao}}` (opcionais).

> Olá, {{nome}}!
>
> {{paragrafo_1}}
>
> {{paragrafo_2}}
>
> **{{destaque}}**
>
> [ {{texto_botao}} ]({{link_botao}})
>
> Atenciosamente,
> {{assinatura}} · {{cargo_remetente}} · LIDA PUC-SP

---

## Para o MAIL-02 decidir

Hoje `supabase/functions/send-email/index.ts` exige um admin autenticado, recebe só `assunto` e `mensagem` (texto puro, escapado com `escapeHtml` e envolto em um HTML fixo), e envia para **todos os usuários cadastrados no Supabase Auth** (não há filtro nem lista escolhida). O envio é **um a um**, em laço sequencial, por SMTP do Gmail (`smtp.gmail.com:465`, conta `GMAIL_EMAIL`), com cada pessoa no campo `to` (ninguém vê os endereços dos outros e uma falha não derruba as demais). Ao final, grava em `comunicados` o assunto, a mensagem, os destinatários e o status (`enviado`, `parcial` ou `falha`). Não há tratamento de limite, pausa entre mensagens, nova tentativa, personalização por destinatário (`{{nome}}`), anexos, nem modelos. O MAIL-02 precisa decidir: **(1) envio um a um versus em lote** — um a um é o certo para personalizar `{{nome}}` e esconder endereços, mas o laço sequencial pode estourar o tempo da edge function com muitos destinatários, sugerindo fatiar em blocos com pausa ou usar fila; **(2) limite do Gmail** — conta Gmail comum costuma permitir cerca de 500 destinatários por dia e Google Workspace cerca de 2.000 (valores de referência que devem ser conferidos no Google antes de decidir; o envio por SMTP também sofre com bloqueios por volume), então é preciso contar destinatários antes de enviar, avisar quando passar do limite e avaliar um serviço transacional (Resend, SendGrid, Amazon SES) com domínio próprio, que também melhora a entrega e evita spam; **(3) quem recebe** — hoje é "todo mundo com conta", e falta definir segmentos (membros ativos, diretoria, inscritos em um evento, aprovados/não aprovados do processo seletivo, lista avulsa colada pelo Administrativo), exclusão de quem pediu para não receber (descadastro, exigência da LGPD para comunicações não essenciais) e pré-visualização com envio de teste para o próprio remetente antes do disparo. Também decidir: **quem pode enviar cada modelo** (hoje só `requireAdmin`; os modelos citam Coordenação, Diretoria e Comunicação), **remetente e Reply-To** (hoje "LIDA PUC-SP" com o e-mail da conta; respostas devem ir para a Coordenação), **onde ficam os modelos** (código da função ou tabela editável pelo Administrativo), **hospedagem da logo** (URL pública estável, ex.: `{{url_site}}/LIDA-logo-branco.PNG`) e **versão em texto puro** de cada e-mail.

## O que depende de aprovação da Comunicação

- Redação final de cada modelo (tom, assuntos, assinaturas) e a escolha entre "você" e outra forma de tratamento.
- Texto do rodapé (por que a pessoa recebe o e-mail) e canais exibidos (site, Instagram, LinkedIn); o endereço `{{url_linkedin_lida}}` e o e-mail de contato precisam ser informados.
- Uso do cabeçalho escuro com a logo branca e a faixa dourada, seguindo o site atual (o Manual da Marca está desatualizado em relação ao site; vale o site).
- Texto de "não aprovado" e fluxo de aprovação da Diretoria antes de enviar resultados.
- Nome por extenso adotado: Laboratório de Inteligência Artificial Aplicada no Direito.

## Observações sobre as prévias HTML

- Estrutura de tabelas, CSS inline, largura de 600 px (100% no celular), botão com versão VML para o Outlook desktop.
- Modo escuro: cores do cabeçalho e do rodapé já são escuras; o corpo troca para azul-marinho escuro via `prefers-color-scheme` (Apple Mail, Outlook.com e parte do Gmail). Clientes que invertem as cores sozinhos podem variar; testar antes do primeiro envio real (Gmail web e app, Outlook, Apple Mail).
- Fontes: Space Grotesk e Plus Jakarta Sans são as do site, mas a maioria dos clientes de e-mail não carrega fontes da web, então o fallback (Segoe UI/Arial) será o mais visto. Isso é esperado.
- Nas prévias, a logo aponta para `../../public/LIDA-logo-branco.PNG`. No envio real, deve ser uma URL pública.
- Não foi testado em clientes reais de e-mail; apenas conferido o layout em navegador.
