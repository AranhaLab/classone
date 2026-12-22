---
name: desenvolver
description: Fluxo padrão para qualquer mudança de código no Class One (tela, API, regra de negócio, correção de bug). Use sempre que for implementar algo neste projeto.
---
# Fluxo de desenvolvimento

1. **Entender.** Leia a seção do assunto em `CLAUDE.md` e os arquivos envolvidos. Diga quais perfis a mudança afeta: gestor da plataforma, cada cargo da instituição, professor, professor avulso, aluno.
2. **Documentação.** Vai usar API de biblioteca? Siga a skill `context7`.
3. **Implementar.**
   - Front: reaproveite `src/components/ui`, `src/lib/*Service.ts` e `src/lib/institution.ts`. Chamadas só por `src/lib/api.ts`. Textos em português simples, sem travessão. Card é `bg-card` (chumbo); cabeçalho e menu, `surface-dark`.
   - API: Hono em `server/src/routes.ts`. Use `withUser` (RLS vale). `asOwner`/`ownerTx` ignoram o RLS: só com `requireRole`, `user_manages_class` ou verificação equivalente antes. Só sintaxe que o Node remove (sem `enum`), imports com `.ts`.
   - Banco: skill `banco-migracao`.
   - Laboratório, prova ou impressão: skill `laboratorio-prova`.
   - Permissão na tela é conforto; a regra de verdade fica no RLS ou na rota.
4. **Testar.** Skill `testes-playwright`. Mudança de comportamento leva teste; correção de bug começa por um teste que falha.
5. **Conferir.** `npm run check` (tipos, unitários e ponta a ponta) passa inteiro. Olhe a tela em desktop e celular.
6. **Revisar.** Peça ao agente `code-reviewer`; se mexeu em login, permissão, RLS, upload ou execução de código, também ao `security-reviewer`.
7. **Registrar.** Atualize `CLAUDE.md` (rotas, regras, migrações) e a massa de testes se surgiu um cenário novo.

Diga o que foi verificado e o que não foi. Nunca afirme que um teste passou sem ter rodado.
