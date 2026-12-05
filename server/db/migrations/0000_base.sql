-- Base do banco do Class One (PostgreSQL puro).
-- Usuários e sessão ficam no schema "app". A API conecta como dono do banco e,
-- a cada requisição, troca para o papel app_user (logado) ou app_anon (visitante)
-- e grava o id do usuário em app.user_id. As políticas de RLS usam app.uid().

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_anon') THEN
    CREATE ROLE app_anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOLOGIN;
  END IF;
END
$$;

-- O dono do banco precisa poder assumir os papéis (já vale para superusuário).
DO $$
BEGIN
  EXECUTE format('GRANT app_anon, app_user TO %I', current_user);
EXCEPTION WHEN others THEN NULL;
END
$$;

CREATE SCHEMA IF NOT EXISTS app;

CREATE TABLE app.users (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  -- Professor entra com e-mail; aluno entra com RA (sem e-mail).
  email TEXT UNIQUE,
  ra TEXT UNIQUE,
  full_name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('teacher', 'student')),
  password_hash TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR ra IS NOT NULL)
);

-- Usuário da requisição atual (NULL para visitante).
CREATE OR REPLACE FUNCTION app.uid()
RETURNS UUID
LANGUAGE sql STABLE
AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid;
$$;

GRANT USAGE ON SCHEMA app, public TO app_anon, app_user;
GRANT EXECUTE ON FUNCTION app.uid() TO app_anon, app_user;
