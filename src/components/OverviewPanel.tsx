import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, ChevronDown, Library, Loader2 } from 'lucide-react';
import AnimatedNumber from '@/components/AnimatedNumber';
import EmptyState from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { formatGrade, gradeTone } from '@/lib/grades';
import {
  CATEGORY_LABEL, CourseSummary, LEVEL_LABEL, MODALITY_LABEL, Overview, SHIFT_LABEL, fetchOverview, formatHours, groupCourses, institutionError, segmentOf, termsFor,
} from '@/lib/institution';

const pct = (v: number | null | undefined) => (v === null || v === undefined ? null : Math.round(v * 100));
const attTone = (v: number | null) => (v === null ? '' : v >= 75 ? 'text-success' : v >= 60 ? 'text-primary' : 'text-destructive');
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type ClassRow = Overview['classes'][number];

const ClassTable = ({ classes }: { classes: ClassRow[] }) => (
  <div className="overflow-x-auto border-t border-border">
    <table className="w-full min-w-[720px] text-sm">
      <thead className="text-left text-xs text-muted-foreground">
        <tr className="border-b border-border">
          <th className="p-3 pl-5">Disciplina / turma</th><th className="p-3">Professor</th><th className="p-3 text-center">Alunos</th>
          <th className="p-3 text-center">Atividades</th><th className="p-3 text-center">Média</th><th className="p-3 text-center">Frequência</th>
          <th className="p-3 text-center">Chamadas</th><th className="p-3 text-center">Aulas/semana</th>
        </tr>
      </thead>
      <tbody>
        {classes.map(c => {
          const a = pct(c.attendance);
          return (
            <tr key={c.id} className="border-b border-border/60 last:border-0">
              <td className="p-3 pl-5">
                <Link to={`/turmas/${c.id}`} className="font-semibold hover:text-primary">{c.subject || c.name}</Link>
                <p className="text-[11px] text-muted-foreground">{[c.subject && c.name, c.category && CATEGORY_LABEL[c.category], c.shift && SHIFT_LABEL[c.shift]].filter(Boolean).join(' · ') || '—'}</p>
              </td>
              <td className="p-3">{c.teacher_name || <span className="text-muted-foreground">Sem professor</span>}</td>
              <td className="p-3 text-center">{c.students}</td>
              <td className="p-3 text-center">{c.activities}</td>
              <td className={`p-3 text-center font-semibold ${gradeTone(c.grade_avg)}`}>{formatGrade(c.grade_avg)}</td>
              <td className={`p-3 text-center font-semibold ${attTone(a)}`}>{a === null ? '—' : `${a}%`}</td>
              <td className="p-3 text-center">{c.lessons}</td>
              <td className="p-3 text-center">{formatHours(c.weekly_hours)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

/** Uma linha do curso (ou série), que abre as disciplinas. */
const CourseRow = ({ name, detail, course, classes, open, onToggle }: { name: string; detail?: string; course?: CourseSummary; classes: ClassRow[]; open: boolean; onToggle: () => void }) => {
  const att = pct(course?.attendance);
  return (
    <li className="overflow-hidden rounded-xl border border-border bg-card">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5 text-left hover:bg-secondary/40">
        <ChevronDown className={`h-5 w-5 shrink-0 text-primary transition-transform ${open ? '' : '-rotate-90'}`} />
        <span className="min-w-0 basis-[70%] sm:min-w-40 sm:flex-1 sm:basis-0">
          <span className="block font-display font-semibold">{name}</span>
          {detail && <span className="block text-[11px] text-muted-foreground">{detail}</span>}
        </span>
        <span className="w-full pl-11 text-xs text-muted-foreground sm:w-auto sm:pl-0">{plural(classes.length, 'turma', 'turmas')}{course && ` · ${plural(course.students, 'aluno', 'alunos')} · ${plural(course.teachers, 'professor', 'professores')}`}</span>
        {course && (
          <span className="flex gap-5 pl-11 text-center sm:pl-0">
            <span><span className={`block font-semibold ${gradeTone(course.grade_avg)}`}>{formatGrade(course.grade_avg)}</span><span className="block text-[11px] text-muted-foreground">média</span></span>
            <span><span className={`block font-semibold ${attTone(att)}`}>{att === null ? '—' : `${att}%`}</span><span className="block text-[11px] text-muted-foreground">frequência</span></span>
          </span>
        )}
      </button>
      {open && (classes.length ? <ClassTable classes={classes} /> : <p className="border-t border-border p-5 text-sm text-muted-foreground">Nenhuma turma ativa aqui ainda.</p>)}
    </li>
  );
};

/** Painel da instituição: totais e, abaixo, curso (ou série) → disciplinas. */
const OverviewPanel = ({ tenantId, kind }: { tenantId: string; kind?: string }) => {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string[]>([]);
  useEffect(() => { fetchOverview(tenantId).then(setData).catch(err => setError(institutionError(err, 'Painel indisponível.'))); }, [tenantId]);
  if (error) return <EmptyState icon={BarChart3} title="Painel indisponível" description={error} />;
  if (!data) return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  const terms = termsFor(kind);
  const basic = segmentOf(kind) === 'basico';
  const t = data.totals;
  const att = pct(t.attendance);
  const stats = [
    { label: terms.segments, node: <AnimatedNumber value={data.courses.length} /> },
    { label: 'Turmas ativas', node: <AnimatedNumber value={t.classes} /> },
    { label: 'Professores', node: <AnimatedNumber value={t.teachers} /> },
    { label: 'Alunos', node: <AnimatedNumber value={t.students} /> },
    { label: 'Atividades lançadas', node: <AnimatedNumber value={t.activities} /> },
    { label: 'Média geral', node: <AnimatedNumber value={t.grade_avg} format={formatGrade} />, tone: gradeTone(t.grade_avg) },
    { label: 'Frequência', node: <AnimatedNumber value={att} format={n => `${Math.round(n)}%`} />, tone: attTone(att) },
    { label: 'Aulas no quadro / semana', node: <AnimatedNumber value={t.scheduled_hours} format={formatHours} /> },
  ];
  const NONE = 'sem-curso';
  const orphans = data.classes.filter(c => !c.course_id);
  const all = [...data.courses.map(c => c.id), ...(orphans.length ? [NONE] : [])];
  const toggle = (id: string) => setOpen(o => (o.includes(id) ? o.filter(x => x !== id) : [...o, id]));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(s => (
          <div key={s.label} className="rounded-xl bg-card p-4">
            <p className={`font-display text-2xl font-bold ${s.tone || ''}`}>{s.node}</p>
            <p className="text-[11px] text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      {all.length === 0 ? (
        <EmptyState icon={Library} title={basic ? 'Nenhuma série ainda' : 'Nenhum curso ainda'} description="Cadastre e depois crie as turmas dentro." action={<Button asChild><Link to="/cursos">Ir para {terms.segments}</Link></Button>} />
      ) : (
        <>
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => setOpen(open.length ? [] : all)}>{open.length ? 'Recolher tudo' : 'Expandir tudo'}</Button>
          </div>
          {groupCourses(data.courses, kind).map(g => (
            <section key={g.label} aria-label={g.label} className="space-y-2">
              <h2 className="font-display text-lg font-bold">{g.label} <span className="text-sm font-normal text-muted-foreground">{g.items.length}</span></h2>
              <ul className="space-y-2">
                {g.items.map(c => (
                  <CourseRow key={c.id} name={c.name} course={c} open={open.includes(c.id)} onToggle={() => toggle(c.id)}
                    detail={(basic ? c.modality !== 'presencial' && MODALITY_LABEL[c.modality] : c.level && LEVEL_LABEL[c.level]) || undefined}
                    classes={data.classes.filter(x => x.course_id === c.id)} />
                ))}
              </ul>
            </section>
          ))}
          {orphans.length > 0 && (
            <ul><CourseRow name={terms.noSegment} detail="Edite a turma para colocá-la no lugar certo" classes={orphans} open={open.includes(NONE)} onToggle={() => toggle(NONE)} /></ul>
          )}
        </>
      )}
      <p className="text-xs text-muted-foreground">Média em escala 0–10 das entregas; frequência = presenças ÷ chamadas (faltas justificadas não contam). O aluno que está em várias turmas conta uma vez.</p>
    </div>
  );
};

export default OverviewPanel;
