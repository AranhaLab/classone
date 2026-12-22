import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, ClipboardList, Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import EmptyState from '@/components/EmptyState';
import { useAuth } from '@/context/AuthContext';
import { ACTIVITY_KIND_LABEL, Activity, ClassRoom, STATUS_LABEL, isQuizActivity, Submission, fetchActivities, fetchSubmissions, friendlyError } from '@/lib/classService';
import { formatGrade, toTen } from '@/lib/grades';

const statusStyle: Record<Activity['status'], string> = {
  draft: 'bg-secondary text-muted-foreground',
  open: 'bg-success/15 text-success',
  closed: 'bg-primary/15 text-primary',
};

interface Props {
  /** Turma fixa (aba dentro da turma). Sem ela, lista de todas as turmas. */
  classId?: string;
  classes?: ClassRoom[];
  studentCount?: number;
  /** Filtra pelo período da disciplina e usa como padrão na nova atividade. */
  period?: number | null;
}

const ActivitiesList = ({ classId, classes = [], studentCount, period }: Props) => {
  const { tenant } = useAuth();
  const navigate = useNavigate();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenant) return;
    setLoading(true);
    fetchActivities(classId ? { classId } : { tenantId: tenant.id })
      .then(async all => {
        const list = period ? all.filter(a => a.period === period) : all;
        setActivities(list);
        setSubmissions(await fetchSubmissions(list.map(a => a.id)));
      })
      .catch(err => setError(friendlyError(err, 'Não foi possível carregar as atividades.')))
      .finally(() => setLoading(false));
  }, [tenant?.id, classId, period]);

  const classById = useMemo(() => new Map(classes.map(c => [c.id, c])), [classes]);

  const newActivity = () => {
    const target = classId || classes.find(c => !c.archived)?.id;
    if (target) navigate(`/turmas/${target}/atividades/nova${period ? `?periodo=${period}` : ''}`);
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>;
  if (error) return <EmptyState icon={ClipboardList} title="Atividades indisponíveis" description={error} />;

  const canCreate = Boolean(classId || classes.some(c => !c.archived));

  return (
    <div className="space-y-4">
      {activities.length > 0 && canCreate && (
        <div className="flex justify-end">
          <Button onClick={newActivity} className="gap-2"><Plus className="w-4 h-4" /> Nova atividade</Button>
        </div>
      )}

      {activities.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Nenhuma atividade"
          description={canCreate ? 'Crie perguntas de múltipla escolha ou verdadeiro/falso. A correção é automática e vira nota.' : 'Crie uma turma primeiro para adicionar atividades.'}
          action={canCreate && <Button onClick={newActivity} className="gap-2"><Plus className="w-4 h-4" /> Criar atividade</Button>}
        />
      ) : (
        <div className="space-y-3">
          {activities.map(a => {
            const subs = submissions.filter(s => s.activity_id === a.id);
            const graded = subs.filter(s => !s.needs_review);
            const toReview = subs.length - graded.length;
            const avg = graded.length ? graded.reduce((sum, s) => sum + toTen(s), 0) / graded.length : null;
            const cls = classById.get(a.class_id);
            // Notas de quiz ao vivo não têm editor de questões.
            const quiz = isQuizActivity(a);
            const Row = (quiz ? 'div' : Link) as typeof Link;
            return (
              <Row
                key={a.id}
                to={quiz ? undefined! : `/turmas/${a.class_id}/atividades/${a.id}`}
                className={`flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card p-4 ${quiz ? '' : 'hover:shadow-md transition-shadow'}`}
              >
                <div className="flex-1 min-w-[12rem]">
                  <div className="flex items-center gap-2">
                    <p className="font-display font-semibold truncate">{a.title}</p>
                    <Badge variant="outline" className={`border-0 ${statusStyle[a.status]}`}>{STATUS_LABEL[a.status]}</Badge>
                    {a.exam && <Badge className="border-0 bg-primary text-primary-foreground">Prova</Badge>}
                    {toReview > 0 && <Badge className="border-0 bg-secondary text-foreground">{toReview} para corrigir</Badge>}
                    {quiz && a.kind && <Badge className="border-0 bg-primary text-primary-foreground">{ACTIVITY_KIND_LABEL[a.kind]}</Badge>}
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarDays className="w-3.5 h-3.5" />
                    {new Date(a.applied_on + 'T12:00:00').toLocaleDateString('pt-BR')}
                    {!classId && cls && <> · {cls.name}</>}
                    {' '}· vale {formatGrade(a.max_score)}
                  </p>
                </div>
                <div className="flex gap-6 text-center">
                  <div>
                    <p className="font-display text-lg font-bold">
                      {subs.length}{studentCount !== undefined && <span className="text-muted-foreground text-sm">/{studentCount}</span>}
                    </p>
                    <p className="text-[11px] text-muted-foreground">entregas</p>
                  </div>
                  <div>
                    <p className="font-display text-lg font-bold text-primary">{formatGrade(avg)}</p>
                    <p className="text-[11px] text-muted-foreground">média</p>
                  </div>
                </div>
              </Row>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ActivitiesList;
