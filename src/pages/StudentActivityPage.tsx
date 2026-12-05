import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Loader2, Send, XCircle } from 'lucide-react';
import StudentShell from '@/components/StudentShell';
import EmptyState from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { StudentActivityPayload, friendlyError, getStudentActivity, submitActivity } from '@/lib/classService';
import { formatGrade, gradeTone, toTen } from '@/lib/grades';

const LETTERS = 'ABCDEFGH';

const StudentActivityPage = () => {
  const { activityId = '' } = useParams();
  const { toast } = useToast();
  const [data, setData] = useState<StudentActivityPayload | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const load = () =>
    getStudentActivity(activityId)
      .then(d => { setData(d); if (d.submission) setAnswers(d.submission.answers || {}); })
      .catch(err => setError(friendlyError(err, 'Atividade indisponível.')))
      .finally(() => setLoading(false));

  useEffect(() => { setLoading(true); load(); }, [activityId]);

  const handleSubmit = async () => {
    setConfirm(false);
    setSending(true);
    try {
      await submitActivity(activityId, answers);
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
  const answeredCount = questions.filter(q => answers[q.id] !== undefined).length;
  const canAnswer = !submission && activity.status === 'open';

  return (
    <StudentShell>
      <Link to="/aluno" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="w-4 h-4" /> Minha área
      </Link>

      <div className="mx-auto max-w-2xl space-y-4">
        <header className="rounded-2xl border border-border bg-card p-6">
          <h1 className="text-2xl font-extrabold">{activity.title}</h1>
          {activity.description && <p className="mt-2 text-sm text-muted-foreground whitespace-pre-line">{activity.description}</p>}
          <p className="mt-3 text-xs text-muted-foreground">
            {questions.length} pergunta{questions.length === 1 ? '' : 's'} · vale {formatGrade(activity.max_score)}
          </p>

          {submission ? (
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
          <div key={q.id} className="rounded-2xl border border-border bg-card p-5">
            <p className="mb-1 text-xs font-semibold text-primary">Pergunta {qi + 1} · {q.points} pt{q.points === 1 ? '' : 's'}</p>
            <p className="mb-4 font-medium whitespace-pre-line">{q.prompt}</p>
            <div className="space-y-2">
              {q.options.map((opt, oi) => {
                const chosen = answers[q.id] === oi;
                const isCorrect = q.correct_index === oi;
                let tone = chosen ? 'border-primary bg-primary/15' : 'border-border hover:border-primary/60';
                if (submission && q.correct_index !== null) {
                  if (isCorrect) tone = 'border-success bg-success/15';
                  else if (chosen) tone = 'border-danger bg-danger/15';
                  else tone = 'border-border opacity-60';
                }
                return (
                  <button
                    key={oi}
                    type="button"
                    disabled={!canAnswer}
                    onClick={() => setAnswers(prev => ({ ...prev, [q.id]: oi }))}
                    className={`flex w-full items-center gap-3 rounded-xl border-2 px-3 py-3 text-left text-sm transition-colors disabled:cursor-default ${tone}`}
                  >
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display font-bold ${chosen ? 'bg-primary text-primary-foreground' : 'bg-secondary'}`}>
                      {LETTERS[oi]}
                    </span>
                    <span className="flex-1">{opt}</span>
                    {submission && isCorrect && <CheckCircle2 className="w-5 h-5 text-success" />}
                    {submission && chosen && !isCorrect && <XCircle className="w-5 h-5 text-danger" />}
                  </button>
                );
              })}
            </div>
          </div>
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
