import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Send, XCircle } from 'lucide-react';
import StudentShell from '@/components/StudentShell';
import EmptyState from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import StudentQuestion, { isAnswered } from '@/components/StudentQuestion';
import ActivityHeaderBrand from '@/components/ActivityHeaderBrand';
import { completeOutputs } from '@/lib/lab';
import { Answers, StudentActivityPayload, friendlyError, getStudentActivity, submitActivity } from '@/lib/classService';
import { formatGrade, gradeTone, toTen } from '@/lib/grades';

// Rascunho no navegador: recarregar a página não perde o código escrito.
const draftKey = (id: string) => `classone.rascunho.${id}`;
const readDraft = (id: string): Answers => { try { return JSON.parse(localStorage.getItem(draftKey(id)) || '{}'); } catch { return {}; } };

const StudentActivityPage = () => {
  const { activityId = '' } = useParams();
  const { toast } = useToast();
  const [data, setData] = useState<StudentActivityPayload | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const load = () =>
    getStudentActivity(activityId)
      .then(d => { setData(d); setAnswers(d.submission ? d.submission.answers || {} : readDraft(activityId)); })
      .catch(err => setError(friendlyError(err, 'Atividade indisponível.')))
      .finally(() => setLoading(false));

  useEffect(() => { setLoading(true); load(); }, [activityId]);

  const canSave = !!data && !data.submission && data.activity.status === 'open';
  useEffect(() => { if (canSave) localStorage.setItem(draftKey(activityId), JSON.stringify(answers)); }, [answers, canSave, activityId]);

  const handleSubmit = async () => {
    setConfirm(false);
    setSending(true);
    try {
      await submitActivity(activityId, await completeOutputs(data!.questions, answers) as Answers);
      localStorage.removeItem(draftKey(activityId));
      await load();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      toast({ title: friendlyError(err, 'Não foi possível enviar.'), variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return <StudentShell><div className="flex justify-center py-20"><Loader2 className="w-7 h-7 text-primary animate-spin" /></div></StudentShell>;
  }
  if (error || !data) {
    return (
      <StudentShell>
        <EmptyState
          icon={XCircle}
          title="Atividade indisponível"
          description={error || undefined}
          action={<Button asChild variant="outline"><Link to="/aluno">Voltar</Link></Button>}
        />
      </StudentShell>
    );
  }

  const { activity, questions, submission } = data;
  if (activity.exam && !submission && activity.status === 'open') return <Navigate to={`/aluno/prova/${activity.id}`} replace />;
  const answeredCount = questions.filter(q => isAnswered(q, answers[q.id])).length;
  const hidden = !!submission && activity.exam && activity.status !== 'closed';
  const canAnswer = !submission && activity.status === 'open';

  return (
    <StudentShell>
      <Link to="/aluno" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="w-4 h-4" /> Minha área
      </Link>

      <div className="mx-auto max-w-3xl space-y-4">
        <header className="rounded-2xl border border-border bg-card p-6">
          <ActivityHeaderBrand institution={data.institution} cls={data.class} />
          <h1 className="text-2xl font-extrabold">{activity.title}</h1>
          {activity.description && <p className="mt-2 text-sm text-muted-foreground whitespace-pre-line">{activity.description}</p>}
          <p className="mt-3 text-xs text-muted-foreground">
            {data.question_count} pergunta{data.question_count === 1 ? '' : 's'} · vale {formatGrade(activity.max_score)}
          </p>

          {hidden ? (
            <p className="mt-4 rounded-lg bg-secondary px-3 py-2 text-sm">Prova entregue. A nota e a correção aparecem quando o professor encerrar a prova para a turma.</p>
          ) : submission?.needs_review ? (
            <p className="mt-4 rounded-lg bg-secondary px-3 py-2 text-sm">Entregue. O professor ainda vai corrigir {activity.exam_config?.answer === 'paper' && activity.exam ? 'a sua folha' : 'parte das questões'}, e a nota aparece aqui.</p>
          ) : submission ? (
            <div className="mt-5 flex items-center gap-4 rounded-xl bg-secondary/60 p-4">
              <div className={`font-display text-4xl font-extrabold ${gradeTone(toTen(submission))}`}>
                {formatGrade(submission.score)}
              </div>
              <div className="text-sm">
                <p className="font-semibold">{submission.correct_count} de {submission.question_count} acertos</p>
                <p className="text-muted-foreground">+{Math.round(toTen(submission) * 10)} XP conquistados</p>
              </div>
            </div>
          ) : activity.status !== 'open' ? (
            <p className="mt-4 rounded-lg bg-secondary px-3 py-2 text-sm">Esta atividade foi encerrada e não aceita mais respostas.</p>
          ) : (
            <div className="mt-5">
              <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                <span>Respondidas</span><span>{answeredCount}/{questions.length}</span>
              </div>
              <Progress value={(answeredCount / Math.max(1, questions.length)) * 100} className="h-2 bg-secondary" />
            </div>
          )}
        </header>

        {questions.map((q, qi) => (
          <StudentQuestion key={q.id} q={q} index={qi} answer={answers[q.id]} disabled={!canAnswer} submission={submission}
            onAnswer={a => setAnswers(prev => ({ ...prev, [q.id]: a }))} />
        ))}

        {canAnswer && (
          <div className="sticky bottom-4">
            <Button
              className="w-full h-12 gap-2 text-base shadow-xl"
              disabled={sending || answeredCount === 0}
              onClick={() => (answeredCount < questions.length ? setConfirm(true) : handleSubmit())}
            >
              {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />} Enviar respostas
            </Button>
          </div>
        )}
      </div>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Enviar com perguntas em branco?</AlertDialogTitle>
            <AlertDialogDescription>
              Você respondeu {answeredCount} de {questions.length}. Depois de enviar não dá para mudar, e as perguntas em branco contam como erradas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar respondendo</AlertDialogCancel>
            <AlertDialogAction onClick={handleSubmit}>Enviar assim mesmo</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </StudentShell>
  );
};

export default StudentActivityPage;
