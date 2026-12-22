import { FormEvent, useEffect, useState } from 'react';
import { Archive, ArchiveRestore, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { ClassRoom, deleteClass, friendlyError, updateClass } from '@/lib/classService';
import PeriodConfigFields from '@/components/PeriodConfigFields';
import ClassOrgFields, { ClassOrg, EMPTY_ORG } from '@/components/ClassOrgFields';
import type { PeriodKind } from '@/lib/periods';

interface Props {
  classRoom: ClassRoom | null;
  onClose: () => void;
  onSaved: (c: ClassRoom) => void;
  onDeleted: (id: string) => void;
}

/** Editar nome, disciplina e ano; arquivar/reativar; excluir (digitando o nome para confirmar). */
const ClassEditDialog = ({ classRoom, onClose, onSaved, onDeleted }: Props) => {
  const { toast } = useToast();
  const [form, setForm] = useState({ name: '', subject: '', school_year: '' });
  const [pk, setPk] = useState<{ kind: PeriodKind | null; count: number | null }>({ kind: null, count: null });
  const [org, setOrg] = useState<ClassOrg>(EMPTY_ORG);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmName, setConfirmName] = useState('');

  useEffect(() => {
    if (classRoom) {
      setForm({ name: classRoom.name, subject: classRoom.subject ?? '', school_year: String(classRoom.school_year) });
      setPk({ kind: classRoom.period_kind ?? null, count: classRoom.period_count ?? null });
      setOrg({ course_id: classRoom.course_id ?? null, category: classRoom.category ?? null, shift: classRoom.shift ?? null, teacher_id: classRoom.teacher_id ?? null, area: classRoom.area ?? null });
    }
    setDeleting(false);
    setConfirmName('');
  }, [classRoom]);

  if (!classRoom) return null;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (err) { toast({ title: friendlyError(err, 'Não foi possível concluir'), variant: 'destructive' }); } finally { setBusy(null); }
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    run('save', async () => {
      const patch = { name: form.name.trim(), subject: form.subject.trim() || null, school_year: Number(form.school_year) || classRoom.school_year, period_kind: pk.kind, period_count: pk.kind ? pk.count : null, course_id: org.course_id, category: org.category, shift: org.shift, teacher_id: org.teacher_id, area: org.area };
      await updateClass(classRoom.id, patch as any);
      onSaved({ ...classRoom, ...patch } as ClassRoom);
      toast({ title: 'Turma atualizada' });
      onClose();
    });
  };

  const toggleArchive = () => run('archive', async () => {
    await updateClass(classRoom.id, { archived: !classRoom.archived });
    onSaved({ ...classRoom, archived: !classRoom.archived });
    toast({ title: classRoom.archived ? 'Turma reativada' : 'Turma arquivada' });
    onClose();
  });

  const remove = () => run('delete', async () => {
    await deleteClass(classRoom.id);
    toast({ title: 'Turma excluída' });
    onDeleted(classRoom.id);
    onClose();
  });

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <form onSubmit={save}>
          <DialogHeader>
            <DialogTitle>Editar turma</DialogTitle>
            <DialogDescription>O código e o QR Code da turma continuam os mesmos.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-5">
            <div className="space-y-2">
              <Label htmlFor="edit-class-name">Nome da turma</Label>
              <Input id="edit-class-name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-2">
                <Label htmlFor="edit-class-subject">Disciplina</Label>
                <Input id="edit-class-subject" value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-class-year">Ano letivo</Label>
                <Input id="edit-class-year" type="number" value={form.school_year} onChange={e => setForm(f => ({ ...f, school_year: e.target.value }))} />
              </div>
            </div>
            <ClassOrgFields value={org} onChange={setOrg} />
            <PeriodConfigFields kind={pk.kind} count={pk.count} onChange={(kind, count) => setPk({ kind, count })} />
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            <Button type="button" variant="outline" className="gap-2 bg-transparent" disabled={!!busy} onClick={toggleArchive}>
              {classRoom.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
              {classRoom.archived ? 'Reativar' : 'Arquivar'}
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
              <Button type="submit" disabled={!!busy || !form.name.trim()} className="gap-2">
                {busy === 'save' && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
              </Button>
            </div>
          </DialogFooter>
        </form>

        <div className="mt-2 rounded-xl border border-danger/50 p-4">
          {!deleting ? (
            <button type="button" onClick={() => setDeleting(true)} className="flex items-center gap-2 text-sm font-semibold text-danger">
              <Trash2 className="h-4 w-4" /> Excluir turma
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-sm">
                Isso apaga <strong>de vez</strong> a turma, os vínculos dos alunos, as atividades, as notas, a chamada e os quizzes dela.
                As contas dos alunos continuam. Se for só para esconder, use <strong>Arquivar</strong>.
              </p>
              <Label htmlFor="confirm-class-name" className="text-xs">Digite <strong>{classRoom.name}</strong> para confirmar</Label>
              <Input id="confirm-class-name" value={confirmName} onChange={e => setConfirmName(e.target.value)} autoComplete="off" />
              <div className="flex gap-2">
                <Button type="button" variant="destructive" disabled={confirmName.trim() !== classRoom.name || !!busy} onClick={remove} className="gap-2">
                  {busy === 'delete' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Excluir definitivamente
                </Button>
                <Button type="button" variant="ghost" onClick={() => { setDeleting(false); setConfirmName(''); }}>Cancelar</Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ClassEditDialog;
