-- Camadas: instituição (ensino superior ou escola), cargos, carga horária e quadro de horários.

-- Tipo da instituição: professor avulso ganha uma "instituição" própria do tipo independente.
ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_kind_check;
ALTER TABLE public.tenants ADD CONSTRAINT tenants_kind_check
  CHECK (kind IN ('faculdade', 'universidade', 'escola', 'colegio', 'curso', 'outro', 'independente'));
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES app.users(id) ON DELETE SET NULL;

-- Cargos. owner = super admin da instituição (quem criou); admin = gestor geral;
-- diretor, vice_diretor e pedagogo (escola); coordenador e secretaria (ambas); monitor (presença); member = professor.
ALTER TABLE public.tenant_members DROP CONSTRAINT IF EXISTS tenant_members_role_check;
ALTER TABLE public.tenant_members ADD CONSTRAINT tenant_members_role_check
  CHECK (role IN ('owner', 'admin', 'diretor', 'vice_diretor', 'coordenador', 'pedagogo', 'secretaria', 'monitor', 'member'));
-- Carga horária contratada (horas por semana) e se a pessoa também dá aula.
ALTER TABLE public.tenant_members ADD COLUMN IF NOT EXISTS weekly_hours NUMERIC(5,2);
ALTER TABLE public.tenant_members ADD COLUMN IF NOT EXISTS teaches BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.tenant_members ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Gestor da plataforma (dono do Class One): vê todas as instituições.
ALTER TABLE app.users ADD COLUMN IF NOT EXISTS platform_admin BOOLEAN NOT NULL DEFAULT false;

-- Turma: professor responsável, curso (superior) ou série/ano (escola) e turno.
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS teacher_id UUID REFERENCES app.users(id) ON DELETE SET NULL;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS segment TEXT;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS shift TEXT CHECK (shift IN ('manha', 'tarde', 'noite', 'integral'));
UPDATE public.classes SET teacher_id = created_by WHERE teacher_id IS NULL;

-- Quadro de horários (grade horária): aulas semanais por turma e professor.
CREATE TABLE IF NOT EXISTS public.schedule_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  class_id UUID REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id UUID REFERENCES app.users(id) ON DELETE SET NULL,
  weekday INT NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  starts_at TIME NOT NULL,
  ends_at TIME NOT NULL,
  room TEXT,
  label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS schedule_slots_tenant_idx ON public.schedule_slots(tenant_id, weekday);
CREATE INDEX IF NOT EXISTS schedule_slots_teacher_idx ON public.schedule_slots(teacher_id);

ALTER TABLE public.schedule_slots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Members read schedule" ON public.schedule_slots;
CREATE POLICY "Members read schedule" ON public.schedule_slots FOR SELECT TO app_user
  USING (public.is_tenant_member(tenant_id));
-- Escrita só pela API (depois de checar o cargo).
GRANT SELECT ON public.schedule_slots TO app_user;
