import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import LabRunner from '@/components/lab/LabRunner';
import { LETTERS } from '@/components/StudentQuestion';
import { useToast } from '@/hooks/use-toast';
import type { CodeAnswer } from '@/lib/lab';
import { ActivityQuestion, Submission, friendlyError, gradeSubmission } from '@/lib/classService';

interface Props { submission: Submission | null; studentName: string; questions: ActivityQuestion[]; onClose: () => void; onSaved: (s: Submission) => void }

/** Correção da entrega: ver o código, rodar, dar pontos e comentar. */
const ReviewSheet = ({ submission, studentName, questions, onClose, onSaved }: Props) => {
  const { toast } = useToast();
  const [form, setForm] = useState<Record<string, { points: string; comment: string }>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (submission) setForm(Object.fromEntries(Object.entries(submission.review ?? {}).map(([id, r]) => [id, { points: r.points === null ? '' : String(r.points), comment: r.comment ?? '' }])));
  }, [submission]);

  const save = async () => {
    if (!submission) return;
    setBusy(true);
    try {
      onSaved(await gradeSubmission(submission.id, Object.fromEntries(Object.entries(form).map(([id, f]) => [id, { points: f.points.trim() === '' ? null : Number(f.points.replace(',', '.')), comment: f.comment }]))));
      toast({ title: 'Correção salva' });
      onClose();
    } catch (err) { toast({ title: friendlyError(err, 'Não foi possível salvar.'), variant: 'destructive' }); } finally { setBusy(false); }
  };

  return (
    <Sheet open={!!submission} onOpenChange={o => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto bg-background text-foreground sm:max-w-2xl">
        <SheetHeader><SheetTitle>Correção de {studentName}</SheetTitle></SheetHeader>
        {submission && (
          <div className="mt-4 space-y-4 pb-6">
            {questions.map((q, i) => {
              const id = q.id!;
              const f = form[id];
              const answer = submission.answers?.[id];
              if (!f) return null;
              return (
                <section key={id} aria-label={`Questão ${i + 1}`} className="space-y-3 rounded-xl bg-card p-4">
                  <p className="text-xs font-semibold text-primary">Questão {i + 1}</p>
                  <p className="whitespace-pre-line text-sm">{q.prompt}</p>
                  {q.kind === 'code' && q.lab ? (
                    (answer as CodeAnswer)?.code?.trim()
                      ? <LabRunner key={submission.id + id} lab={q.lab} code={(answer as CodeAnswer).code} readOnly structure={false} onChange={() => {}} />
                      : <p className="text-sm text-muted-foreground">Sem código entregue.</p>
                  ) : (
                    <p className="text-sm">{typeof answer === 'number' ? <>Marcou <strong>{LETTERS[answer]}</strong>: {q.options[answer]}</> : 'Sem resposta na plataforma.'} <span className="text-muted-foreground">Certa: {LETTERS[q.correct_index]}</span></p>
                  )}
                  <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
                    <div className="space-y-1"><Label htmlFor={`pt-${id}`} className="text-xs">Pontos (de {q.points})</Label><Input id={`pt-${id}`} inputMode="decimal" value={f.points} onChange={e => setForm(p => ({ ...p, [id]: { ...f, points: e.target.value } }))} placeholder="Corrigir" className="bg-background" /></div>
                    <div className="space-y-1"><Label htmlFor={`cm-${id}`} className="text-xs">Comentário para o aluno</Label><Textarea id={`cm-${id}`} value={f.comment} onChange={e => setForm(p => ({ ...p, [id]: { ...f, comment: e.target.value } }))} className="min-h-10 bg-background" /></div>
                  </div>
                </section>
              );
            })}
            <Button className="w-full" disabled={busy} onClick={save}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar correção</Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default ReviewSheet;
