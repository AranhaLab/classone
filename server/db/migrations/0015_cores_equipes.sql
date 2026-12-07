-- Cor escolhida para cada equipe (índice da paleta de 8 cores, na ordem das equipes).
ALTER TABLE public.quizzes ADD COLUMN IF NOT EXISTS team_colors JSONB NOT NULL DEFAULT '[]'::jsonb;
