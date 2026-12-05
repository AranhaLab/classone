-- Permissões dos papéis da API. As linhas visíveis continuam limitadas pelo RLS.

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;

-- Funções: ninguém executa por padrão; o usuário logado executa as do app,
-- o visitante só as de pré-visualização por código.
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_user;
REVOKE EXECUTE ON FUNCTION public._quiz_create_activity(public.quiz_sessions) FROM app_user;
GRANT EXECUTE ON FUNCTION public.get_class_by_code(TEXT) TO app_anon;
GRANT EXECUTE ON FUNCTION public.get_quiz_by_code(TEXT) TO app_anon;

-- A API lê o perfil do usuário logado; o hash da senha fica de fora.
GRANT SELECT (id, email, ra, full_name, account_type, created_at) ON app.users TO app_user;
