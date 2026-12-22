import { useCallback, useEffect, useState } from 'react';
import { DoorClosed, LockOpen, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { ActivityStatus, ClassStudent, EXAM_EVENT_LABEL, ExamAttempt, controlExam, fetchAttempts, friendlyError, setActivityStatus } from '@/lib/classService';

interface Props {
  activityId: string;
  status: ActivityStatus;
  students: ClassStudent[];
  questionCount: number;
  paper: boolean;
  /** Entregas ou situação mudaram: recarregar resultados. */
  onChanged: (status?: ActivityStatus) => void;
}

/** Acompanhamento da prova ao vivo: quem está fazendo, quem saiu, liberar e encerrar. */
const ExamMonitor = ({ activityId, status, students, questionCount, paper, onChanged }: Props) => {
  const { toast } = useToast();
  const [list, setList] = useState<ExamAttempt[]>([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => fetchAttempts(activityId).then(setList).catch(() => {}), [activityId]);
  useEffect(() => {
    load();
    if (status !== 'open') return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load, status]);

  const act = async (fn: () => Promise<unknown>, ok: string, next?: ActivityStatus) => {
    setBusy(true);
    try { await fn(); await load(); onChanged(next); toast({ title: ok }); }
    catch (err) { toast({ title: friendlyError(err), variant: 'destructive' }); } finally { setBusy(false); }
  };
  const closeAll = () => {
    if (window.confirm('Encerrar a prova para todos? As respostas de quem ainda está fazendo são recolhidas como estão, e ninguém mais entra.')) {
      act(() => setActivityStatus(activityId, 'closed'), 'Prova encerrada', 'closed');
    }
  };
  const doing = list.filter(a => a.status !== 'finished');
  const locked = list.filter(a => a.status === 'locked').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card p-4">
        <p className="text-sm">
          <span className="font-display text-lg font-bold text-primary">{doing.length}</span> fazendo · <span className="font-bold">{list.length - doing.length}</span> entregaram · {Math.max(0, students.length - list.length)} não entraram
          {locked > 0 && <span className="ml-2 rounded bg-danger/20 px-2 py-0.5 font-semibold text-danger">{locked} bloqueado{locked === 1 ? '' : 's'}</span>}
        </p>
        {status === 'open'
          ? <Button variant="destructive" className="gap-2" disabled={busy} onClick={closeAll}><DoorClosed className="h-4 w-4" /> Encerrar prova</Button>
          : <span className="text-sm text-muted-foreground">{status === 'draft' ? 'Publique a prova para os alunos entrarem.' : 'Prova encerrada.'}</span>}
      </div>
      <ul className="space-y-2">
        {students.map(st => {
          const a = list.find(x => x.user_id === st.user_id);
          const away = a?.status === 'active' && a.idle_seconds > 20;
          const label = !a ? 'Não entrou' : a.status === 'finished' ? 'Entregou' : a.status === 'locked' ? 'Bloqueado' : away ? 'Sem sinal' : 'Fazendo';
          return (
            <li key={st.user_id} aria-label={st.display_name} className="flex flex-wrap items-center gap-3 rounded-xl bg-card p-4">
              <div className="min-w-48 flex-1">
                <p className="font-semibold">{st.display_name}</p>
                <p className="text-xs text-muted-foreground">{st.ra}{a && !paper ? ` · ${a.answered}/${questionCount} respondidas` : ''}</p>
              </div>
              <span className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${a?.status === 'locked' || away ? 'bg-danger/20 text-danger' : a?.status === 'active' ? 'bg-primary/20 text-primary' : a ? 'bg-success/20 text-success' : 'bg-secondary text-muted-foreground'}`}>{label}</span>
              {!!a?.events.length && (
                <details className="text-xs">
                  <summary className="flex cursor-pointer items-center gap-1"><ShieldAlert className="h-4 w-4 text-primary" /> {a.exits} saída{a.exits === 1 ? '' : 's'}</summary>
                  <ul className="mt-1 space-y-0.5 text-muted-foreground">{a.events.map((e, i) => <li key={i}>{new Date(e.at).toLocaleTimeString('pt-BR')} · {EXAM_EVENT_LABEL[e.type]}</li>)}</ul>
                </details>
              )}
              {a && a.status !== 'finished' && status === 'open' && (
                <div className="flex gap-2">
                  {a.status === 'locked' && <Button size="sm" className="gap-1.5" disabled={busy} onClick={() => act(() => controlExam(activityId, st.user_id, 'unlock'), `${st.display_name} pode voltar`)}><LockOpen className="h-4 w-4" /> Liberar</Button>}
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => window.confirm(`Encerrar a prova de ${st.display_name}? As respostas são recolhidas como estão.`) && act(() => controlExam(activityId, st.user_id, 'finish'), 'Prova recolhida')}>Encerrar</Button>
                </div>
              )}
            </li>
          );
        })}
        {students.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Nenhum aluno na turma ainda.</li>}
      </ul>
    </div>
  );
};

export default ExamMonitor;
