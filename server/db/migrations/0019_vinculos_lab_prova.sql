-- 1) Vínculo de professor por convite  2) Área do curso e logo  3) Questões de código  4) Modo prova

-- ============ 1. Convites ============
-- Professor avulso escolhe se aparece na busca das instituições.
ALTER TABLE app.users ADD COLUMN discoverable BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE public.staff_invites (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  weekly_hours NUMERIC(5,2),
  teaches BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  created_by UUID REFERENCES app.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  responded_at TIMESTAMP WITH TIME ZONE
);
CREATE UNIQUE INDEX staff_invites_pending_key ON public.staff_invites(tenant_id, user_id) WHERE status = 'pending';
CREATE INDEX staff_invites_user_idx ON public.staff_invites(user_id) WHERE status = 'pending';
-- Só a API (dona do banco) lê e escreve: sem GRANT nem política para app_user.
ALTER TABLE public.staff_invites ENABLE ROW LEVEL SECURITY;

-- ============ 2. Área do curso e logo ============
ALTER TABLE public.classes ADD COLUMN area TEXT CHECK (area IN
  ('tecnologia', 'exatas', 'engenharias', 'humanas', 'linguagens', 'natureza', 'saude', 'negocios', 'direito', 'educacao', 'artes', 'outra'));
-- Imagem PNG/JPEG/WebP em data URL (a API valida formato e tamanho).
ALTER TABLE public.tenants ADD COLUMN logo TEXT CHECK (length(logo) <= 400000);

-- ============ 3. Questões de código ============
-- lab: { lang, setup, starter, solution, expected, any_order }. solution/expected nunca vão para o aluno antes da hora.
ALTER TABLE public.activity_questions ADD COLUMN kind TEXT NOT NULL DEFAULT 'choice' CHECK (kind IN ('choice', 'code'));
ALTER TABLE public.activity_questions ADD COLUMN lab JSONB;
-- review: { "<id da questão>": { "points": n | null, "max": n, "comment": "..." } } (null = aguarda o professor)
ALTER TABLE public.activity_submissions ADD COLUMN review JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.activity_submissions ADD COLUMN needs_review BOOLEAN NOT NULL DEFAULT false;

-- ============ 4. Modo prova ============
ALTER TABLE public.activities ADD COLUMN exam BOOLEAN NOT NULL DEFAULT false;
-- { answer: 'platform' | 'paper', duration_min, lock_on_exit, block_paste }
ALTER TABLE public.activities ADD COLUMN exam_config JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE public.exam_attempts (
  activity_id UUID NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'locked', 'finished')),
  started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  last_seen TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  finished_at TIMESTAMP WITH TIME ZONE,
  exits INT NOT NULL DEFAULT 0,
  events JSONB NOT NULL DEFAULT '[]'::jsonb,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (activity_id, user_id)
);
CREATE INDEX exam_attempts_user_idx ON public.exam_attempts(user_id);
ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.exam_attempts TO app_user;
CREATE POLICY "Teachers read attempts" ON public.exam_attempts FOR SELECT TO app_user USING (public.is_activity_teacher(activity_id));
CREATE POLICY "Students read own attempts" ON public.exam_attempts FOR SELECT TO app_user USING (user_id = app.uid());

-- ---------- Correção ----------

-- Texto comparável: sem espaços no fim das linhas nem linhas vazias nas pontas; opcionalmente sem ligar para a ordem.
CREATE OR REPLACE FUNCTION public._norm_output(_t TEXT, _any_order BOOLEAN)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  WITH t AS (SELECT btrim(regexp_replace(replace(COALESCE(_t, ''), E'\r', ''), '[ \t]+(\n|$)', '\1', 'g'), E' \n\t') AS s)
  SELECT CASE WHEN _any_order THEN (SELECT string_agg(l, E'\n' ORDER BY l) FROM regexp_split_to_table(t.s, '\n') l) ELSE t.s END FROM t;
$$;

-- Soma os pontos de review e atualiza a nota.
CREATE OR REPLACE FUNCTION public._recalc_submission(_submission_id UUID)
RETURNS public.activity_submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _r public.activity_submissions;
BEGIN
  UPDATE public.activity_submissions s SET
    score = CASE WHEN x.total > 0 THEN round(x.earned / x.total * s.max_score, 2) ELSE 0 END,
    correct_count = x.hits, question_count = x.n, needs_review = x.pending
  FROM (
    SELECT COALESCE(sum((e.value->>'max')::numeric), 0) AS total,
           COALESCE(sum((e.value->>'points')::numeric), 0) AS earned,
           count(*)::int AS n,
           (count(*) FILTER (WHERE (e.value->>'points')::numeric >= (e.value->>'max')::numeric))::int AS hits,
           COALESCE(bool_or(e.value->>'points' IS NULL), false) AS pending
    FROM public.activity_submissions s2, jsonb_each(s2.review) e WHERE s2.id = _submission_id
  ) x WHERE s.id = _submission_id RETURNING s.* INTO _r;
  RETURN _r;
END;
$$;

-- Corrige e grava a entrega (envio do aluno, fim da prova ou tempo esgotado).
CREATE OR REPLACE FUNCTION public._grade_answers(_activity public.activities, _user_id UUID, _answers JSONB)
RETURNS public.activity_submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _q RECORD; _a JSONB; _pts NUMERIC; _review JSONB := '{}'::jsonb; _id UUID;
  _paper BOOLEAN := _activity.exam AND _activity.exam_config->>'answer' = 'paper';
BEGIN
  _answers := COALESCE(_answers, '{}'::jsonb);
  FOR _q IN SELECT * FROM public.activity_questions WHERE activity_id = _activity.id LOOP
    _a := _answers -> _q.id::text;
    IF _paper THEN
      _pts := NULL; -- a resposta está no papel
    ELSIF _q.kind = 'code' THEN
      IF COALESCE(btrim(_a->>'code'), '') = '' THEN _pts := 0;
      ELSIF COALESCE(btrim(_q.lab->>'expected'), '') = '' OR _a->>'output' IS NULL THEN _pts := NULL;
      ELSIF public._norm_output(_a->>'output', (_q.lab->>'any_order')::boolean) = public._norm_output(_q.lab->>'expected', (_q.lab->>'any_order')::boolean) THEN _pts := _q.points;
      ELSE _pts := 0;
      END IF;
    ELSE
      _pts := CASE WHEN jsonb_typeof(_a) = 'number' AND (_a #>> '{}')::numeric = _q.correct_index THEN _q.points ELSE 0 END;
    END IF;
    _review := _review || jsonb_build_object(_q.id::text, jsonb_build_object('points', _pts, 'max', _q.points));
  END LOOP;

  INSERT INTO public.activity_submissions (activity_id, user_id, answers, review, max_score)
  VALUES (_activity.id, _user_id, _answers, _review, _activity.max_score)
  ON CONFLICT (activity_id, user_id) DO NOTHING RETURNING id INTO _id;
  UPDATE public.exam_attempts SET status = 'finished', finished_at = COALESCE(finished_at, now()), answers = _answers
  WHERE activity_id = _activity.id AND user_id = _user_id;
  IF _id IS NULL THEN RETURN NULL; END IF;
  RETURN public._recalc_submission(_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_activity(_activity_id UUID, _answers JSONB)
RETURNS public.activity_submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _activity public.activities; _attempt public.exam_attempts;
BEGIN
  SELECT * INTO _activity FROM public.activities WHERE id = _activity_id;
  IF _activity.id IS NULL OR _activity.status = 'draft' OR NOT public.is_class_student(_activity.class_id) THEN RAISE EXCEPTION 'activity_not_available'; END IF;
  IF _activity.status <> 'open' THEN RAISE EXCEPTION 'activity_closed'; END IF;
  IF EXISTS (SELECT 1 FROM public.activity_submissions WHERE activity_id = _activity_id AND user_id = app.uid()) THEN RAISE EXCEPTION 'already_submitted'; END IF;
  IF pg_column_size(_answers) > 500000 THEN RAISE EXCEPTION 'answers_too_big'; END IF;
  IF _activity.exam THEN
    SELECT * INTO _attempt FROM public.exam_attempts WHERE activity_id = _activity_id AND user_id = app.uid();
    IF _attempt.user_id IS NULL THEN RAISE EXCEPTION 'exam_not_started'; END IF;
    IF _attempt.status = 'locked' THEN RAISE EXCEPTION 'exam_locked'; END IF;
    -- No papel, quem libera é o professor (ao recolher a folha).
    IF _activity.exam_config->>'answer' = 'paper' THEN RAISE EXCEPTION 'exam_teacher_finishes'; END IF;
    IF EXISTS (SELECT 1 FROM public.activity_questions q WHERE q.activity_id = _activity_id AND
        CASE WHEN q.kind = 'code' THEN COALESCE(btrim(_answers->(q.id::text)->>'code'), '') = '' ELSE COALESCE(jsonb_typeof(_answers->(q.id::text)), 'null') <> 'number' END)
    THEN RAISE EXCEPTION 'exam_incomplete'; END IF;
  END IF;
  RETURN public._grade_answers(_activity, app.uid(), _answers);
END;
$$;

-- Professor dá os pontos: { "<questão>": { "points": n, "comment": "..." } }
CREATE OR REPLACE FUNCTION public.grade_submission(_submission_id UUID, _points JSONB)
RETURNS public.activity_submissions LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _s public.activity_submissions; _e RECORD; _max NUMERIC; _p NUMERIC;
BEGIN
  SELECT * INTO _s FROM public.activity_submissions WHERE id = _submission_id FOR UPDATE;
  IF _s.id IS NULL OR NOT public.is_activity_teacher(_s.activity_id) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  FOR _e IN SELECT * FROM jsonb_each(COALESCE(_points, '{}'::jsonb)) LOOP
    IF NOT _s.review ? _e.key THEN RAISE EXCEPTION 'not_gradable'; END IF;
    _max := (_s.review->_e.key->>'max')::numeric;
    _p := (_e.value->>'points')::numeric;
    IF _p < 0 OR _p > _max THEN RAISE EXCEPTION 'invalid_points'; END IF;
    _s.review := jsonb_set(_s.review, ARRAY[_e.key], jsonb_build_object('points', _p, 'max', _max, 'comment', left(NULLIF(btrim(_e.value->>'comment'), ''), 2000)));
  END LOOP;
  UPDATE public.activity_submissions SET review = _s.review WHERE id = _submission_id;
  RETURN public._recalc_submission(_submission_id);
END;
$$;

-- ---------- Prova ----------

CREATE OR REPLACE FUNCTION public.exam_start(_activity_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _activity public.activities; _t public.exam_attempts;
BEGIN
  SELECT * INTO _activity FROM public.activities WHERE id = _activity_id;
  IF _activity.id IS NULL OR NOT _activity.exam OR _activity.status = 'draft' OR NOT public.is_class_student(_activity.class_id) THEN RAISE EXCEPTION 'activity_not_available'; END IF;
  IF _activity.status <> 'open' THEN RAISE EXCEPTION 'activity_closed'; END IF;
  IF EXISTS (SELECT 1 FROM public.activity_submissions WHERE activity_id = _activity_id AND user_id = app.uid()) THEN RAISE EXCEPTION 'already_submitted'; END IF;
  INSERT INTO public.exam_attempts (activity_id, user_id) VALUES (_activity_id, app.uid()) ON CONFLICT DO NOTHING;
  SELECT * INTO _t FROM public.exam_attempts WHERE activity_id = _activity_id AND user_id = app.uid();
  RETURN to_jsonb(_t) - 'events';
END;
$$;

-- Batimento da prova: guarda o rascunho, registra saídas e diz se ainda pode continuar.
CREATE OR REPLACE FUNCTION public.exam_ping(_activity_id UUID, _answers JSONB DEFAULT NULL, _event TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _activity public.activities; _t public.exam_attempts; _left INT; _min NUMERIC;
BEGIN
  SELECT * INTO _t FROM public.exam_attempts WHERE activity_id = _activity_id AND user_id = app.uid() FOR UPDATE;
  IF _t.user_id IS NULL THEN RAISE EXCEPTION 'exam_not_started'; END IF;
  SELECT * INTO _activity FROM public.activities WHERE id = _activity_id;
  IF _t.status = 'finished' OR _activity.status <> 'open' THEN
    RETURN jsonb_build_object('status', 'finished', 'exits', _t.exits);
  END IF;
  IF pg_column_size(_answers) > 500000 THEN RAISE EXCEPTION 'answers_too_big'; END IF;
  IF _event IS NOT NULL AND _event NOT IN ('fullscreen', 'hidden', 'blur', 'reload', 'nofullscreen') THEN RAISE EXCEPTION 'invalid_event'; END IF;

  UPDATE public.exam_attempts SET
    last_seen = now(),
    -- Bloqueado não edita.
    answers = CASE WHEN status = 'active' AND _answers IS NOT NULL THEN _answers ELSE answers END,
    exits = exits + (CASE WHEN _event IS NOT NULL AND _event <> 'nofullscreen' THEN 1 ELSE 0 END),
    events = CASE WHEN _event IS NULL OR jsonb_array_length(events) >= 200 THEN events ELSE events || jsonb_build_object('at', now(), 'type', _event) END,
    status = CASE WHEN _event IS NOT NULL AND _event <> 'nofullscreen' AND COALESCE((_activity.exam_config->>'lock_on_exit')::boolean, true) THEN 'locked' ELSE status END
  WHERE activity_id = _activity_id AND user_id = app.uid() RETURNING * INTO _t;

  _min := (_activity.exam_config->>'duration_min')::numeric;
  IF _min IS NOT NULL THEN
    _left := GREATEST(0, EXTRACT(EPOCH FROM (_t.started_at + make_interval(secs => _min * 60) - now())))::int;
    IF _left = 0 THEN
      PERFORM public._grade_answers(_activity, app.uid(), _t.answers);
      RETURN jsonb_build_object('status', 'finished', 'exits', _t.exits);
    END IF;
  END IF;
  RETURN jsonb_build_object('status', _t.status, 'exits', _t.exits, 'seconds_left', _left);
END;
$$;

-- Professor: 'unlock' libera quem saiu da tela; 'finish' recolhe a prova de um aluno.
CREATE OR REPLACE FUNCTION public.exam_control(_activity_id UUID, _user_id UUID, _action TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _activity public.activities; _t public.exam_attempts;
BEGIN
  IF NOT public.is_activity_teacher(_activity_id) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  SELECT * INTO _activity FROM public.activities WHERE id = _activity_id;
  SELECT * INTO _t FROM public.exam_attempts WHERE activity_id = _activity_id AND user_id = _user_id FOR UPDATE;
  IF _t.user_id IS NULL THEN RAISE EXCEPTION 'exam_not_started'; END IF;
  IF _action = 'unlock' THEN
    UPDATE public.exam_attempts SET status = 'active' WHERE activity_id = _activity_id AND user_id = _user_id AND status = 'locked';
  ELSIF _action = 'finish' THEN
    PERFORM public._grade_answers(_activity, _user_id, _t.answers);
  ELSE RAISE EXCEPTION 'invalid_action';
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- Encerrar a atividade recolhe a prova de quem ainda está fazendo.
CREATE OR REPLACE FUNCTION public._exam_collect()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _t RECORD;
BEGIN
  FOR _t IN SELECT * FROM public.exam_attempts WHERE activity_id = NEW.id AND status <> 'finished' LOOP
    PERFORM public._grade_answers(NEW, _t.user_id, _t.answers);
  END LOOP;
  RETURN NULL;
END;
$$;
CREATE TRIGGER exam_collect AFTER UPDATE OF status ON public.activities FOR EACH ROW
  WHEN (NEW.exam AND NEW.status = 'closed' AND OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public._exam_collect();

-- "Liberar refazer" zera também a tentativa da prova.
CREATE OR REPLACE FUNCTION public._exam_reset()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.exam_attempts WHERE activity_id = OLD.activity_id AND user_id = OLD.user_id;
  RETURN NULL;
END;
$$;
CREATE TRIGGER exam_reset AFTER DELETE ON public.activity_submissions FOR EACH ROW EXECUTE FUNCTION public._exam_reset();

-- Trava as perguntas quando já há entrega ou prova em andamento (o id da questão liga à resposta).
CREATE OR REPLACE FUNCTION public.activity_locked(_activity_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.activity_submissions WHERE activity_id = _activity_id)
      OR EXISTS (SELECT 1 FROM public.exam_attempts WHERE activity_id = _activity_id);
$$;

-- Atividade para o aluno: sem gabarito até entregar (na prova, até o professor encerrar);
-- na prova as questões só aparecem depois de começar.
CREATE OR REPLACE FUNCTION public.get_student_activity(_activity_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _activity public.activities; _submission public.activity_submissions; _attempt public.exam_attempts;
  _show_key BOOLEAN; _show_questions BOOLEAN;
BEGIN
  SELECT * INTO _activity FROM public.activities WHERE id = _activity_id;
  IF _activity.id IS NULL OR _activity.status = 'draft' OR NOT public.is_class_student(_activity.class_id) THEN RAISE EXCEPTION 'activity_not_available'; END IF;
  SELECT * INTO _submission FROM public.activity_submissions WHERE activity_id = _activity_id AND user_id = app.uid();
  SELECT * INTO _attempt FROM public.exam_attempts WHERE activity_id = _activity_id AND user_id = app.uid();
  _show_key := _submission.id IS NOT NULL AND (NOT _activity.exam OR _activity.status = 'closed');
  _show_questions := NOT _activity.exam OR _show_key OR (_submission.id IS NULL AND _attempt.user_id IS NOT NULL);

  RETURN jsonb_build_object(
    'activity', to_jsonb(_activity),
    'institution', (SELECT jsonb_build_object('name', t.name, 'logo', t.logo, 'kind', t.kind) FROM public.tenants t WHERE t.id = _activity.tenant_id),
    'class', (SELECT jsonb_build_object('name', c.name, 'subject', c.subject) FROM public.classes c WHERE c.id = _activity.class_id),
    'submission', CASE WHEN _submission.id IS NULL THEN NULL ELSE to_jsonb(_submission) END,
    'attempt', CASE WHEN _attempt.user_id IS NULL THEN NULL ELSE to_jsonb(_attempt) - 'events' END,
    'question_count', (SELECT count(*) FROM public.activity_questions q WHERE q.activity_id = _activity_id),
    'questions', CASE WHEN NOT _show_questions THEN '[]'::jsonb ELSE COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', q.id, 'position', q.position, 'prompt', q.prompt, 'options', q.options, 'points', q.points, 'kind', q.kind,
        'lab', CASE WHEN q.lab IS NULL THEN NULL WHEN _show_key THEN q.lab ELSE q.lab - 'solution' - 'expected' END,
        'correct_index', CASE WHEN _show_key THEN q.correct_index ELSE NULL END
      ) ORDER BY q.position) FROM public.activity_questions q WHERE q.activity_id = _activity_id), '[]'::jsonb) END
  );
END;
$$;

-- Ranking: entrega que ainda espera correção não entra na conta.
CREATE OR REPLACE FUNCTION public.class_leaderboard(_class_id UUID)
RETURNS TABLE (user_id UUID, display_name TEXT, xp INT, activities_done INT, average NUMERIC)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.is_class_student(_class_id) OR public.is_class_teacher(_class_id)) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  RETURN QUERY
  SELECT cs.user_id, cs.display_name,
    COALESCE(SUM(round(s.score / NULLIF(s.max_score, 0) * 100)), 0)::int,
    COUNT(s.id)::int,
    COALESCE(round(AVG(s.score / NULLIF(s.max_score, 0) * 10), 2), 0)
  FROM public.class_students cs
  LEFT JOIN public.activities a ON a.class_id = cs.class_id
  LEFT JOIN public.activity_submissions s ON s.activity_id = a.id AND s.user_id = cs.user_id AND NOT s.needs_review
  WHERE cs.class_id = _class_id
  GROUP BY cs.user_id, cs.display_name ORDER BY 3 DESC, 2;
END;
$$;

REVOKE ALL ON FUNCTION public._norm_output(TEXT, BOOLEAN), public._recalc_submission(UUID), public._grade_answers(public.activities, UUID, JSONB),
  public.grade_submission(UUID, JSONB), public.exam_start(UUID), public.exam_ping(UUID, JSONB, TEXT), public.exam_control(UUID, UUID, TEXT),
  public._exam_collect(), public._exam_reset(), public.activity_locked(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.grade_submission(UUID, JSONB), public.exam_start(UUID), public.exam_ping(UUID, JSONB, TEXT),
  public.exam_control(UUID, UUID, TEXT), public.activity_locked(UUID) TO app_user;
