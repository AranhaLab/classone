-- Acesso por cargo no banco: a gestão vê a instituição inteira; o professor, só as turmas dele e o próprio quadro.

CREATE OR REPLACE FUNCTION public.tenant_role(_tenant_id UUID)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.tenant_members WHERE tenant_id = _tenant_id AND user_id = app.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_manager(_tenant_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(public.tenant_role(_tenant_id) IN ('owner', 'admin', 'diretor', 'vice_diretor', 'coordenador', 'secretaria'), false);
$$;

-- A pessoa dá aula na turma: responsável por ela ou com aula no quadro de horários.
CREATE OR REPLACE FUNCTION public.teaches_class(_class_id UUID, _teacher_id UUID, _tenant_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.tenant_members WHERE tenant_id = _tenant_id AND user_id = _user_id)
    AND (COALESCE(_teacher_id = _user_id, false)
      OR EXISTS (SELECT 1 FROM public.schedule_slots s WHERE s.class_id = _class_id AND s.teacher_id = _user_id));
$$;

-- Usada também pela API como dona do banco, por isso recebe o usuário.
CREATE OR REPLACE FUNCTION public.user_manages_class(_class_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.classes c
    JOIN public.tenant_members m ON m.tenant_id = c.tenant_id AND m.user_id = _user_id
    WHERE c.id = _class_id
      AND (m.role IN ('owner', 'admin', 'diretor', 'vice_diretor', 'coordenador', 'secretaria')
        OR public.teaches_class(c.id, c.teacher_id, c.tenant_id, _user_id))
  );
$$;

CREATE OR REPLACE FUNCTION public.is_class_teacher(_class_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.user_manages_class(_class_id, app.uid());
$$;

-- Leitura da turma por cargo (pedagogo acompanha notas e presença; monitor, só presença).
CREATE OR REPLACE FUNCTION public.class_role_in(_class_id UUID, _roles TEXT[])
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.classes c JOIN public.tenant_members m ON m.tenant_id = c.tenant_id
    WHERE c.id = _class_id AND m.user_id = app.uid() AND m.role = ANY(_roles));
$$;

CREATE OR REPLACE FUNCTION public.is_activity_teacher(_activity_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.activities a WHERE a.id = _activity_id AND public.is_class_teacher(a.class_id));
$$;

CREATE OR REPLACE FUNCTION public.is_activity_viewer(_activity_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.activities a WHERE a.id = _activity_id AND public.class_role_in(a.class_id, ARRAY['pedagogo']));
$$;

CREATE OR REPLACE FUNCTION public.is_quiz_teacher(_session_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.quiz_sessions s WHERE s.id = _session_id AND public.is_class_teacher(s.class_id));
$$;

CREATE OR REPLACE FUNCTION public.is_attendance_teacher(_session_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.attendance_sessions s WHERE s.id = _session_id
    AND (public.is_class_teacher(s.class_id) OR public.class_role_in(s.class_id, ARRAY['monitor'])));
$$;

REVOKE ALL ON FUNCTION public.tenant_role(UUID), public.is_tenant_manager(UUID), public.teaches_class(UUID, UUID, UUID, UUID),
  public.user_manages_class(UUID, UUID), public.class_role_in(UUID, TEXT[]), public.is_activity_viewer(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tenant_role(UUID), public.is_tenant_manager(UUID), public.teaches_class(UUID, UUID, UUID, UUID),
  public.class_role_in(UUID, TEXT[]), public.is_activity_viewer(UUID) TO app_user;

-- Turmas
DROP POLICY "Teachers manage classes" ON public.classes;
CREATE POLICY "Teachers manage classes" ON public.classes FOR ALL TO app_user
  USING (public.is_tenant_manager(tenant_id) OR public.teaches_class(id, teacher_id, tenant_id, app.uid()))
  WITH CHECK (public.is_tenant_manager(tenant_id) OR public.teaches_class(id, teacher_id, tenant_id, app.uid()));
CREATE POLICY "Staff read classes" ON public.classes FOR SELECT TO app_user
  USING (public.tenant_role(tenant_id) IN ('pedagogo', 'monitor'));
CREATE POLICY "Staff read class students" ON public.class_students FOR SELECT TO app_user
  USING (public.class_role_in(class_id, ARRAY['pedagogo', 'monitor']));

-- Atividades e notas
DROP POLICY "Teachers manage activities" ON public.activities;
CREATE POLICY "Teachers manage activities" ON public.activities FOR ALL TO app_user
  USING (public.is_class_teacher(class_id))
  WITH CHECK (public.is_tenant_member(tenant_id) AND public.is_class_teacher(class_id));
CREATE POLICY "Staff read activities" ON public.activities FOR SELECT TO app_user
  USING (public.class_role_in(class_id, ARRAY['pedagogo']));
CREATE POLICY "Staff read questions" ON public.activity_questions FOR SELECT TO app_user USING (public.is_activity_viewer(activity_id));
CREATE POLICY "Staff read submissions" ON public.activity_submissions FOR SELECT TO app_user USING (public.is_activity_viewer(activity_id));

-- Chamada
DROP POLICY "Teachers manage attendance sessions" ON public.attendance_sessions;
CREATE POLICY "Teachers manage attendance sessions" ON public.attendance_sessions FOR ALL TO app_user
  USING (public.is_class_teacher(class_id) OR public.class_role_in(class_id, ARRAY['monitor']))
  WITH CHECK (public.is_tenant_member(tenant_id) AND (public.is_class_teacher(class_id) OR public.class_role_in(class_id, ARRAY['monitor'])));
CREATE POLICY "Staff read attendance sessions" ON public.attendance_sessions FOR SELECT TO app_user
  USING (public.class_role_in(class_id, ARRAY['pedagogo']));
CREATE POLICY "Staff read attendance records" ON public.attendance_records FOR SELECT TO app_user
  USING (EXISTS (SELECT 1 FROM public.attendance_sessions s WHERE s.id = session_id AND public.class_role_in(s.class_id, ARRAY['pedagogo'])));

-- Quizzes: os da turma seguem a turma; os sem turma são de quem criou (e da gestão).
ALTER TABLE public.quizzes ADD COLUMN created_by UUID REFERENCES app.users(id) ON DELETE SET NULL DEFAULT app.uid();
-- Quizzes antigos não guardavam autor: onde só há uma pessoa na instituição, são dela.
UPDATE public.quizzes q SET created_by = (SELECT user_id FROM public.tenant_members m WHERE m.tenant_id = q.tenant_id)
WHERE (SELECT count(*) FROM public.tenant_members m WHERE m.tenant_id = q.tenant_id) = 1;
DROP POLICY "Members can create tenant quizzes" ON public.quizzes;
DROP POLICY "Members can delete tenant quizzes" ON public.quizzes;
DROP POLICY "Members can read tenant quizzes" ON public.quizzes;
DROP POLICY "Members can update tenant quizzes" ON public.quizzes;
CREATE POLICY "Teachers manage quizzes" ON public.quizzes FOR ALL TO app_user
  USING (public.is_tenant_manager(tenant_id) OR public.is_class_teacher(class_id)
    OR (class_id IS NULL AND created_by = app.uid() AND public.is_tenant_member(tenant_id)))
  WITH CHECK (public.is_tenant_member(tenant_id) AND (public.is_class_teacher(class_id)
    OR (class_id IS NULL AND (created_by = app.uid() OR public.is_tenant_manager(tenant_id)))));

DROP POLICY "Teachers manage quiz sessions" ON public.quiz_sessions;
CREATE POLICY "Teachers manage quiz sessions" ON public.quiz_sessions FOR ALL TO app_user
  USING (public.is_class_teacher(class_id))
  WITH CHECK (public.is_tenant_member(tenant_id) AND public.is_class_teacher(class_id));

-- Quadro de horários: professor só lê as próprias aulas.
DROP POLICY "Members read schedule" ON public.schedule_slots;
CREATE POLICY "Members read schedule" ON public.schedule_slots FOR SELECT TO app_user
  USING (public.is_tenant_manager(tenant_id) OR public.tenant_role(tenant_id) = 'pedagogo'
    OR (teacher_id = app.uid() AND public.is_tenant_member(tenant_id)));

DROP POLICY "Members read tenant audit" ON public.audit_log;
CREATE POLICY "Managers read tenant audit" ON public.audit_log FOR SELECT TO app_user
  USING (target_user_id = app.uid() OR actor_id = app.uid() OR (tenant_id IS NOT NULL AND public.is_tenant_manager(tenant_id)));

-- Contas alheias: só mexe em nome/RA/senha do aluno quem tem o aluno numa turma em que ELE entrou;
-- ser colocado numa turma por outra pessoa não dá esse direito.
ALTER TABLE public.class_students ADD COLUMN self_joined BOOLEAN NOT NULL DEFAULT false;
UPDATE public.class_students cs SET self_joined = NOT EXISTS (
  SELECT 1 FROM public.audit_log a JOIN public.classes c ON c.id = cs.class_id
  WHERE a.action = 'student_enrolled' AND a.target_user_id = cs.user_id AND a.tenant_id = c.tenant_id);
CREATE OR REPLACE FUNCTION public._class_students_self_joined()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.user_id = app.uid() THEN NEW.self_joined := true; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER class_students_self_joined BEFORE INSERT OR UPDATE ON public.class_students
  FOR EACH ROW EXECUTE FUNCTION public._class_students_self_joined();

-- Senha provisória só para conta criada pela própria instituição (não para conta apenas vinculada).
ALTER TABLE public.tenant_members ADD COLUMN account_created BOOLEAN NOT NULL DEFAULT false;
UPDATE public.tenant_members m SET account_created = true WHERE EXISTS (
  SELECT 1 FROM public.audit_log a WHERE a.action = 'staff_added' AND a.tenant_id = m.tenant_id
    AND a.target_user_id = m.user_id AND a.details->>'new_account' = 'true');
