-- Multitenant: instituições (tenants), vínculo de usuários e isolamento dos quizzes por tenant

CREATE TABLE public.tenants (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE public.tenant_members (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id)
);

CREATE INDEX tenant_members_user_id_idx ON public.tenant_members(user_id);

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members ENABLE ROW LEVEL SECURITY;

-- Verifica se o usuário logado pertence ao tenant (security definer evita recursão de RLS)
CREATE OR REPLACE FUNCTION public.is_tenant_member(_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = _tenant_id AND user_id = auth.uid()
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_tenant_member(UUID) FROM anon;

CREATE POLICY "Members can read their tenants" ON public.tenants
  FOR SELECT TO authenticated USING (public.is_tenant_member(id));

CREATE POLICY "Users can read their own memberships" ON public.tenant_members
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Tenant inicial: recebe os quizzes que já existem
INSERT INTO public.tenants (name, slug) VALUES ('Class One', 'classone');

ALTER TABLE public.quizzes
  ADD COLUMN tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE;

UPDATE public.quizzes
  SET tenant_id = (SELECT id FROM public.tenants WHERE slug = 'classone')
  WHERE tenant_id IS NULL;

ALTER TABLE public.quizzes ALTER COLUMN tenant_id SET NOT NULL;

CREATE INDEX quizzes_tenant_id_idx ON public.quizzes(tenant_id);

-- Quizzes deixam de ser públicos: só membros do tenant acessam
DROP POLICY IF EXISTS "Anyone can read quizzes" ON public.quizzes;
DROP POLICY IF EXISTS "Anyone can create quizzes" ON public.quizzes;
DROP POLICY IF EXISTS "Anyone can update quizzes" ON public.quizzes;
DROP POLICY IF EXISTS "Anyone can delete quizzes" ON public.quizzes;

CREATE POLICY "Members can read tenant quizzes" ON public.quizzes
  FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));

CREATE POLICY "Members can create tenant quizzes" ON public.quizzes
  FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id));

CREATE POLICY "Members can update tenant quizzes" ON public.quizzes
  FOR UPDATE TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id));

CREATE POLICY "Members can delete tenant quizzes" ON public.quizzes
  FOR DELETE TO authenticated USING (public.is_tenant_member(tenant_id));
