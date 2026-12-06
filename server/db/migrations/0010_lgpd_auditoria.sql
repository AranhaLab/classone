-- LGPD: aceite dos termos, tipo de instituição e trilha de auditoria.

-- Aceite dos Termos de Uso e da Política de Privacidade (versão aceita e quando).
ALTER TABLE app.users ADD COLUMN IF NOT EXISTS terms_version TEXT;
ALTER TABLE app.users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE app.users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE;
GRANT SELECT (terms_version, terms_accepted_at, updated_at) ON app.users TO app_user;

-- Tipo da instituição (faculdade, escola, colégio...).
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'faculdade'
  CHECK (kind IN ('faculdade', 'universidade', 'escola', 'colegio', 'curso', 'outro'));

-- Auditoria: quem fez o quê com os dados de quem. Só a API grava (como dono do banco).
CREATE TABLE IF NOT EXISTS public.audit_log (
  id BIGSERIAL PRIMARY KEY,
  at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  actor_id UUID REFERENCES app.users(id) ON DELETE SET NULL,
  actor_name TEXT,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  target_user_id UUID REFERENCES app.users(id) ON DELETE SET NULL,
  target_name TEXT,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip TEXT
);
CREATE INDEX IF NOT EXISTS audit_log_tenant_idx ON public.audit_log(tenant_id, at DESC);
CREATE INDEX IF NOT EXISTS audit_log_target_idx ON public.audit_log(target_user_id, at DESC);

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Members read tenant audit" ON public.audit_log;
CREATE POLICY "Members read tenant audit" ON public.audit_log
  FOR SELECT TO app_user USING (
    target_user_id = app.uid() OR actor_id = app.uid()
    OR (tenant_id IS NOT NULL AND public.is_tenant_member(tenant_id))
  );
GRANT SELECT ON public.audit_log TO app_user;
