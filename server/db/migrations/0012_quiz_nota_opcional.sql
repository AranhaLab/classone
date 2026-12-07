-- Quiz: "vale nota?" e o valor da nota (vencedora no quiz por equipe; nota máxima no individual).
ALTER TABLE public.quizzes ADD COLUMN IF NOT EXISTS graded BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.quizzes ADD COLUMN IF NOT EXISTS max_score NUMERIC NOT NULL DEFAULT 10 CHECK (max_score > 0);
ALTER TABLE public.quiz_sessions ADD COLUMN IF NOT EXISTS graded BOOLEAN NOT NULL DEFAULT true;

-- Quiz sem nota: ao finalizar não fica atividade nem nota na turma.
CREATE OR REPLACE FUNCTION public._quiz_drop_ungraded()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT NEW.graded AND NEW.activity_id IS NOT NULL THEN
    DELETE FROM public.activities WHERE id = NEW.activity_id;
    NEW.activity_id := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._quiz_drop_ungraded() FROM PUBLIC, app_anon;
DROP TRIGGER IF EXISTS quiz_drop_ungraded ON public.quiz_sessions;
CREATE TRIGGER quiz_drop_ungraded BEFORE UPDATE ON public.quiz_sessions
  FOR EACH ROW EXECUTE FUNCTION public._quiz_drop_ungraded();
