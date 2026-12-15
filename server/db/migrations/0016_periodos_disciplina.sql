-- Divisão da disciplina (turma) em períodos: bimestres, trimestres, semestres ou módulos.
-- Sem divisão (NULL): as notas seguem a divisão por data, como antes.
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS period_kind TEXT
  CHECK (period_kind IN ('bimestre', 'trimestre', 'semestre', 'modulo', 'etapa'));
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS period_count INT CHECK (period_count BETWEEN 1 AND 12);

-- Período (1..n) de cada atividade e quiz dentro da disciplina.
ALTER TABLE public.activities ADD COLUMN IF NOT EXISTS period INT CHECK (period BETWEEN 1 AND 12);
ALTER TABLE public.quizzes ADD COLUMN IF NOT EXISTS period INT CHECK (period BETWEEN 1 AND 12);
ALTER TABLE public.quiz_sessions ADD COLUMN IF NOT EXISTS period INT CHECK (period BETWEEN 1 AND 12);

-- A atividade criada por um quiz ao vivo herda o período da partida.
CREATE OR REPLACE FUNCTION public._activity_period_from_quiz()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.period IS NULL AND NEW.quiz_session_id IS NOT NULL THEN
    SELECT period INTO NEW.period FROM public.quiz_sessions WHERE id = NEW.quiz_session_id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._activity_period_from_quiz() FROM PUBLIC, app_anon;
DROP TRIGGER IF EXISTS activity_period_from_quiz ON public.activities;
CREATE TRIGGER activity_period_from_quiz BEFORE INSERT ON public.activities
  FOR EACH ROW EXECUTE FUNCTION public._activity_period_from_quiz();
