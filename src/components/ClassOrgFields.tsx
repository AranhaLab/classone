import { useEffect, useState } from 'react';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/context/AuthContext';
import { AREA_LABEL, CATEGORY_LABEL, Course, MODALITY_LABEL, SHIFT_LABEL, isTech, StaffMember, canManageStaff, fetchCourses, fetchStaff, termsFor } from '@/lib/institution';

export interface ClassOrg { course_id: string | null; category: string | null; shift: string | null; teacher_id: string | null; area: string | null }
export const EMPTY_ORG: ClassOrg = { course_id: null, category: null, shift: null, teacher_id: null, area: null };

/** Curso ou série, categoria da disciplina, turno e (para a gestão) o professor responsável. Professor independente só vê a área. */
const ClassOrgFields = ({ value, onChange }: { value: ClassOrg; onChange: (v: ClassOrg) => void }) => {
  const { tenant } = useAuth();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const manage = canManageStaff(tenant?.role) && tenant?.kind !== 'independente';
  useEffect(() => { if (manage && tenant) fetchStaff(tenant.id).then(l => setStaff(l.filter(s => s.teaches))).catch(() => {}); }, [manage, tenant?.id]);
  const [courses, setCourses] = useState<Course[]>([]);
  const inInstitution = !!tenant && tenant.kind !== 'independente';
  useEffect(() => { if (inInstitution && tenant) fetchCourses(tenant.id).then(setCourses).catch(() => {}); }, [inInstitution, tenant?.id]);
  if (!tenant) return null;
  const t = termsFor(tenant.kind);
  const NONE = 'none';
  const area = (
    <div className="space-y-2">
      <Label>Área</Label>
      <Select value={value.area || NONE} onValueChange={v => onChange({ ...value, area: v === NONE ? null : v })}>
        <SelectTrigger aria-label="Área"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value={NONE}>Não definida</SelectItem>{Object.entries(AREA_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
      </Select>
      {isTech(value.area) && <p className="text-xs text-muted-foreground">Libera questões de código e banco de dados (SQL, MongoDB, Python, JavaScript, web) nas atividades e provas.</p>}
    </div>
  );
  if (tenant.kind === 'independente') return area;
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label>{t.segment}</Label>
        <Select value={value.course_id || NONE} onValueChange={v => { if (!v) return; /* o Select avisa vazio enquanto a lista carrega */ const co = courses.find(c => c.id === v); onChange({ ...value, course_id: co?.id ?? null, area: value.area || co?.area || null }); }}>
          <SelectTrigger aria-label={t.segment}><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value={NONE}>{t.noSegment}</SelectItem>{courses.map(c => <SelectItem key={c.id} value={c.id}>{c.name}{c.modality !== 'presencial' && ` (${MODALITY_LABEL[c.modality]})`}</SelectItem>)}</SelectContent>
        </Select>
        {courses.length === 0 && <p className="text-xs text-muted-foreground">Nenhum cadastro ainda. A gestão cria em {t.segments}.</p>}
      </div>
      {area}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label>Categoria da disciplina</Label>
          <Select value={value.category || NONE} onValueChange={v => onChange({ ...value, category: v === NONE ? null : v })}>
            <SelectTrigger aria-label="Categoria da disciplina"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value={NONE}>Não definida</SelectItem>{Object.entries(CATEGORY_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Turno</Label>
          <Select value={value.shift || NONE} onValueChange={v => onChange({ ...value, shift: v === NONE ? null : v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value={NONE}>—</SelectItem>{Object.entries(SHIFT_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      {manage && staff.length > 0 && (
        <div className="space-y-2">
          <Label>Professor responsável</Label>
          <Select value={value.teacher_id || NONE} onValueChange={v => onChange({ ...value, teacher_id: v === NONE ? null : v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value={NONE}>Sem professor</SelectItem>{staff.map(s => <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
};

export default ClassOrgFields;
