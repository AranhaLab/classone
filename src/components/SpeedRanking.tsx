import { Timer, Trophy, Zap } from 'lucide-react';
import { formatGrade, gradeTone } from '@/lib/grades';
import { SPEED_POINTS, SPEED_POINTS_REST, SpeedRankRow, formatMs, formatPoints } from '@/lib/liveQuizService';

/** Regras da pontuação por velocidade, visíveis para professor e alunos. */
export const SpeedRules = ({ compact = false }: { compact?: boolean }) => (
  <div className={`rounded-2xl border border-border bg-card ${compact ? 'p-4' : 'p-5'}`}>
    <p className="mb-2 flex items-center gap-2 font-display text-sm font-bold">
      <Zap className="w-4 h-4 text-primary" /> Pontuação do ranking
    </p>
    <p className="mb-2 text-xs text-muted-foreground">
      Em cada pergunta, quem acerta ganha pontos pela velocidade. A resposta enviada é final.
    </p>
    <div className="flex flex-wrap gap-1.5 text-xs">
      {SPEED_POINTS.map((p, i) => (
        <span key={i} className="rounded-full bg-secondary px-2.5 py-0.5">
          {i + 1}º mais rápido: <strong>{p}</strong>
        </span>
      ))}
      <span className="rounded-full bg-secondary px-2.5 py-0.5">demais acertos: <strong>{formatPoints(SPEED_POINTS_REST)}</strong></span>
      <span className="rounded-full bg-secondary px-2.5 py-0.5">errou: <strong>0</strong></span>
    </div>
    {!compact && <p className="mt-2 text-[11px] text-muted-foreground">Empate em pontos: vence quem tem o menor tempo médio. Vale nota: só o 1º colocado recebe a nota.</p>}
  </div>
);

/** Ranking do quiz individual: posição, pontos, acertos, tempo médio e da última resposta. */
const SpeedRanking = ({ rows, total, maxScore, showGrade, highlight }: {
  rows: SpeedRankRow[];
  total?: number;
  maxScore?: number;
  showGrade?: boolean;
  /** Destaca a linha do aluno logado. */
  highlight?: string | null;
}) => (
  <section className="rounded-2xl border border-border bg-card p-4">
    <h2 className="mb-3 flex items-center gap-2 font-display font-bold"><Trophy className="w-5 h-5 text-primary" /> Ranking</h2>
    <ol className="space-y-1.5">
      {rows.map((r, i) => {
        // Só o 1º colocado (empate em pontos e tempo médio: todos os empatados) recebe a nota.
        const top = rows[0];
        const winner = !!top && top.points > 0 && r.points === top.points && r.avg_ms === top.avg_ms;
        const grade = showGrade && maxScore && total ? (winner ? maxScore : 0) : null;
        const medal = r.points > 0 ? ['🥇', '🥈', '🥉'][i] : undefined;
        return (
          <li
            key={r.user_id}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${r.user_id === highlight ? 'bg-primary text-[#313841]' : 'bg-secondary/50'}`}
          >
            <span className="w-7 shrink-0 text-center font-display font-bold">{medal || `${i + 1}º`}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{r.display_name}</span>
              <span className="flex items-center gap-2 text-[11px] opacity-75">
                <span>{r.correct} acerto{r.correct === 1 ? '' : 's'}</span>
                <span className="inline-flex items-center gap-0.5" title="Tempo médio das respostas"><Timer className="w-3 h-3" /> méd. {formatMs(r.avg_ms)}</span>
                <span title="Tempo da última resposta">últ. {formatMs(r.last_ms)}</span>
              </span>
            </span>
            <span className="font-display text-lg font-bold tabular-nums">{formatPoints(r.points)}</span>
            {grade !== null && <span className={`w-10 text-right font-display font-bold ${gradeTone(grade)}`}>{formatGrade(grade)}</span>}
          </li>
        );
      })}
      {rows.length === 0 && <li className="text-sm text-muted-foreground">Ninguém entrou ainda.</li>}
    </ol>
  </section>
);

export default SpeedRanking;
