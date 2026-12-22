---
name: testes-playwright
description: Escreve e roda os testes do Class One, unitários (Vitest) e de ponta a ponta (Playwright) por perfil de usuário. Use ao criar funcionalidade, corrigir bug ou investigar teste falhando.
---
# Testes

| Comando | O que faz |
|---|---|
| `npm test` | Vitest: funções puras em `src/test` |
| `npm run e2e` | build de produção na porta 3100 e Playwright |
| `npm run e2e -- prova --project=chromium` | só um arquivo |
| `npm run e2e:ui` | modo visual |
| `npm run seed:demo` | refaz a massa de testes no banco do `.env` |

Precisa do Postgres local (`CLAUDE.md`, "Como testar localmente") e, na primeira vez, `npx playwright install chromium firefox webkit`. A suíte refaz a massa de testes e se recusa a rodar fora de localhost. Não rode duas suítes ao mesmo tempo: o banco é o mesmo.

Com o servidor da porta 3100 já de pé, `E2E_REUSE=1` pula o build. Reinicie esse servidor depois de um build novo, porque ele guarda o `index.html`.

## Boas práticas
- Sessão por perfil: `auth.setup.ts` salva `playwright/.auth/<perfil>.json`. Use `openAs(browser, 'professor', '/turmas')`. Perfil novo: `ROLES` em `e2e/support.ts` e a conta em `seed-demo.ts`.
- Localize por papel e nome (`getByRole`, `getByLabel`), nunca por classe CSS. Se não dá para localizar assim, falta acessibilidade na tela: corrija a tela.
- Asserções que esperam (`await expect(locator)...`). Nada de `waitForTimeout`.
- Teste o que o usuário vê e também o que ele não pode ver ou fazer.
- Cenário com dois perfis (professor libera, aluno volta): dois contextos no mesmo teste. Testes que dependem de ordem usam `mode: 'serial'`.
- Laboratório roda também em Firefox e WebKit. Tela nova principal entra em `mobile.spec.ts`.
- Falhou? Abra o trace (`npx playwright show-trace ...`) e ache a causa. Não aumente o tempo limite nem pule o teste para ficar verde.
