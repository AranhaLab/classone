import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Library, Loader2, Pencil, Plus, Trash2, Users } from 'lucide-react';
import ClassCard from '@/components/ClassCard';
import ClassEditDialog from '@/components/ClassEditDialog';
import EmptyState from '@/components/EmptyState';
import NewClassDialog from '@/components/NewClassDialog';
import TeacherLayout from '@/components/TeacherLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { ClassRoom, fetchClasses, friendlyError } from '@/lib/classService';
import {
  AREA_LABEL, CATEGORY_LABEL, Course, LEVEL_LABEL, MODALITY_LABEL, Modality, Overview, canManageStaff, deleteCourse, fetchCourses, fetchOverview, groupCourses, institutionError,
  isInstitutionView, levelsFor, saveCourse, segmentOf, termsFor,
} from '@/lib/institution';

const NONE = 'none';
const ORPHANS = 'sem-curso';
const Spinner = () => <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

/** Cadastro e edição do curso ou da série. */
const CourseDialog = ({ open, course, tenantId, kind, onClose, onSaved, onDeleted }: {
  open: boolean; course: Course | null; tenantId: string; kind?: string; onClose: () => void; onSaved: (c: Course) => void; onDeleted?: () => void;
}) => {
  const { toast } = useToast();
  const t = termsFor(kind);
  const [form, setForm] = useState<Omit<Course, 'id'>>({ name: '', modality: 'presencial', level: null, area: null });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setForm(course ? { name: course.name, modality: course.modality, level: course.level, area: course.area } : { name: '', modality: 'presencial', level: null, area: null }); }, [open, course]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); onClose(); } catch (err) { toast({ title: institutionError(err, 'Não foi possível salvar.'), variant: 'destructive' }); } finally { setBusy(false); }
  };
  const save = (e: FormEvent) => { e.preventDefault(); run(async () => { onSaved(await saveCourse(tenantId, course?.id ?? null, { ...form, name: form.name.trim() })); toast({ title: 'Cadastro salvo' }); }); };
  const remove = () => {
    if (course && window.confirm(`Excluir ${course.name}? Só é possível quando não há turmas dentro.`)) run(async () => { await deleteCourse(tenantId, course.id); toast({ title: 'Cadastro excluído' }); onDeleted?.(); });
  };

  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <form onSubmit={save}>
          <DialogHeader>
            <DialogTitle>{course ? `Editar ${t.segment.toLowerCase()}` : t.newSegment}</DialogTitle>
            <DialogDescription>As turmas e disciplinas ficam dentro.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-5">
            <div className="space-y-2"><Label htmlFor="co-name">Nome</Label><Input id="co-name" autoFocus value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder={t.segmentPlaceholder} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Modalidade</Label>
                <Select value={form.modality} onValueChange={v => setForm(f => ({ ...f, modality: v as Modality }))}>
                  <SelectTrigger aria-label="Modalidade"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(MODALITY_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{segmentOf(kind) === 'basico' ? 'Etapa' : 'Nível'}</Label>
                <Select value={form.level || NONE} onValueChange={v => setForm(f => ({ ...f, level: v === NONE ? null : v }))}>
                  <SelectTrigger aria-label="Nível"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value={NONE}>Não informado</SelectItem>{levelsFor(kind).map(k => <SelectItem key={k} value={k}>{LEVEL_LABEL[k]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            {segmentOf(kind) !== 'basico' && (
              <div className="space-y-2">
                <Label>Área</Label>
                <Select value={form.area || NONE} onValueChange={v => setForm(f => ({ ...f, area: v === NONE ? null : v }))}>
                  <SelectTrigger aria-label="Área"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value={NONE}>Não definida</SelectItem>{Object.entries(AREA_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Sugerida para as turmas novas. Cada turma pode ter a sua.</p>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            {course ? <Button type="button" variant="ghost" className="gap-2 text-danger" disabled={busy} onClick={remove}><Trash2 className="h-4 w-4" /> Excluir</Button> : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
              <Button type="submit" disabled={busy || !form.name.trim()} className="gap-2">{busy && <Loader2 className="h-4 w-4 animate-spin" />} Salvar</Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

/** Cursos (superior, por modalidade) ou séries (escola, por etapa). */
const CoursesPage = () => {
  const { tenant } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const allowed = isInstitutionView(tenant);
  useEffect(() => { if (tenant && allowed) fetchOverview(tenant.id).then(setData).catch(err => setError(institutionError(err, 'Não foi possível carregar.'))); }, [tenant?.id, allowed]);
  if (!tenant) return null;
  if (!allowed) return <Navigate to="/turmas" replace />;
  const t = termsFor(tenant.kind);
  const manage = canManageStaff(tenant.role);
  const orphans = data?.classes.filter(c => !c.course_id).length ?? 0;
  const newButton = manage && <Button onClick={() => setCreating(true)} className="gap-2 font-display"><Plus className="h-4 w-4" /> {t.newSegment}</Button>;

  return (
    <TeacherLayout title={t.segments} subtitle="Abra para ver as disciplinas e turmas de dentro." actions={newButton}>
      {error ? <EmptyState icon={Library} title="Indisponível" description={error} /> : !data ? <Spinner /> : data.courses.length + orphans === 0 ? (
        <EmptyState icon={Library} title="Nada cadastrado ainda" description={`Comece por aqui: ${t.newSegment.toLowerCase()}, depois as turmas dentro.`} action={newButton} />
      ) : (
        <div className="space-y-8">
          {groupCourses(data.courses, tenant.kind).map(g => (
            <section key={g.label} aria-label={g.label}>
              <h2 className="mb-3 font-display text-lg font-bold">{g.label}</h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {g.items.map(c => (
                  <Link key={c.id} to={`/cursos/${c.id}`} className="group rounded-xl border border-border bg-card p-5 transition-transform hover:-translate-y-0.5 hover:shadow-lg">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-lg font-semibold">{c.name}</p>
                        <p className="text-sm text-muted-foreground">{[c.level && LEVEL_LABEL[c.level], c.area && AREA_LABEL[c.area]].filter(Boolean).join(' · ') || MODALITY_LABEL[c.modality]}</p>
                      </div>
                      <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary" />
                    </div>
                    <p className="mt-4 text-xs text-muted-foreground">{c.classes} turma{c.classes === 1 ? '' : 's'} · {c.students} aluno{c.students === 1 ? '' : 's'} · {c.teachers} professor{c.teachers === 1 ? '' : 'es'}</p>
                  </Link>
                ))}
              </div>
            </section>
          ))}
          {orphans > 0 && <Link to={`/cursos/${ORPHANS}`} className="flex items-center justify-between rounded-xl border border-dashed border-border px-5 py-4 text-sm hover:border-primary">{t.noSegment}: {orphans} turma{orphans === 1 ? '' : 's'} <ChevronRight className="h-4 w-4" /></Link>}
        </div>
      )}
      <CourseDialog open={creating} course={null} tenantId={tenant.id} kind={tenant.kind} onClose={() => setCreating(false)} onSaved={c => navigate(`/cursos/${c.id}`)} />
    </TeacherLayout>
  );
};

export default CoursesPage;

/** Turmas de um curso ou série, separadas pela categoria da disciplina. */
export const CourseDetailPage = () => {
  const { courseId = '' } = useParams();
  const { tenant } = useAuth();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRoom | null>(null);
  const allowed = isInstitutionView(tenant);
  const load = useCallback(() => {
    if (!tenant || !allowed) return;
    Promise.all([fetchCourses(tenant.id), fetchClasses(tenant.id)]).then(([co, cl]) => { setClasses(cl); setCourses(co); }).catch(err => setError(friendlyError(err, 'Não foi possível carregar.')));
  }, [tenant?.id, allowed]);
  useEffect(() => { load(); }, [load]);
  if (!tenant) return null;
  if (!allowed) return <Navigate to="/turmas" replace />;

  const t = termsFor(tenant.kind);
  const manage = canManageStaff(tenant.role);
  const back = <Link to="/cursos" className="inline-flex items-center gap-1 hover:text-primary"><ArrowLeft className="h-3.5 w-3.5" /> {t.segments}</Link>;
  if (error) return <TeacherLayout title={t.segment} subtitle={back}><EmptyState icon={Library} title="Indisponível" description={error} /></TeacherLayout>;
  if (!courses) return <TeacherLayout><Spinner /></TeacherLayout>;
  const course = courses.find(c => c.id === courseId) ?? null;
  if (!course && courseId !== ORPHANS) return <TeacherLayout title={t.segment} subtitle={back}><EmptyState icon={Library} title="Não encontrado" description="Este cadastro não existe mais." /></TeacherLayout>;

  const mine = classes.filter(c => (c.course_id ?? null) === (course?.id ?? null));
  const active = mine.filter(c => !c.archived);
  const archived = mine.filter(c => c.archived);
  const groups = [...Object.keys(CATEGORY_LABEL), null]
    .map(k => ({ label: k ? CATEGORY_LABEL[k] : 'Categoria não definida', items: active.filter(c => (c.category ?? null) === k) }))
    .filter(g => g.items.length > 0);

  return (
    <TeacherLayout
      title={course?.name ?? t.noSegment}
      subtitle={<span className="flex flex-wrap items-center gap-x-2">{back}{course && <><span>·</span><span>{[MODALITY_LABEL[course.modality], course.level && LEVEL_LABEL[course.level], course.area && AREA_LABEL[course.area]].filter(Boolean).join(' · ')}</span></>}</span>}
      actions={manage && (
        <>
          {course && <Button variant="outline" className="gap-2" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Editar {t.segment.toLowerCase()}</Button>}
          <Button className="gap-2 font-display" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Nova turma</Button>
        </>
      )}
    >
      {mine.length === 0 ? (
        <EmptyState icon={Users} title="Nenhuma turma aqui ainda" description="Crie a turma da primeira disciplina e escolha o professor." action={manage && <Button className="gap-2" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Criar turma</Button>} />
      ) : (
        <div className="space-y-8">
          {groups.map(g => (
            <section key={g.label} aria-label={g.label}>
              {(groups.length > 1 || g.label !== 'Categoria não definida') && <h2 className="mb-3 font-display text-lg font-bold">{g.label}</h2>}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {g.items.map(c => <ClassCard key={c.id} classRoom={c} showTeacher onEdit={manage ? () => setEditingClass(c) : undefined} />)}
              </div>
            </section>
          ))}
          {archived.length > 0 && (
            <section aria-label="Arquivadas">
              <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Arquivadas</h2>
              <div className="flex flex-wrap gap-2">{archived.map(c => <Link key={c.id} to={`/turmas/${c.id}`} className="rounded-lg border border-border px-3 py-1.5 text-sm hover:border-primary">{c.name} · {c.school_year}</Link>)}</div>
            </section>
          )}
        </div>
      )}
      <NewClassDialog open={creating} onOpenChange={setCreating} course={course} />
      <ClassEditDialog classRoom={editingClass} onClose={() => setEditingClass(null)} onSaved={load} onDeleted={load} />
      <CourseDialog open={editing} course={course} tenantId={tenant.id} kind={tenant.kind} onClose={() => setEditing(false)} onSaved={load} onDeleted={() => navigate('/cursos', { replace: true })} />
    </TeacherLayout>
  );
};
