# Pendências de lint (CHORE-01)

Estado após a limpeza: 110 problemas. Nada aqui muda comportamento por si só, mas os arquivos são editados por várias sessões; por isso a correção fica para um momento sem conflito.

## Resumo por regra

| Regra | Qtde |
|---|---|
| @typescript-eslint/no-explicit-any | 78 |
| react-hooks/exhaustive-deps | 17 |
| react-refresh/only-export-components | 8 |
| @typescript-eslint/ban-ts-comment | 3 |
| @typescript-eslint/no-empty-object-type | 2 |
| no-constant-condition | 1 |
| @typescript-eslint/no-require-imports | 1 |

## Sugestões por regra

- **no-explicit-any**: trocar por o tipo da tabela (`Database['public']['Tables'][...]['Row']`), `unknown` + checagem, ou `Record<string, unknown>` em payloads. Em `catch (e: any)` usar `catch (e)` e `e instanceof Error ? e.message : String(e)`.
- **react-hooks/exhaustive-deps**: envolver o `fetchX` em `useCallback` e incluí-lo nas dependências (ou mover a função para dentro do efeito). Cuidado com laços de refetch.
- **react-refresh/only-export-components**: arquivos de `ui/` (shadcn, gerados) e `usePodeApagar.tsx`; só afeta o hot reload. Ignorar nos de `ui/`; mover helpers para outro arquivo no hook.
- **ban-ts-comment** (`useTarefas.ts`): trocar `@ts-ignore` por tipagem correta; `@ts-expect-error` só se o erro existir de fato (verificar com `tsc`).
- **no-empty-object-type** (`ui/command.tsx`, `ui/textarea.tsx`): gerados pelo shadcn; trocar a `interface` vazia por `type X = ...`.
- **no-constant-condition** (`GerenciarTarefas.tsx`): o `true ?` no JSX é um filtro desligado de propósito (comentário `atribuido_para == membro_id`); decidir com o Eduardo se o filtro volta.
- **no-require-imports** (`tailwind.config.ts`): `require("tailwindcss-animate")` trocar por `import`; testar o build do Tailwind depois.

## Lista completa

| Arquivo | Linha | Regra | Nível |
|---|---|---|---|
| src/components/admin/AdminCalendario.tsx | 251 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminEventos.tsx | 279 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminEventos.tsx | 299 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminInteresses.tsx | 42 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminInteresses.tsx | 68 | react-hooks/exhaustive-deps | aviso |
| src/components/admin/AdminMateriais.tsx | 44 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminMateriais.tsx | 51 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminMateriais.tsx | 206 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminMateriais.tsx | 239 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminMateriais.tsx | 243 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminMateriais.tsx | 256 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminMateriais.tsx | 356 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminMembros.tsx | 214 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminParticipantes.tsx | 56 | react-hooks/exhaustive-deps | aviso |
| src/components/admin/AdminParticipantes.tsx | 316 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminParticipantes.tsx | 371 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminParticipantes.tsx | 422 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 37 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 76 | react-hooks/exhaustive-deps | aviso |
| src/components/admin/AdminProcessoSeletivo.tsx | 94 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 137 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 145 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 191 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 194 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 213 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 216 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 240 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 592 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 595 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 649 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 673 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 676 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 735 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 760 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 763 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 826 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 851 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 854 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 908 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 932 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 935 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 994 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 1019 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 1022 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 1081 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 1106 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 1109 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminProcessoSeletivo.tsx | 1168 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminPublicacoes.tsx | 223 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminReunioes.tsx | 44 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminReunioes.tsx | 51 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminReunioes.tsx | 204 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminReunioes.tsx | 238 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminReunioes.tsx | 242 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminReunioes.tsx | 255 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminReunioes.tsx | 354 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/AdminUsuarios.tsx | 22 | react-hooks/exhaustive-deps | aviso |
| src/components/admin/ecossistema/AdminComunicadosEcossistema.tsx | 120 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/ecossistema/AdminEquipes.tsx | 19 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/ecossistema/AdminMembrosEcossistema.tsx | 42 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/ecossistema/AdminTarefasEcossistema.tsx | 74 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/ecossistema/AdminTarefasEcossistema.tsx | 120 | @typescript-eslint/no-explicit-any | erro |
| src/components/admin/ecossistema/AdminTarefasEcossistema.tsx | 335 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/EcossistemaSection.tsx | 88 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/EcossistemaSection.tsx | 89 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/EcossistemaSection.tsx | 95 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/ForumSection.tsx | 31 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/ForumSection.tsx | 371 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/InteressesSection.tsx | 22 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/InteressesSection.tsx | 42 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/InteressesSection.tsx | 214 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/MateriaisSection.tsx | 17 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/PerfilSection.tsx | 85 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/PerfilSection.tsx | 113 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/PerfilSection.tsx | 146 | @typescript-eslint/no-explicit-any | erro |
| src/components/membros/ReunioesSection.tsx | 17 | @typescript-eslint/no-explicit-any | erro |
| src/components/ui/badge.tsx | 29 | react-refresh/only-export-components | aviso |
| src/components/ui/button.tsx | 50 | react-refresh/only-export-components | aviso |
| src/components/ui/command.tsx | 24 | @typescript-eslint/no-empty-object-type | erro |
| src/components/ui/form.tsx | 129 | react-refresh/only-export-components | aviso |
| src/components/ui/navigation-menu.tsx | 111 | react-refresh/only-export-components | aviso |
| src/components/ui/sidebar.tsx | 636 | react-refresh/only-export-components | aviso |
| src/components/ui/sonner.tsx | 27 | react-refresh/only-export-components | aviso |
| src/components/ui/textarea.tsx | 5 | @typescript-eslint/no-empty-object-type | erro |
| src/components/ui/toggle.tsx | 37 | react-refresh/only-export-components | aviso |
| src/hooks/useCalendario.ts | 36 | @typescript-eslint/no-explicit-any | erro |
| src/hooks/useCalendario.ts | 46 | react-hooks/exhaustive-deps | aviso |
| src/hooks/useChatEcossistema.ts | 51 | react-hooks/exhaustive-deps | aviso |
| src/hooks/useEquipes.ts | 109 | react-hooks/exhaustive-deps | aviso |
| src/hooks/useEquipes.ts | 222 | react-hooks/exhaustive-deps | aviso |
| src/hooks/useForum.ts | 21 | react-hooks/exhaustive-deps | aviso |
| src/hooks/useForum.ts | 69 | react-hooks/exhaustive-deps | aviso |
| src/hooks/useInteresses.ts | 138 | react-hooks/exhaustive-deps | aviso |
| src/hooks/useMateriais.ts | 19 | react-hooks/exhaustive-deps | aviso |
| src/hooks/usePodeApagar.tsx | 14 | react-refresh/only-export-components | aviso |
| src/hooks/useProfiles.ts | 25 | @typescript-eslint/no-explicit-any | erro |
| src/hooks/useReunioes.ts | 19 | react-hooks/exhaustive-deps | aviso |
| src/hooks/useTarefas.ts | 33 | react-hooks/exhaustive-deps | aviso |
| src/hooks/useTarefas.ts | 40 | @typescript-eslint/ban-ts-comment | erro |
| src/hooks/useTarefas.ts | 120 | @typescript-eslint/ban-ts-comment | erro |
| src/hooks/useTarefas.ts | 138 | @typescript-eslint/ban-ts-comment | erro |
| src/hooks/useTarefasEcossistema.ts | 62 | react-hooks/exhaustive-deps | aviso |
| src/hooks/useTarefasEcossistema.ts | 142 | @typescript-eslint/no-explicit-any | erro |
| src/hooks/useTarefasEcossistema.ts | 200 | react-hooks/exhaustive-deps | aviso |
| src/pages/Contato.tsx | 48 | @typescript-eslint/no-explicit-any | erro |
| src/pages/GerenciarContatos.tsx | 48 | react-hooks/exhaustive-deps | aviso |
| src/pages/GerenciarTarefas.tsx | 192 | @typescript-eslint/no-explicit-any | erro |
| src/pages/GerenciarTarefas.tsx | 218 | no-constant-condition | erro |
| supabase/functions/manage-users/index.ts | 134 | @typescript-eslint/no-explicit-any | erro |
| tailwind.config.ts | 99 | @typescript-eslint/no-require-imports | erro |
