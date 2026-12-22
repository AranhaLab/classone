-- Curso (superior) ou série (básico) deixa de ser texto livre na turma e vira cadastro da instituição.
CREATE TABLE public.courses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (btrim(name) <> ''),
  modality TEXT NOT NULL DEFAULT 'presencial' CHECK (modality IN ('presencial', 'ead', 'hibrido')),
  level TEXT CHECK (level IN ('infantil', 'fundamental1', 'fundamental2', 'medio', 'tecnico', 'livre', 'bacharelado', 'licenciatura', 'tecnologo', 'pos')),
  area TEXT CHECK (area IN
    ('tecnologia', 'exatas', 'engenharias', 'humanas', 'linguagens', 'natureza', 'saude', 'negocios', 'direito', 'educacao', 'artes', 'outra')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
-- O mesmo curso pode existir presencial e EAD.
CREATE UNIQUE INDEX courses_name_key ON public.courses(tenant_id, lower(name), modality);

ALTER TABLE public.classes ADD COLUMN course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL;
ALTER TABLE public.classes ADD COLUMN category TEXT CHECK (category IN ('obrigatoria', 'optativa', 'eletiva', 'estagio', 'tcc', 'extensao'));
CREATE INDEX classes_course_idx ON public.classes(course_id);

-- Leitura por quem é da instituição; escrita só pela API (confere o cargo).
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.courses TO app_user;
CREATE POLICY "Members read courses" ON public.courses FOR SELECT TO app_user USING (public.is_tenant_member(tenant_id));

-- Aproveita o texto que as turmas já tinham.
INSERT INTO public.courses (tenant_id, name, area)
SELECT c.tenant_id, min(btrim(c.segment)), CASE WHEN count(DISTINCT c.area) = 1 THEN min(c.area) END
FROM public.classes c JOIN public.tenants t ON t.id = c.tenant_id AND t.kind <> 'independente'
WHERE btrim(COALESCE(c.segment, '')) <> '' GROUP BY c.tenant_id, lower(btrim(c.segment));
UPDATE public.classes c SET course_id = co.id, segment = co.name FROM public.courses co
WHERE co.tenant_id = c.tenant_id AND lower(co.name) = lower(btrim(c.segment));

-- O curso tem de ser da mesma instituição; classes.segment acompanha o nome dele (impressão, listas).
CREATE FUNCTION public._class_course() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.course_id IS NOT NULL THEN
    SELECT name INTO NEW.segment FROM public.courses WHERE id = NEW.course_id AND tenant_id = NEW.tenant_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'invalid_course'; END IF;
  ELSIF TG_OP = 'UPDATE' AND OLD.course_id IS NOT NULL THEN
    NEW.segment := NULL;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER class_course BEFORE INSERT OR UPDATE OF course_id, segment, tenant_id ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public._class_course();

CREATE FUNCTION public._course_renamed() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.classes SET segment = NEW.name WHERE course_id = NEW.id;
  RETURN NULL;
END;
$$;
CREATE TRIGGER course_renamed AFTER UPDATE OF name ON public.courses
  FOR EACH ROW WHEN (NEW.name IS DISTINCT FROM OLD.name) EXECUTE FUNCTION public._course_renamed();

REVOKE ALL ON FUNCTION public._class_course(), public._course_renamed() FROM PUBLIC;
