-- Lista de chamada: RA do aluno na matrícula da turma e registro opcional de presença
-- Depende de 20261205130000_turmas_atividades.sql

-- ============ RA na matrícula ============
ALTER TABLE public.class_students
  ADD COLUMN ra TEXT;

-- Um RA não se repete dentro da mesma turma
CREATE UNIQUE INDEX class_students_class_ra_key
  ON public.class_students (class_id, upper(ra))
  WHERE ra IS NOT NULL;

-- Professor pode corrigir nome e RA dos alunos da turma
CREATE POLICY "Teachers update class students" ON public.class_students
  FOR UPDATE TO authenticated
  USING (public.is_class_teacher(class_id))
  WITH CHECK (public.is_class_teacher(class_id));

-- Entrada na turma passa a receber o RA (nome completo + RA = lista de chamada)
DROP FUNCTION IF EXISTS public.join_class(TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.join_class(_code TEXT, _display_name TEXT DEFAULT NULL, _ra TEXT DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _class_id UUID;
  _name TEXT;
  _clean_ra TEXT := NULLIF(upper(trim(_ra)), '');
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT id INTO _class_id FROM public.classes
  WHERE join_code = upper(trim(_code)) AND NOT archived;

  IF _class_id IS NULL THEN
    RAISE EXCEPTION 'class_not_found';
  END IF;

  IF _clean_ra IS NULL THEN
    RAISE EXCEPTION 'ra_required';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.class_students
    WHERE class_id = _class_id AND upper(ra) = _clean_ra AND user_id <> auth.uid()
  ) THEN
    RAISE EXCEPTION 'ra_in_use';
  END IF;

  SELECT COALESCE(
    NULLIF(trim(_display_name), ''),
    NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
    split_part(u.email, '@', 1)
  ) INTO _name
  FROM auth.users u WHERE u.id = auth.uid();

  INSERT INTO public.class_students (class_id, user_id, display_name, ra)
  VALUES (_class_id, auth.uid(), _name, _clean_ra)
  ON CONFLICT (class_id, user_id) DO UPDATE
    SET display_name = EXCLUDED.display_name,
        ra = EXCLUDED.ra;

  RETURN _class_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.join_class(TEXT, TEXT, TEXT) FROM anon;

-- ============ Chamada (presença) ============
CREATE TABLE public.attendance_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  held_on DATE NOT NULL DEFAULT CURRENT_DATE,
  topic TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX attendance_sessions_class_id_idx ON public.attendance_sessions(class_id, held_on DESC);

CREATE TABLE public.attendance_records (
  session_id UUID NOT NULL REFERENCES public.attendance_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'excused')),
  PRIMARY KEY (session_id, user_id)
);

CREATE INDEX attendance_records_user_id_idx ON public.attendance_records(user_id);

CREATE OR REPLACE FUNCTION public.is_attendance_teacher(_session_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.attendance_sessions s
    JOIN public.tenant_members m ON m.tenant_id = s.tenant_id
    WHERE s.id = _session_id AND m.user_id = auth.uid()
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_attendance_teacher(UUID) FROM anon;

ALTER TABLE public.attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Teachers manage attendance sessions" ON public.attendance_sessions
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id) AND public.is_class_teacher(class_id));

CREATE POLICY "Students read class attendance sessions" ON public.attendance_sessions
  FOR SELECT TO authenticated USING (public.is_class_student(class_id));

CREATE POLICY "Teachers manage attendance records" ON public.attendance_records
  FOR ALL TO authenticated
  USING (public.is_attendance_teacher(session_id))
  WITH CHECK (public.is_attendance_teacher(session_id));

CREATE POLICY "Students read own attendance" ON public.attendance_records
  FOR SELECT TO authenticated USING (user_id = auth.uid());
