import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/context/AuthContext';
import { AREA_LABEL, SHIFT_LABEL, isTech, StaffMember, canManageStaff, fetchStaff, termsFor } from '@/lib/institution';

export interface ClassOrg { segment: string; shift: string | null; teacher_id: string | null; area: string | null }

/** Curso ou série/ano, turno e (para a gestão) o professor responsável. Professor independente só vê a área. */
const ClassOrgFields = ({ value, onChange }: { value: ClassOrg; onChange: (v: ClassOrg) => void }) => {
  const { tenant } = useAuth();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const manage = canManageStaff(tenant?.role) && tenant?.kind !== 'independente';
  useEffect(() => { if (manage && tenant) fetchStaff(tenant.id).then(l => setStaff(l.filter(s => s.teaches))).catch(() => {}); }, [manage, tenant?.id]);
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
      {area}
      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-2 space-y-2">
          <Label htmlFor="org-seg">{t.segment}</Label>
          <Input id="org-seg" value={value.segment} onChange={e => onChange({ ...value, segment: e.target.value })} placeholder={t.segmentPlaceholder} />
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
