-- Conta de aluno com RA + senha: o RA fica no cadastro (raw_user_meta_data->>'ra'),
-- então ao entrar numa turma pelo QR Code ele não precisa digitar o RA de novo.
-- Depende de 20261205140000_chamada.sql
--
-- Requisito no Auth: confirmação de e-mail desligada (GOTRUE_MAILER_AUTOCONFIRM=true),
-- porque o login do aluno usa um e-mail técnico gerado a partir do RA.

CREATE OR REPLACE FUNCTION public.join_class(_code TEXT, _display_name TEXT DEFAULT NULL, _ra TEXT DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _class_id UUID;
  _name TEXT;
  _clean_ra TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT id INTO _class_id FROM public.classes
  WHERE join_code = upper(trim(_code)) AND NOT archived;

  IF _class_id IS NULL THEN
    RAISE EXCEPTION 'class_not_found';
  END IF;

  SELECT
    COALESCE(
      NULLIF(trim(_display_name), ''),
      NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
      split_part(u.email, '@', 1)
    ),
    COALESCE(
      NULLIF(upper(trim(_ra)), ''),
      NULLIF(upper(trim(u.raw_user_meta_data->>'ra')), '')
    )
  INTO _name, _clean_ra
  FROM auth.users u WHERE u.id = auth.uid();

  IF _clean_ra IS NULL THEN
    RAISE EXCEPTION 'ra_required';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.class_students
    WHERE class_id = _class_id AND upper(ra) = _clean_ra AND user_id <> auth.uid()
  ) THEN
    RAISE EXCEPTION 'ra_in_use';
  END IF;

  INSERT INTO public.class_students (class_id, user_id, display_name, ra)
  VALUES (_class_id, auth.uid(), _name, _clean_ra)
  ON CONFLICT (class_id, user_id) DO UPDATE
    SET display_name = EXCLUDED.display_name,
        ra = EXCLUDED.ra;

  RETURN _class_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.join_class(TEXT, TEXT, TEXT) FROM anon;
