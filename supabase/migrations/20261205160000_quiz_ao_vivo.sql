-- Quiz ao vivo ligado à turma: modalidade por equipe (com dinâmica do impostor) e individual.
-- O resultado vira uma atividade encerrada com nota para cada aluno, então entra
-- automaticamente no quadro de notas, no XP e no ranking da turma.
-- Depende de 20261205150000_aluno_login_ra.sql

-- ============ Atividades passam a ter tipo ============
ALTER TABLE public.activities
  ADD COLUMN kind TEXT NOT NULL DEFAULT 'questions'
  CHECK (kind IN ('questions', 'quiz_team', 'quiz_individual'));

-- ============ Sessões ============
CREATE TABLE public.quiz_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  quiz_id UUID REFERENCES public.quizzes(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('team', 'individual')),
  join_code TEXT NOT NULL UNIQUE DEFAULT public.generate_join_code(),
  -- Cópia das afirmações no momento da partida: [{id, text, isTrue, justification, contentType}]
  statements JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Equipes (modo equipe): [{idx, name}]; a cor vem do índice
  teams JSONB NOT NULL DEFAULT '[]'::jsonb,
  impostor_enabled BOOLEAN NOT NULL DEFAULT false,
  max_score NUMERIC(5,2) NOT NULL DEFAULT 10 CHECK (max_score > 0),
  round_seconds INT NOT NULL DEFAULT 60 CHECK (round_seconds BETWEEN 10 AND 600),
  status TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'running', 'finished')),
  current_round INT NOT NULL DEFAULT 0,
  round_state TEXT NOT NULL DEFAULT 'question' CHECK (round_state IN ('question', 'revealed')),
  round_started_at TIMESTAMP WITH TIME ZONE,
  activity_id UUID REFERENCES public.activities(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  finished_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX quiz_sessions_class_id_idx ON public.quiz_sessions(class_id, created_at DESC);

ALTER TABLE public.activities
  ADD COLUMN quiz_session_id UUID REFERENCES public.quiz_sessions(id) ON DELETE SET NULL;

-- Participantes: alunos da turma (entram pelo QR Code ou o professor adiciona)
CREATE TABLE public.quiz_players (
  session_id UUID NOT NULL REFERENCES public.quiz_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  ra TEXT,
  team_idx INT,
  is_impostor BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, user_id)
);

-- Respostas do modo individual (uma por rodada)
CREATE TABLE public.quiz_answers (
  session_id UUID NOT NULL REFERENCES public.quiz_sessions(id) ON DELETE CASCADE,
  round INT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  answer BOOLEAN NOT NULL,
  answered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, round, user_id)
);

CREATE OR REPLACE FUNCTION public.is_quiz_teacher(_session_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.quiz_sessions s
    JOIN public.tenant_members m ON m.tenant_id = s.tenant_id
    WHERE s.id = _session_id AND m.user_id = auth.uid()
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_quiz_teacher(UUID) FROM anon;

-- ============ RLS ============
-- Aluno não lê as tabelas direto (as afirmações ficam escondidas); usa as RPCs abaixo.
ALTER TABLE public.quiz_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Teachers manage quiz sessions" ON public.quiz_sessions
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id) AND public.is_class_teacher(class_id));

CREATE POLICY "Teachers manage quiz players" ON public.quiz_players
  FOR ALL TO authenticated
  USING (public.is_quiz_teacher(session_id))
  WITH CHECK (public.is_quiz_teacher(session_id));

CREATE POLICY "Teachers read quiz answers" ON public.quiz_answers
  FOR SELECT TO authenticated USING (public.is_quiz_teacher(session_id));

-- ============ Funções internas ============

-- Cria a atividade encerrada que guarda as notas do quiz
CREATE OR REPLACE FUNCTION public._quiz_create_activity(_s public.quiz_sessions)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _id UUID;
BEGIN
  INSERT INTO public.activities (class_id, tenant_id, title, description, applied_on, max_score, status, kind, quiz_session_id)
  VALUES (
    _s.class_id, _s.tenant_id,
    'Quiz: ' || _s.title,
    CASE WHEN _s.mode = 'team' THEN 'Quiz por equipe' ELSE 'Quiz individual' END,
    CURRENT_DATE, _s.max_score, 'closed',
    CASE WHEN _s.mode = 'team' THEN 'quiz_team' ELSE 'quiz_individual' END,
    _s.id
  )
  RETURNING id INTO _id;
  RETURN _id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public._quiz_create_activity(public.quiz_sessions) FROM PUBLIC, anon, authenticated;

-- ============ RPCs ============

-- Dados públicos da sessão pelo código (tela do QR Code, antes do login)
CREATE OR REPLACE FUNCTION public.get_quiz_by_code(_code TEXT)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'session_id', s.id, 'title', s.title, 'mode', s.mode, 'status', s.status,
    'class_name', c.name, 'subject', c.subject, 'teams', s.teams
  )
  FROM public.quiz_sessions s
  JOIN public.classes c ON c.id = s.class_id
  WHERE s.join_code = upper(trim(_code));
$$;

GRANT EXECUTE ON FUNCTION public.get_quiz_by_code(TEXT) TO anon, authenticated;

-- Aluno entra na partida (e na turma, se ainda não estiver nela)
CREATE OR REPLACE FUNCTION public.join_quiz_session(_code TEXT, _team_idx INT DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _s public.quiz_sessions;
  _name TEXT;
  _ra TEXT;
  _team INT := _team_idx;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO _s FROM public.quiz_sessions WHERE join_code = upper(trim(_code));
  IF _s.id IS NULL THEN
    RAISE EXCEPTION 'quiz_not_found';
  END IF;
  IF _s.status = 'finished' THEN
    RAISE EXCEPTION 'quiz_finished';
  END IF;

  SELECT
    COALESCE(NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''), split_part(u.email, '@', 1)),
    NULLIF(upper(trim(u.raw_user_meta_data->>'ra')), '')
  INTO _name, _ra
  FROM auth.users u WHERE u.id = auth.uid();

  -- Garante a matrícula na turma (lista de chamada)
  IF NOT public.is_class_student(_s.class_id) THEN
    IF _ra IS NULL THEN
      RAISE EXCEPTION 'ra_required';
    END IF;
    INSERT INTO public.class_students (class_id, user_id, display_name, ra)
    VALUES (_s.class_id, auth.uid(), _name, _ra)
    ON CONFLICT (class_id, user_id) DO NOTHING;
  ELSE
    SELECT display_name, COALESCE(ra, _ra) INTO _name, _ra
    FROM public.class_students WHERE class_id = _s.class_id AND user_id = auth.uid();
  END IF;

  IF _s.mode = 'team' THEN
    IF _team IS NULL THEN
      -- Já está numa equipe? mantém
      SELECT team_idx INTO _team FROM public.quiz_players WHERE session_id = _s.id AND user_id = auth.uid();
      IF _team IS NULL THEN
        RAISE EXCEPTION 'team_required';
      END IF;
    END IF;
    IF _team < 0 OR _team >= jsonb_array_length(_s.teams) THEN
      RAISE EXCEPTION 'team_required';
    END IF;
  ELSE
    _team := NULL;
  END IF;

  INSERT INTO public.quiz_players (session_id, user_id, display_name, ra, team_idx)
  VALUES (_s.id, auth.uid(), _name, _ra, _team)
  ON CONFLICT (session_id, user_id) DO UPDATE
    -- Troca de equipe só antes de começar
    SET team_idx = CASE WHEN _s.status = 'lobby' THEN EXCLUDED.team_idx ELSE quiz_players.team_idx END;

  RETURN _s.id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.join_quiz_session(TEXT, INT) FROM anon;

-- Estado da partida para o aluno (sem expor a resposta antes da revelação)
CREATE OR REPLACE FUNCTION public.quiz_state(_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _s public.quiz_sessions;
  _p public.quiz_players;
  _total INT;
  _st JSONB;
  _my_answer BOOLEAN;
  _correct INT;
  _answered INT;
  _sub public.activity_submissions;
  _left INT;
BEGIN
  SELECT * INTO _s FROM public.quiz_sessions WHERE id = _session_id;
  SELECT * INTO _p FROM public.quiz_players WHERE session_id = _session_id AND user_id = auth.uid();
  IF _s.id IS NULL OR _p.user_id IS NULL THEN
    RAISE EXCEPTION 'not_in_quiz';
  END IF;

  _total := jsonb_array_length(_s.statements);
  _st := _s.statements -> _s.current_round;

  SELECT answer INTO _my_answer FROM public.quiz_answers
  WHERE session_id = _s.id AND round = _s.current_round AND user_id = auth.uid();

  -- Pontuação do aluno só conta rodadas já reveladas
  SELECT
    COUNT(*) FILTER (WHERE a.answer = ((_s.statements -> a.round) ->> 'isTrue')::boolean),
    COUNT(*)
  INTO _correct, _answered
  FROM public.quiz_answers a
  WHERE a.session_id = _s.id AND a.user_id = auth.uid()
    AND (a.round < _s.current_round OR (a.round = _s.current_round AND _s.round_state = 'revealed') OR _s.status = 'finished');

  IF _s.activity_id IS NOT NULL THEN
    SELECT * INTO _sub FROM public.activity_submissions WHERE activity_id = _s.activity_id AND user_id = auth.uid();
  END IF;

  _left := CASE
    WHEN _s.round_started_at IS NULL THEN _s.round_seconds
    ELSE GREATEST(0, _s.round_seconds - floor(extract(epoch FROM now() - _s.round_started_at))::int)
  END;

  RETURN jsonb_build_object(
    'session_id', _s.id,
    'title', _s.title,
    'mode', _s.mode,
    'status', _s.status,
    'current_round', _s.current_round,
    'total_rounds', _total,
    'round_state', _s.round_state,
    'round_seconds', _s.round_seconds,
    'seconds_left', _left,
    'teams', _s.teams,
    'me', jsonb_build_object(
      'display_name', _p.display_name,
      -- Sem is_impostor: o impostor é segredo do professor e nunca vai para o celular do aluno
      'team_idx', _p.team_idx
    ),
    'my_answer', _my_answer,
    'reveal', CASE WHEN _s.round_state = 'revealed' AND _st IS NOT NULL
      THEN jsonb_build_object('is_true', (_st ->> 'isTrue')::boolean, 'justification', _st ->> 'justification')
      ELSE NULL END,
    'my_correct', _correct,
    'my_answered', _answered,
    'result', CASE WHEN _sub.id IS NULL THEN NULL
      ELSE jsonb_build_object('score', _sub.score, 'max_score', _sub.max_score, 'correct', _sub.correct_count, 'total', _sub.question_count) END
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.quiz_state(UUID) FROM anon;

-- Resposta do aluno no modo individual (rodada atual, dentro do tempo)
CREATE OR REPLACE FUNCTION public.quiz_answer(_session_id UUID, _answer BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _s public.quiz_sessions;
BEGIN
  SELECT * INTO _s FROM public.quiz_sessions WHERE id = _session_id;
  IF _s.id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.quiz_players WHERE session_id = _session_id AND user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'not_in_quiz';
  END IF;
  IF _s.mode <> 'individual' OR _s.status <> 'running' OR _s.round_state <> 'question'
     OR now() > _s.round_started_at + make_interval(secs => _s.round_seconds + 2) THEN
    RAISE EXCEPTION 'round_closed';
  END IF;

  INSERT INTO public.quiz_answers (session_id, round, user_id, answer)
  VALUES (_session_id, _s.current_round, auth.uid(), _answer)
  ON CONFLICT (session_id, round, user_id) DO UPDATE SET answer = EXCLUDED.answer, answered_at = now();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.quiz_answer(UUID, BOOLEAN) FROM anon;

-- Controle do professor: start | reveal | next | finish (finish do modo individual lança as notas)
CREATE OR REPLACE FUNCTION public.quiz_control(_session_id UUID, _action TEXT)
RETURNS public.quiz_sessions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _s public.quiz_sessions;
  _total INT;
  _activity UUID;
BEGIN
  IF NOT public.is_quiz_teacher(_session_id) THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;
  SELECT * INTO _s FROM public.quiz_sessions WHERE id = _session_id FOR UPDATE;
  _total := jsonb_array_length(_s.statements);

  IF _action = 'start' THEN
    UPDATE public.quiz_sessions
    SET status = 'running', current_round = 0, round_state = 'question', round_started_at = now()
    WHERE id = _session_id AND status = 'lobby';
  ELSIF _action = 'reveal' THEN
    UPDATE public.quiz_sessions SET round_state = 'revealed'
    WHERE id = _session_id AND status = 'running';
  ELSIF _action = 'next' THEN
    IF _s.current_round + 1 < _total THEN
      UPDATE public.quiz_sessions
      SET current_round = current_round + 1, round_state = 'question', round_started_at = now()
      WHERE id = _session_id AND status = 'running';
    END IF;
  ELSIF _action = 'finish' THEN
    IF _s.status = 'finished' THEN
      RETURN _s;
    END IF;
    IF _s.mode = 'individual' THEN
      _activity := public._quiz_create_activity(_s);
      INSERT INTO public.activity_submissions (activity_id, user_id, answers, correct_count, question_count, score, max_score)
      SELECT
        _activity, p.user_id,
        COALESCE((SELECT jsonb_object_agg(a.round::text, a.answer) FROM public.quiz_answers a
                  WHERE a.session_id = _s.id AND a.user_id = p.user_id), '{}'::jsonb),
        c.correct, _total,
        CASE WHEN _total > 0 THEN round(c.correct::numeric / _total * _s.max_score, 2) ELSE 0 END,
        _s.max_score
      FROM public.quiz_players p
      CROSS JOIN LATERAL (
        SELECT COUNT(*)::int AS correct FROM public.quiz_answers a
        WHERE a.session_id = _s.id AND a.user_id = p.user_id
          AND a.answer = ((_s.statements -> a.round) ->> 'isTrue')::boolean
      ) c
      WHERE p.session_id = _s.id;
      UPDATE public.quiz_sessions SET status = 'finished', round_state = 'revealed', finished_at = now(), activity_id = _activity
      WHERE id = _session_id;
    ELSE
      RAISE EXCEPTION 'use_finish_team_quiz';
    END IF;
  ELSE
    RAISE EXCEPTION 'invalid_action';
  END IF;

  SELECT * INTO _s FROM public.quiz_sessions WHERE id = _session_id;
  RETURN _s;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.quiz_control(UUID, TEXT) FROM anon;

-- Fim do quiz por equipe: recebe a pontuação de cada equipe e lança as notas.
--   _results = [{"team_idx": 0, "points": 180, "correct": 7, "rounds": 10}, ...]
-- Nota da equipe = pontos da equipe / pontos da vencedora x nota máxima.
-- Impostor (se a dinâmica estiver ligada; só o professor sabe quem é):
--   - a equipe dele NÃO venceu (ele conseguiu atrapalhar) -> ele recebe a nota máxima;
--   - a equipe dele venceu (ele falhou) -> só ele fica com nota zero.
CREATE OR REPLACE FUNCTION public.finish_team_quiz(_session_id UUID, _results JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _s public.quiz_sessions;
  _activity UUID;
  _top NUMERIC;
BEGIN
  IF NOT public.is_quiz_teacher(_session_id) THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;
  SELECT * INTO _s FROM public.quiz_sessions WHERE id = _session_id FOR UPDATE;
  IF _s.mode <> 'team' THEN
    RAISE EXCEPTION 'invalid_action';
  END IF;

  IF _s.status <> 'finished' THEN
    CREATE TEMP TABLE _r ON COMMIT DROP AS
      SELECT (x ->> 'team_idx')::int AS team_idx,
             GREATEST(0, (x ->> 'points')::numeric) AS points,
             COALESCE((x ->> 'correct')::int, 0) AS correct,
             COALESCE((x ->> 'rounds')::int, jsonb_array_length(_s.statements)) AS rounds
      FROM jsonb_array_elements(_results) x;

    SELECT MAX(points) INTO _top FROM _r;

    _activity := public._quiz_create_activity(_s);

    INSERT INTO public.activity_submissions (activity_id, user_id, answers, correct_count, question_count, score, max_score)
    SELECT
      _activity, p.user_id,
      jsonb_build_object('team_idx', p.team_idx, 'team_points', r.points, 'impostor', p.is_impostor),
      r.correct, r.rounds,
      CASE
        WHEN _s.impostor_enabled AND p.is_impostor AND r.points < _top THEN _s.max_score
        WHEN _s.impostor_enabled AND p.is_impostor THEN 0
        WHEN _top > 0 THEN round(r.points / _top * _s.max_score, 2)
        ELSE 0
      END,
      _s.max_score
    FROM public.quiz_players p
    JOIN _r r ON r.team_idx = p.team_idx
    WHERE p.session_id = _s.id;

    UPDATE public.quiz_sessions SET status = 'finished', finished_at = now(), activity_id = _activity
    WHERE id = _session_id;
    _s.activity_id := _activity;
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'user_id', p.user_id, 'display_name', p.display_name, 'ra', p.ra,
      'team_idx', p.team_idx, 'is_impostor', p.is_impostor AND _s.impostor_enabled, 'score', sub.score, 'max_score', sub.max_score
    ) ORDER BY p.team_idx, p.display_name)
    FROM public.quiz_players p
    LEFT JOIN public.activity_submissions sub ON sub.activity_id = _s.activity_id AND sub.user_id = p.user_id
    WHERE p.session_id = _s.id
  ), '[]'::jsonb);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.finish_team_quiz(UUID, JSONB) FROM anon;
