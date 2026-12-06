-- Quiz individual: pontuação por velocidade (desempate) e ranking.
-- Em cada pergunta, entre quem acertou, os 5 mais rápidos ganham 10, 7, 4, 2 e 1
-- pontos; os demais que acertaram ganham 0,5. Errou ou não respondeu: 0.
-- A nota da atividade continua sendo acertos ÷ perguntas × nota máxima.

ALTER TABLE public.quiz_answers ADD COLUMN IF NOT EXISTS response_ms INT;

-- Resposta do aluno: vale a primeira (não dá para trocar, por causa do tempo).
CREATE OR REPLACE FUNCTION public.quiz_answer(_session_id UUID, _answer BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _s public.quiz_sessions;
BEGIN
  SELECT * INTO _s FROM public.quiz_sessions WHERE id = _session_id;
  IF _s.id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.quiz_players WHERE session_id = _session_id AND user_id = app.uid()
  ) THEN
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

-- Ranking da partida (professor e alunos da partida). Só conta perguntas já reveladas.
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
      WHERE p.session_id = _s.id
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

REVOKE EXECUTE ON FUNCTION public.quiz_answer(UUID, BOOLEAN) FROM PUBLIC, app_anon;
GRANT EXECUTE ON FUNCTION public.quiz_answer(UUID, BOOLEAN) TO app_user;
REVOKE EXECUTE ON FUNCTION public.quiz_leaderboard(UUID) FROM PUBLIC, app_anon;
GRANT EXECUTE ON FUNCTION public.quiz_leaderboard(UUID) TO app_user;
