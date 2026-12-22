---
name: banco-migracao
description: Cria ou altera tabelas, políticas RLS e funções PostgreSQL do Class One. Use para qualquer mudança em server/db/migrations.
---
# Migração

- Arquivo novo `server/db/migrations/NNNN_nome.sql`, com o próximo número. Nunca edite uma migração já publicada: a API só aplica as pendentes, em ordem, ao subir.
- Tabela nova: `ENABLE ROW LEVEL SECURITY`, `GRANT` para `app_user` e uma política por ação. Tabela usada só pela API não recebe `GRANT`.
- Função nova: `SECURITY DEFINER SET search_path = public` quando precisa ignorar o RLS, com checagem de `app.uid()` no começo; `REVOKE ALL ... FROM PUBLIC` e `GRANT EXECUTE ... TO app_user`. Para o front chamar, inclua em `RPCS` (`server/src/routes.ts`).
- Erros: `RAISE EXCEPTION 'codigo_curto'` e a tradução em `friendlyError` ou `institutionError`.
- Acesso a turma: `is_class_teacher`, `is_class_student`, `is_activity_teacher`, `user_manages_class`. Não crie regra paralela.
- Dados existentes: coluna nova com `DEFAULT` ou preenchimento na mesma migração. `DROP` e `DELETE` em massa só com autorização do usuário.
- O gabarito (`correct_index`, `lab.solution`, `lab.expected`) nunca chega ao aluno antes da hora: confira `get_student_activity`.

Verifique duas vezes: no banco local já com dados e num banco vazio (todas as migrações desde a 0000).
