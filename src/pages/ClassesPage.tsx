import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Archive, ChevronRight, Loader2, Pencil, Plus, QrCode, Users } from 'lucide-react';
import ClassEditDialog from '@/components/ClassEditDialog';
import PeriodConfigFields from '@/components/PeriodConfigFields';
import { AREA_LABEL, canManageStaff, canViewOverview } from '@/lib/institution';
import ClassOrgFields, { ClassOrg } from '@/components/ClassOrgFields';
import { PeriodKind, periodSummary } from '@/lib/periods';
import TeacherLayout from '@/components/TeacherLayout';
import EmptyState from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { ClassRoom, createClass, fetchClasses, friendlyError } from '@/lib/classService';

const ClassesPage = () => {
  const { tenant } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ClassRoom | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', subject: '', school_year: String(new Date().getFullYear()) });
  const [pk, setPk] = useState<{ kind: PeriodKind | null; count: number | null }>({ kind: 'trimestre', count: 2 });
  const [org, setOrg] = useState<ClassOrg>({ segment: '', shift: null, teacher_id: null, area: null });

  useEffect(() => {
    if (!tenant) return;
    setLoading(true);
    fetchClasses(tenant.id)
      .then(setClasses)
      .catch(err => setError(friendlyError(err, 'Não foi possível carregar as turmas.')))
      .finally(() => setLoading(false));
  }, [tenant?.id]);

  // A gestão vê as turmas de todos; o card mostra de quem é cada uma.
  const showTeacher = canViewOverview(tenant?.role) && tenant?.kind !== 'independente';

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
        segment: org.segment.trim() || null,
        shift: org.shift as ClassRoom['shift'],
        area: org.area,
        teacher_id: canManageStaff(tenant.role) && tenant.kind !== 'independente' ? org.teacher_id : undefined,
      });
      toast({ title: 'Turma criada!' });
      setOpen(false);
      navigate(`/turmas/${created.id}`);
    } catch (err) {
      toast({ title: friendlyError(err, 'Erro ao criar turma'), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const active = classes.filter(c => !c.archived);
  const archived = classes.filter(c => c.archived);

  return (
    <TeacherLayout
      title="Turmas"
      subtitle="Crie a turma e, dentro dela, organize atividades, gamificação e notas."
      actions={
        <Button onClick={() => setOpen(true)} className="gap-2 font-display">
          <Plus className="w-4 h-4" /> Nova turma
        </Button>
      }
    >
      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>
      ) : error ? (
        <EmptyState icon={Users} title="Turmas indisponíveis" description={error} />
      ) : active.length === 0 && archived.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Nenhuma turma ainda"
          description="Comece criando sua primeira turma. Depois é só mostrar o QR Code para os alunos entrarem."
          action={<Button onClick={() => setOpen(true)} className="gap-2"><Plus className="w-4 h-4" /> Criar turma</Button>}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {active.map(c => (
              <Link
                key={c.id}
                to={`/turmas/${c.id}`}
                className="group rounded-xl border border-border bg-card p-5 transition-transform hover:-translate-y-0.5 hover:shadow-lg"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display font-semibold text-lg truncate">{c.name}</p>
                    <p className="text-sm text-muted-foreground truncate">{c.subject || 'Sem disciplina'} · {c.school_year} · {periodSummary(c)}</p>
                    {c.area && <p className="mt-0.5 truncate text-xs text-muted-foreground">{AREA_LABEL[c.area]}</p>}
                    {showTeacher && <p className="mt-0.5 truncate text-xs font-medium text-primary">{c.teacher_name ? `Prof. ${c.teacher_name}` : 'Sem professor'}</p>}
                  </div>
                  <button
                    type="button"
                    aria-label={`Editar ${c.name}`}
                    title="Editar, arquivar ou excluir"
                    onClick={e => { e.preventDefault(); e.stopPropagation(); setEditing(c); }}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-primary"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary shrink-0 mt-1.5" />
                </div>
                <div className="mt-5 flex items-center gap-2 text-xs text-muted-foreground">
                  <QrCode className="w-3.5 h-3.5 text-primary" />
                  Código <span className="font-mono font-semibold tracking-widest text-foreground">{c.join_code}</span>
                </div>
              </Link>
            ))}
          </div>

          {archived.length > 0 && (
            <div className="mt-10">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground mb-3">
                <Archive className="w-4 h-4" /> Arquivadas
              </h2>
              <div className="flex flex-wrap gap-2">
                {archived.map(c => (
                  <span key={c.id} className="inline-flex items-center rounded-lg border border-border text-sm hover:border-primary">
                    <Link to={`/turmas/${c.id}`} className="px-3 py-1.5">{c.name} · {c.school_year}</Link>
                    <button type="button" aria-label={`Editar ${c.name}`} onClick={() => setEditing(c)} className="border-l border-border px-2 py-1.5 text-muted-foreground hover:text-primary">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <ClassEditDialog
        classRoom={editing}
        onClose={() => setEditing(null)}
        onSaved={c => {
          setClasses(prev => prev.map(x => (x.id === c.id ? c : x)));
          if (tenant) fetchClasses(tenant.id).then(setClasses).catch(() => {}); // traz o nome do professor novo
        }}
        onDeleted={id => setClasses(prev => prev.filter(x => x.id !== id))}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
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
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={saving || !form.name.trim()} className="gap-2">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />} Criar turma
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </TeacherLayout>
  );
};

export default ClassesPage;
