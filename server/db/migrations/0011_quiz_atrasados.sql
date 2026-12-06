-- Quiz ao vivo: aluno que chega depois do início fica pendente até o professor aprovar.

ALTER TABLE public.quiz_players ADD COLUMN IF NOT EXISTS pending BOOLEAN NOT NULL DEFAULT false;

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
  IF app.uid() IS NULL THEN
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
    COALESCE(NULLIF(trim(u.full_name), ''), split_part(u.email, '@', 1)),
    NULLIF(upper(trim(u.ra)), '')
  INTO _name, _ra
  FROM app.users u WHERE u.id = app.uid();

  -- Garante a matrícula na turma (lista de chamada)
  IF NOT public.is_class_student(_s.class_id) THEN
    IF _ra IS NULL THEN
      RAISE EXCEPTION 'ra_required';
    END IF;
    INSERT INTO public.class_students (class_id, user_id, display_name, ra)
    VALUES (_s.class_id, app.uid(), _name, _ra)
    ON CONFLICT (class_id, user_id) DO NOTHING;
  ELSE
    SELECT display_name, COALESCE(ra, _ra) INTO _name, _ra
    FROM public.class_students WHERE class_id = _s.class_id AND user_id = app.uid();
  END IF;

  -- Chegou depois do início: entra como pendente; o professor aprova e o sistema escolhe a equipe.
  IF _s.status = 'running' AND NOT EXISTS (
    SELECT 1 FROM public.quiz_players WHERE session_id = _s.id AND user_id = app.uid()
  ) THEN
    INSERT INTO public.quiz_players (session_id, user_id, display_name, ra, team_idx, pending)
    VALUES (_s.id, app.uid(), _name, _ra, NULL, true);
    RETURN _s.id;
  END IF;

  IF _s.mode = 'team' THEN
    IF _team IS NULL THEN
      -- Já está numa equipe? mantém
      SELECT team_idx INTO _team FROM public.quiz_players WHERE session_id = _s.id AND user_id = app.uid();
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
  VALUES (_s.id, app.uid(), _name, _ra, _team)
  ON CONFLICT (session_id, user_id) DO UPDATE
    -- Troca de equipe só antes de começar
    SET team_idx = CASE WHEN _s.status = 'lobby' THEN EXCLUDED.team_idx ELSE quiz_players.team_idx END;

  RETURN _s.id;
END;
$$;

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
  SELECT * INTO _p FROM public.quiz_players WHERE session_id = _session_id AND user_id = app.uid();
  IF _s.id IS NULL OR _p.user_id IS NULL THEN
    RAISE EXCEPTION 'not_in_quiz';
  END IF;

  _total := jsonb_array_length(_s.statements);
  _st := _s.statements -> _s.current_round;

  SELECT answer INTO _my_answer FROM public.quiz_answers
  WHERE session_id = _s.id AND round = _s.current_round AND user_id = app.uid();

  -- Pontuação do aluno só conta rodadas já reveladas
  SELECT
    COUNT(*) FILTER (WHERE a.answer = ((_s.statements -> a.round) ->> 'isTrue')::boolean),
    COUNT(*)
  INTO _correct, _answered
  FROM public.quiz_answers a
  WHERE a.session_id = _s.id AND a.user_id = app.uid()
    AND (a.round < _s.current_round OR (a.round = _s.current_round AND _s.round_state = 'revealed') OR _s.status = 'finished');

  IF _s.activity_id IS NOT NULL THEN
    SELECT * INTO _sub FROM public.activity_submissions WHERE activity_id = _s.activity_id AND user_id = app.uid();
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
      'team_idx', _p.team_idx,
      'pending', _p.pending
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

-- Pendente ainda não responde.
CREATE OR REPLACE FUNCTION public._quiz_player_active(_session_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.quiz_players WHERE session_id = _session_id AND user_id = app.uid() AND NOT pending);
$$;
REVOKE EXECUTE ON FUNCTION public._quiz_player_active(UUID) FROM PUBLIC, app_anon;
GRANT EXECUTE ON FUNCTION public._quiz_player_active(UUID) TO app_user;

CREATE OR REPLACE FUNCTION public.quiz_answer(_session_id UUID, _answer BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _s public.quiz_sessions;
BEGIN
  SELECT * INTO _s FROM public.quiz_sessions WHERE id = _session_id;
  IF _s.id IS NULL OR NOT public._quiz_player_active(_session_id) THEN
    RAISE EXCEPTION 'not_in_quiz';
  END IF;
  IF _s.mode <> 'individual' OR _s.status <> 'running' OR _s.round_state <> 'question'
     OR now() > _s.round_started_at + make_interval(secs => _s.round_seconds + 2) THEN
    RAISE EXCEPTION 'round_closed';
  END IF;

  INSERT INTO public.quiz_answers (session_id, round, user_id, answer, response_ms)
  VALUES (
    _session_id, _s.current_round, app.uid(), _answer,
    GREATEST(0, round(extract(epoch FROM now() - _s.round_started_at) * 1000))::int
  )
  ON CONFLICT (session_id, round, user_id) DO NOTHING;
END;
$$;


CREATE OR REPLACE FUNCTION public.quiz_leaderboard(_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _s public.quiz_sessions;
BEGIN
  SELECT * INTO _s FROM public.quiz_sessions WHERE id = _session_id;
  IF _s.id IS NULL OR NOT (
    public.is_quiz_teacher(_session_id)
    OR EXISTS (SELECT 1 FROM public.quiz_players WHERE session_id = _session_id AND user_id = app.uid())
  ) THEN
    RAISE EXCEPTION 'not_in_quiz';
  END IF;

  RETURN COALESCE((
    WITH done AS (
      SELECT a.user_id, a.round, a.response_ms, a.answered_at,
             a.answer = ((_s.statements -> a.round) ->> 'isTrue')::boolean AS ok
      FROM public.quiz_answers a
      WHERE a.session_id = _s.id
        AND (_s.status = 'finished' OR a.round < _s.current_round
             OR (a.round = _s.current_round AND _s.round_state = 'revealed'))
    ),
    ranked AS (
      SELECT d.*,
             CASE WHEN d.ok THEN row_number() OVER (PARTITION BY d.round, d.ok ORDER BY d.response_ms NULLS LAST, d.answered_at) END AS pos
      FROM done d
    ),
    pts AS (
      SELECT r.*,
             CASE WHEN NOT r.ok THEN 0
                  WHEN r.pos = 1 THEN 10 WHEN r.pos = 2 THEN 7 WHEN r.pos = 3 THEN 4
                  WHEN r.pos = 4 THEN 2 WHEN r.pos = 5 THEN 1 ELSE 0.5 END::numeric AS points
      FROM ranked r
    ),
    agg AS (
      SELECT p.user_id, p.display_name, p.ra,
             COALESCE(SUM(x.points), 0) AS points,
             COUNT(x.user_id) FILTER (WHERE x.ok) AS correct,
             COUNT(x.user_id) AS answered,
             round(AVG(x.response_ms))::int AS avg_ms,
             (SELECT x2.response_ms FROM pts x2 WHERE x2.user_id = p.user_id ORDER BY x2.round DESC LIMIT 1) AS last_ms
      FROM public.quiz_players p
      LEFT JOIN pts x ON x.user_id = p.user_id
      WHERE p.session_id = _s.id AND NOT p.pending
      GROUP BY p.user_id, p.display_name, p.ra
    )
    SELECT jsonb_agg(jsonb_build_object(
      'user_id', user_id, 'display_name', display_name, 'ra', ra, 'points', points,
      'correct', correct, 'answered', answered, 'avg_ms', avg_ms, 'last_ms', last_ms
    ) ORDER BY points DESC, avg_ms NULLS LAST, display_name)
    FROM agg
  ), '[]'::jsonb);
END;
$$;


REVOKE EXECUTE ON FUNCTION public.join_quiz_session(TEXT, INT) FROM PUBLIC, app_anon;
GRANT EXECUTE ON FUNCTION public.join_quiz_session(TEXT, INT) TO app_user;
REVOKE EXECUTE ON FUNCTION public.quiz_state(UUID) FROM PUBLIC, app_anon;
GRANT EXECUTE ON FUNCTION public.quiz_state(UUID) TO app_user;
REVOKE EXECUTE ON FUNCTION public.quiz_answer(UUID, BOOLEAN) FROM PUBLIC, app_anon;
GRANT EXECUTE ON FUNCTION public.quiz_answer(UUID, BOOLEAN) TO app_user;
REVOKE EXECUTE ON FUNCTION public.quiz_leaderboard(UUID) FROM PUBLIC, app_anon;
GRANT EXECUTE ON FUNCTION public.quiz_leaderboard(UUID) TO app_user;

-- Ao finalizar, quem ficou pendente (não aprovado) sai da partida e não recebe nota.
CREATE OR REPLACE FUNCTION public._quiz_drop_pending()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'finished' AND OLD.status IS DISTINCT FROM 'finished' THEN
    IF NEW.activity_id IS NOT NULL THEN
      DELETE FROM public.activity_submissions
      WHERE activity_id = NEW.activity_id
        AND user_id IN (SELECT user_id FROM public.quiz_players WHERE session_id = NEW.id AND pending);
    END IF;
    DELETE FROM public.quiz_players WHERE session_id = NEW.id AND pending;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._quiz_drop_pending() FROM PUBLIC, app_anon;
DROP TRIGGER IF EXISTS quiz_drop_pending ON public.quiz_sessions;
CREATE TRIGGER quiz_drop_pending BEFORE UPDATE OF status ON public.quiz_sessions
  FOR EACH ROW EXECUTE FUNCTION public._quiz_drop_pending();
