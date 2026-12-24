# Auditoria npm (CHORE-01)

Rodado `npm audit` e depois `npm audit fix` **sem `--force`**. Resultado: 34 → 11 vulnerabilidades (1 baixa e 16 moderadas, 13 altas e 4 críticas antes; 5 moderadas, 4 altas e 2 críticas depois). Só o `package-lock.json` mudou, versões do `package.json` intactas. Build e testes (237) passaram depois do fix.

## O que restou e por quê

Todas só têm correção com upgrade **major** (`--force`), que foi vetado nesta tarefa:

| Pacote | Gravidade | Tipo | Correção exige | Observação |
|---|---|---|---|---|
| vitest (+ tinypool, @vitest/mocker) | crítica | dev | vitest 5.x | só ferramenta de teste, não vai para o site publicado |
| exceljs (+ unzipper, uuid) | alta/moderada | direto | exceljs 1.7.0 (a sugestão do npm é um *downgrade*) | ver onde é usado antes de mexer; planilhas de entrada precisam ser confiáveis |
| react-router / react-router-dom | alta/moderada | direto | react-router-dom 7.x | upgrade grande (v6 → v7); planejar à parte |
| zod | alta | direto | zod 4.x | major; `@hookform/resolvers` precisa ser compatível |
| @tailwindcss/typography (+ postcss-selector-parser) | moderada | dev | 0.5.4 (a sugestão é *downgrade*) | só tempo de build |

Recomendação: tratar react-router-dom 7, zod 4 e vitest 5 como tarefas próprias, com teste manual; avaliar a necessidade do `exceljs`.
