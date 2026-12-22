import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import ClassOrgFields, { ClassOrg, EMPTY_ORG } from '@/components/ClassOrgFields';
import PeriodConfigFields from '@/components/PeriodConfigFields';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { ClassRoom, createClass, friendlyError } from '@/lib/classService';
import { Course, canManageStaff } from '@/lib/institution';
import type { PeriodKind } from '@/lib/periods';

interface Props { open: boolean; onOpenChange: (o: boolean) => void; /** Curso já escolhido (tela do curso). */ course?: Course | null }

const NewClassDialog = ({ open, onOpenChange, course }: Props) => {
  const { tenant } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', subject: '', school_year: String(new Date().getFullYear()) });
  const [pk, setPk] = useState<{ kind: PeriodKind | null; count: number | null }>({ kind: 'trimestre', count: 2 });
  const [org, setOrg] = useState<ClassOrg>(EMPTY_ORG);
  useEffect(() => { if (open && course) setOrg(o => ({ ...o, course_id: course.id, area: o.area || course.area })); }, [open, course]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!tenant || !form.name.trim()) return;
    setSaving(true);
    try {
      const created = await createClass({
        tenant_id: tenant.id,
        name: form.name.trim(),
        subject: form.subject.trim() || undefined,
        school_year: Number(form.school_year) || new Date().getFullYear(),
        period_kind: pk.kind,
        period_count: pk.kind ? pk.count : null,
        course_id: org.course_id,
        category: org.category,
        shift: org.shift as ClassRoom['shift'],
        area: org.area,
        teacher_id: canManageStaff(tenant.role) && tenant.kind !== 'independente' ? org.teacher_id : undefined,
      });
      toast({ title: 'Turma criada!' });
      onOpenChange(false);
      navigate(`/turmas/${created.id}`);
    } catch (err) {
      toast({ title: friendlyError(err, 'Erro ao criar turma'), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <form onSubmit={handleCreate}>
          <DialogHeader>
            <DialogTitle>Nova turma</DialogTitle>
            <DialogDescription>Os alunos entram pelo QR Code gerado para a turma.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-5">
            <div className="space-y-2">
              <Label htmlFor="class-name">Nome da turma</Label>
              <Input id="class-name" autoFocus placeholder="Ex: 3º ano B" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-2">
                <Label htmlFor="class-subject">Disciplina</Label>
                <Input id="class-subject" placeholder="Ex: Banco de Dados" value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="class-year">Ano letivo</Label>
                <Input id="class-year" type="number" value={form.school_year} onChange={e => setForm(f => ({ ...f, school_year: e.target.value }))} />
              </div>
            </div>
            <ClassOrgFields value={org} onChange={setOrg} />
            <PeriodConfigFields kind={pk.kind} count={pk.count} onChange={(kind, count) => setPk({ kind, count })} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving || !form.name.trim()} className="gap-2">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Criar turma
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default NewClassDialog;
