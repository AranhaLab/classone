-- Quiz por equipe: só a equipe vencedora recebe a nota (as demais ficam com 0).
-- Impostor continua: na vencedora fica com 0; nas outras recebe a nota.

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

  IF _results IS NOT NULL AND jsonb_array_length(_results) > 0 THEN
    CREATE TEMP TABLE _r ON COMMIT DROP AS
      SELECT (x ->> 'team_idx')::int AS team_idx,
             GREATEST(0, (x ->> 'points')::numeric) AS points,
             COALESCE((x ->> 'correct')::int, 0) AS correct,
             COALESCE((x ->> 'rounds')::int, jsonb_array_length(_s.statements)) AS rounds
      FROM jsonb_array_elements(_results) x;

    SELECT MAX(points) INTO _top FROM _r;

    _activity := _s.activity_id;
    IF _activity IS NULL THEN
      _activity := public._quiz_create_activity(_s);
    ELSE
      DELETE FROM public.activity_submissions WHERE activity_id = _activity;
    END IF;

    INSERT INTO public.activity_submissions (activity_id, user_id, answers, correct_count, question_count, score, max_score)
    SELECT
      _activity, p.user_id,
      jsonb_build_object('team_idx', p.team_idx, 'team_points', r.points, 'impostor', p.is_impostor),
      r.correct, r.rounds,
      CASE
        WHEN _s.impostor_enabled AND p.is_impostor AND r.points < _top THEN _s.max_score
        WHEN _s.impostor_enabled AND p.is_impostor THEN 0
        -- Só a equipe vencedora (empate: todas as empatadas no topo) recebe a nota.
        WHEN _top > 0 AND r.points = _top THEN _s.max_score
        ELSE 0
      END,
      _s.max_score
    FROM public.quiz_players p
    JOIN _r r ON r.team_idx = p.team_idx
    WHERE p.session_id = _s.id;

    UPDATE public.quiz_sessions
    SET status = 'finished', finished_at = COALESCE(finished_at, now()), activity_id = _activity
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

REVOKE EXECUTE ON FUNCTION public.finish_team_quiz(UUID, JSONB) FROM PUBLIC, app_anon;
GRANT EXECUTE ON FUNCTION public.finish_team_quiz(UUID, JSONB) TO app_user;
