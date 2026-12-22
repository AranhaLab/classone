import { CheckCircle2, MessageSquareText, XCircle } from 'lucide-react';
import LabRunner from '@/components/lab/LabRunner';
import { LAB_LANGS, CodeAnswer } from '@/lib/lab';
import type { AnswerValue, StudentActivityPayload, Submission } from '@/lib/classService';

export const LETTERS = 'ABCDEFGH';
type Question = StudentActivityPayload['questions'][number];

export const isAnswered = (q: { id: string; kind?: string }, a?: AnswerValue) =>
  q.kind === 'code' ? !!(a as CodeAnswer | undefined)?.code?.trim() : typeof a === 'number';

interface Props {
  q: Question;
  index: number;
  answer?: AnswerValue;
  onAnswer: (a: AnswerValue) => void;
  disabled?: boolean;
  submission?: Submission | null;
  /** Prova em papel: as alternativas só aparecem; quem responde é a folha. */
  paper?: boolean;
}

/** Questão para o aluno: múltipla escolha ou código. Serve para atividade, prova e correção. */
const StudentQuestion = ({ q, index, answer, onAnswer, disabled, submission, paper }: Props) => {
  const review = submission?.review?.[q.id];
  const code = answer as CodeAnswer | undefined;
  const locked = disabled || (paper && q.kind !== 'code');
  return (
    <section aria-label={`Pergunta ${index + 1}`} className="rounded-2xl border border-border bg-card p-5">
      <p className="mb-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-primary">
        Pergunta {index + 1} · {q.points} pt{q.points === 1 ? '' : 's'}
        {q.kind === 'code' && q.lab && <span className="rounded bg-secondary px-1.5 py-0.5 text-foreground">{LAB_LANGS[q.lab.lang].label}</span>}
        {review && (
          <span className={`rounded px-1.5 py-0.5 ${review.points === null ? 'bg-secondary text-foreground' : review.points >= review.max ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'}`}>
            {review.points === null ? 'em correção' : `${review.points} de ${review.max}`}
          </span>
        )}
      </p>
      <p className="mb-4 whitespace-pre-line font-medium">{q.prompt}</p>

      {q.kind === 'code' && q.lab ? (
        <LabRunner
          lab={q.lab}
          code={code?.code ?? q.lab.starter ?? ''}
          readOnly={locked}
          label={`Código da pergunta ${index + 1}`}
          onChange={(c, output) => onAnswer({ code: c, output })}
        />
      ) : (
        <div className="space-y-2">
          {q.options.map((opt, oi) => {
            const chosen = answer === oi;
            const graded = !!submission && q.correct_index !== null;
            const isCorrect = graded && q.correct_index === oi;
            const tone = graded
              ? isCorrect ? 'border-success bg-success/15' : chosen ? 'border-danger bg-danger/15' : 'border-border opacity-60'
              : chosen ? 'border-primary bg-primary/15' : 'border-border enabled:hover:border-primary/60';
            return (
              <button
                key={oi} type="button" disabled={locked} aria-pressed={chosen} onClick={() => onAnswer(oi)}
                className={`flex w-full items-center gap-3 rounded-xl border-2 px-3 py-3 text-left text-sm transition-colors disabled:cursor-default ${tone}`}
              >
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display font-bold ${chosen ? 'bg-primary text-primary-foreground' : 'bg-secondary'}`}>{LETTERS[oi]}</span>
                <span className="flex-1">{opt}</span>
                {isCorrect && <CheckCircle2 className="h-5 w-5 text-success" />}
                {graded && chosen && !isCorrect && <XCircle className="h-5 w-5 text-danger" />}
              </button>
            );
          })}
        </div>
      )}

      {review?.comment && <p className="mt-3 flex gap-2 rounded-lg bg-secondary/60 px-3 py-2 text-sm"><MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {review.comment}</p>}
      {submission && q.kind === 'code' && q.lab?.solution && (
        <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium">Ver uma solução</summary><pre className="mt-2 overflow-x-auto rounded-xl bg-[#21252b] p-3 font-mono text-xs text-white">{q.lab.solution}</pre></details>
      )}
    </section>
  );
};

export default StudentQuestion;
