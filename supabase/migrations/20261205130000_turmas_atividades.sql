-- Turmas, alunos, atividades (perguntas e respostas) e notas
-- Depende de 20261205120000_multitenant.sql (tenants, tenant_members, is_tenant_member)

-- ============ Turmas ============
CREATE OR REPLACE FUNCTION public.generate_join_code()
RETURNS TEXT
LANGUAGE sql
VOLATILE
AS $$
  SELECT string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (floor(random() * 32) + 1)::int, 1), '')
  FROM generate_series(1, 6);
$$;

CREATE TABLE public.classes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  subject TEXT,
  school_year INT NOT NULL DEFAULT EXTRACT(YEAR FROM now())::int,
  join_code TEXT NOT NULL UNIQUE DEFAULT public.generate_join_code(),
  archived BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX classes_tenant_id_idx ON public.classes(tenant_id);

CREATE TABLE public.class_students (
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  joined_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, user_id)
);

CREATE INDEX class_students_user_id_idx ON public.class_students(user_id);

-- ============ Atividades ============
CREATE TABLE public.activities (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  applied_on DATE NOT NULL DEFAULT CURRENT_DATE,
  max_score NUMERIC(5,2) NOT NULL DEFAULT 10 CHECK (max_score > 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX activities_class_id_idx ON public.activities(class_id);

CREATE TABLE public.activity_questions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  activity_id UUID NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  prompt TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  correct_index INT NOT NULL CHECK (correct_index >= 0),
  points NUMERIC(5,2) NOT NULL DEFAULT 1 CHECK (points > 0)
);

CREATE INDEX activity_questions_activity_id_idx ON public.activity_questions(activity_id);

CREATE TABLE public.activity_submissions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  activity_id UUID NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  correct_count INT NOT NULL DEFAULT 0,
  question_count INT NOT NULL DEFAULT 0,
  score NUMERIC(5,2) NOT NULL DEFAULT 0,
  max_score NUMERIC(5,2) NOT NULL DEFAULT 10,
  submitted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (activity_id, user_id)
);

CREATE INDEX activity_submissions_user_id_idx ON public.activity_submissions(user_id);

-- Quizzes de gamificação passam a poder pertencer a uma turma
ALTER TABLE public.quizzes
  ADD COLUMN class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL;

CREATE INDEX quizzes_class_id_idx ON public.quizzes(class_id);

-- ============ Funções de apoio (security definer evita recursão de RLS) ============
CREATE OR REPLACE FUNCTION public.is_class_student(_class_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.class_students WHERE class_id = _class_id AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_class_teacher(_class_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.classes c
    JOIN public.tenant_members m ON m.tenant_id = c.tenant_id
    WHERE c.id = _class_id AND m.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_activity_teacher(_activity_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.activities a
    JOIN public.tenant_members m ON m.tenant_id = a.tenant_id
    WHERE a.id = _activity_id AND m.user_id = auth.uid()
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_class_student(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_class_teacher(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_activity_teacher(UUID) FROM anon;

-- ============ RLS ============
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_submissions ENABLE ROW LEVEL SECURITY;

-- Turmas: professores do tenant gerenciam; alunos só leem as suas
CREATE POLICY "Teachers manage classes" ON public.classes
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id));

CREATE POLICY "Students read their classes" ON public.classes
  FOR SELECT TO authenticated USING (public.is_class_student(id));

-- Alunos da turma: professor vê/remove; aluno vê a própria matrícula (entrada só via join_class)
CREATE POLICY "Teachers read class students" ON public.class_students
  FOR SELECT TO authenticated USING (public.is_class_teacher(class_id));

CREATE POLICY "Teachers remove class students" ON public.class_students
  FOR DELETE TO authenticated USING (public.is_class_teacher(class_id));

CREATE POLICY "Students read own enrollment" ON public.class_students
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Atividades: professor gerencia; aluno lê as publicadas das suas turmas
CREATE POLICY "Teachers manage activities" ON public.activities
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id) AND public.is_class_teacher(class_id));

CREATE POLICY "Students read published activities" ON public.activities
  FOR SELECT TO authenticated
  USING (status <> 'draft' AND public.is_class_student(class_id));

-- Perguntas: só professor acessa direto (aluno recebe sem gabarito via get_student_activity)
CREATE POLICY "Teachers manage questions" ON public.activity_questions
  FOR ALL TO authenticated
  USING (public.is_activity_teacher(activity_id))
  WITH CHECK (public.is_activity_teacher(activity_id));

-- Entregas: professor lê/remove; aluno lê as próprias (envio só via submit_activity)
CREATE POLICY "Teachers read submissions" ON public.activity_submissions
  FOR SELECT TO authenticated USING (public.is_activity_teacher(activity_id));

CREATE POLICY "Teachers delete submissions" ON public.activity_submissions
  FOR DELETE TO authenticated USING (public.is_activity_teacher(activity_id));

CREATE POLICY "Students read own submissions" ON public.activity_submissions
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- ============ RPCs ============

-- Dados públicos da turma pelo código (tela do QR Code, antes do login)
CREATE OR REPLACE FUNCTION public.get_class_by_code(_code TEXT)
RETURNS TABLE (class_id UUID, class_name TEXT, subject TEXT, tenant_name TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT c.id, c.name, c.subject, t.name
  FROM public.classes c
  JOIN public.tenants t ON t.id = c.tenant_id
  WHERE c.join_code = upper(trim(_code)) AND NOT c.archived;
$$;

GRANT EXECUTE ON FUNCTION public.get_class_by_code(TEXT) TO anon, authenticated;

-- Aluno logado entra na turma pelo código
CREATE OR REPLACE FUNCTION public.join_class(_code TEXT, _display_name TEXT DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _class_id UUID;
  _name TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT id INTO _class_id FROM public.classes
  WHERE join_code = upper(trim(_code)) AND NOT archived;

  IF _class_id IS NULL THEN
    RAISE EXCEPTION 'class_not_found';
  END IF;

  SELECT COALESCE(
    NULLIF(trim(_display_name), ''),
    NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
    split_part(u.email, '@', 1)
  ) INTO _name
  FROM auth.users u WHERE u.id = auth.uid();

  INSERT INTO public.class_students (class_id, user_id, display_name)
  VALUES (_class_id, auth.uid(), _name)
  ON CONFLICT (class_id, user_id) DO NOTHING;

  RETURN _class_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.join_class(TEXT, TEXT) FROM anon;

-- Atividade para o aluno: perguntas sem gabarito; gabarito só depois de entregar
CREATE OR REPLACE FUNCTION public.get_student_activity(_activity_id UUID)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _activity public.activities;
  _submission public.activity_submissions;
BEGIN
  SELECT * INTO _activity FROM public.activities WHERE id = _activity_id;

  IF _activity.id IS NULL OR _activity.status = 'draft' OR NOT public.is_class_student(_activity.class_id) THEN
    RAISE EXCEPTION 'activity_not_available';
  END IF;

  SELECT * INTO _submission FROM public.activity_submissions
  WHERE activity_id = _activity_id AND user_id = auth.uid();

  RETURN jsonb_build_object(
    'activity', to_jsonb(_activity),
    'submission', CASE WHEN _submission.id IS NULL THEN NULL ELSE to_jsonb(_submission) END,
    'questions', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', q.id,
          'position', q.position,
          'prompt', q.prompt,
          'options', q.options,
          'points', q.points,
          'correct_index', CASE WHEN _submission.id IS NULL THEN NULL ELSE q.correct_index END
        ) ORDER BY q.position
      )
      FROM public.activity_questions q WHERE q.activity_id = _activity_id
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_student_activity(UUID) FROM anon;

-- Entrega e correção automática (uma entrega por aluno)
CREATE OR REPLACE FUNCTION public.submit_activity(_activity_id UUID, _answers JSONB)
RETURNS public.activity_submissions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _activity public.activities;
  _total_points NUMERIC := 0;
  _earned NUMERIC := 0;
  _correct INT := 0;
  _count INT := 0;
  _q RECORD;
  _result public.activity_submissions;
BEGIN
  SELECT * INTO _activity FROM public.activities WHERE id = _activity_id;

  IF _activity.id IS NULL OR NOT public.is_class_student(_activity.class_id) THEN
    RAISE EXCEPTION 'activity_not_available';
  END IF;

  IF _activity.status <> 'open' THEN
    RAISE EXCEPTION 'activity_closed';
  END IF;

  IF EXISTS (SELECT 1 FROM public.activity_submissions WHERE activity_id = _activity_id AND user_id = auth.uid()) THEN
    RAISE EXCEPTION 'already_submitted';
  END IF;

  FOR _q IN SELECT id, correct_index, points FROM public.activity_questions WHERE activity_id = _activity_id LOOP
    _count := _count + 1;
    _total_points := _total_points + _q.points;
    IF (_answers ->> _q.id::text) IS NOT NULL AND (_answers ->> _q.id::text)::int = _q.correct_index THEN
      _correct := _correct + 1;
      _earned := _earned + _q.points;
    END IF;
  END LOOP;

  INSERT INTO public.activity_submissions (activity_id, user_id, answers, correct_count, question_count, score, max_score)
  VALUES (
    _activity_id,
    auth.uid(),
    COALESCE(_answers, '{}'::jsonb),
    _correct,
    _count,
    CASE WHEN _total_points > 0 THEN round(_earned / _total_points * _activity.max_score, 2) ELSE 0 END,
    _activity.max_score
  )
  RETURNING * INTO _result;

  RETURN _result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.submit_activity(UUID, JSONB) FROM anon;

-- Ranking da turma (XP = soma das notas normalizadas x 10)
CREATE OR REPLACE FUNCTION public.class_leaderboard(_class_id UUID)
RETURNS TABLE (user_id UUID, display_name TEXT, xp INT, activities_done INT, average NUMERIC)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT (public.is_class_student(_class_id) OR public.is_class_teacher(_class_id)) THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;

  RETURN QUERY
  SELECT
    cs.user_id,
    cs.display_name,
    COALESCE(SUM(round(s.score / NULLIF(s.max_score, 0) * 100)), 0)::int AS xp,
    COUNT(s.id)::int AS activities_done,
    COALESCE(round(AVG(s.score / NULLIF(s.max_score, 0) * 10), 2), 0) AS average
  FROM public.class_students cs
  LEFT JOIN public.activities a ON a.class_id = cs.class_id
  LEFT JOIN public.activity_submissions s ON s.activity_id = a.id AND s.user_id = cs.user_id
  WHERE cs.class_id = _class_id
  GROUP BY cs.user_id, cs.display_name
  ORDER BY xp DESC, cs.display_name;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.class_leaderboard(UUID) FROM anon;
