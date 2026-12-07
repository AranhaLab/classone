-- Quiz individual: só o 1º colocado do ranking recebe a nota (os demais ficam com 0).
-- 1º = mais pontos de velocidade; empate em pontos: menor tempo médio; empate nos dois: todos os empatados recebem.
-- Ninguém acertou nada: ninguém recebe.

CREATE OR REPLACE FUNCTION public._quiz_individual_winner_only()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _board JSONB;
  _top NUMERIC;
  _best INT;
BEGIN
  IF NEW.mode <> 'individual' OR NOT NEW.graded OR NEW.status <> 'finished'
     OR NEW.activity_id IS NULL OR OLD.activity_id IS NOT DISTINCT FROM NEW.activity_id THEN
    RETURN NULL;
  END IF;

  _board := public.quiz_leaderboard(NEW.id);
  SELECT MAX((x ->> 'points')::numeric) INTO _top FROM jsonb_array_elements(_board) x;
  SELECT MIN((x ->> 'avg_ms')::int) INTO _best FROM jsonb_array_elements(_board) x
  WHERE (x ->> 'points')::numeric = _top;

  UPDATE public.activity_submissions s
  SET score = CASE WHEN COALESCE(_top, 0) > 0 AND EXISTS (
        SELECT 1 FROM jsonb_array_elements(_board) x
        WHERE (x ->> 'user_id')::uuid = s.user_id
          AND (x ->> 'points')::numeric = _top
          AND (x ->> 'avg_ms')::int IS NOT DISTINCT FROM _best
      ) THEN NEW.max_score ELSE 0 END
  WHERE s.activity_id = NEW.activity_id;
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._quiz_individual_winner_only() FROM PUBLIC, app_anon;
DROP TRIGGER IF EXISTS quiz_individual_winner_only ON public.quiz_sessions;
CREATE TRIGGER quiz_individual_winner_only AFTER UPDATE ON public.quiz_sessions
  FOR EACH ROW EXECUTE FUNCTION public._quiz_individual_winner_only();
