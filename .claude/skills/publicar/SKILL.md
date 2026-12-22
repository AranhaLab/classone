---
name: publicar
description: Publica o Class One em produção (classone.app.br) e confere o deploy. Use quando o usuário pedir para subir, publicar ou fazer deploy.
---
# Publicar
1. `npm run check` passou inteiro, e as migrações rodam num banco vazio.
2. Commit na branch de trabalho e push. O Coolify publica sozinho a cada push.
3. A API aplica as migrações ao subir. Migração que apaga ou transforma dados pede autorização antes.
4. Confira: `/health` responde, o `index-*.js` da página mudou para o do build novo, `/lab/runner.html` vem com `Content-Security-Policy`.
5. Diga ao usuário o que mudou, o que foi verificado e o que não foi.

Nunca digite senha em produção, leia dados reais de alunos sem necessidade nem rode a suíte de testes contra produção. A massa de testes lá só com pedido do usuário, no terminal do container: `node server/scripts/seed-demo.ts` (`--remove` apaga só ela).
