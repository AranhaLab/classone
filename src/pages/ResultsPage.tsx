import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '@/context/GameContext';
import GameHistory from '@/components/GameHistory';
import { Button } from '@/components/ui/button';
import { Trophy, Medal, RotateCcw, ClipboardCheck, Drama, GraduationCap, Loader2 } from 'lucide-react';
import { TeamGradeRow, finishTeamQuiz, quizErrorMessage } from '@/lib/liveQuizService';
import { formatGrade, gradeTone } from '@/lib/grades';
import { getTeamStyle } from '@/lib/teamStyles';
import AppHeader from '@/components/AppHeader';

const ResultsPage = () => {
  const navigate = useNavigate();
  const { game, resetGame } = useGame();

  useEffect(() => {
    if (game.phase !== 'finished') navigate(game.editing ? '/game' : '/gamificacao');
  }, [game.phase, game.editing, navigate]);

  // Partida ligada à turma: lança as notas uma vez (a RPC é idempotente)
  const [grades, setGrades] = useState<TeamGradeRow[] | null>(null);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const recording = useRef(false);
  useEffect(() => {
    if (game.phase !== 'finished' || !game.liveSessionId || recording.current) return;
    recording.current = true;
    finishTeamQuiz(
      game.liveSessionId,
      game.teams.map((t, idx) => ({
        team_idx: idx,
        points: t.points,
        correct: t.history.filter(h => h.correct).length,
        rounds: t.history.length,
      })),
    )
      .then(setGrades)
      .catch(err => setGradeError(quizErrorMessage(err, 'Não foi possível lançar as notas.')));
  }, [game.phase, game.liveSessionId]);

  const sorted = [...game.teams].sort((a, b) => b.points - a.points);

  const handleRestart = () => {
    resetGame();
    navigate('/gamificacao');
  };

  return (
    <div className="min-h-screen bg-background bg-grid-pattern">
      <AppHeader homeTo="/gamificacao" maxWidth="max-w-2xl">
        <Button onClick={handleRestart} size="sm" className="font-display gap-1.5 text-xs">
          <RotateCcw className="w-3.5 h-3.5" /> Novo Jogo
        </Button>
      </AppHeader>
      <div className="max-w-2xl mx-auto px-4 py-8 w-full">
        <div className="text-center mb-8">
          <span className="text-3xl mx-auto mb-2">👨‍🏫</span>
          <h1 className="font-display text-3xl text-primary mb-2">
            Resultado Final
          </h1>
          <p className="text-muted-foreground text-sm">
            {game.statements.length} rodadas completadas
          </p>
        </div>

        {/* Winner */}
        {sorted.length > 0 && (() => {
          const winnerIdx = game.teams.findIndex(t => t.id === sorted[0].id);
          const winnerStyle = getTeamStyle(winnerIdx, game.teams[winnerIdx]?.color);
          return (
            <div className={`rounded-2xl ${winnerStyle.card} p-8 text-center mb-6 shadow-xl`}>
              <Trophy className="w-12 h-12 mx-auto mb-3" />
              <h2 className="font-display text-2xl font-bold mb-1">
                {sorted[0].name}
              </h2>
              <p className="font-display text-4xl font-bold">
                {sorted[0].points} pontos
              </p>
              <p className="text-sm mt-2 opacity-85">🏆 Campeã!</p>
            </div>
          );
        })()}

        {/* Other positions */}
        <div className={`grid gap-3 mb-6 ${sorted.length - 1 <= 3 ? 'grid-cols-3' : 'grid-cols-2 md:grid-cols-4'}`}>
          {sorted.slice(1).map((team, idx) => {
            const teamIdx = game.teams.findIndex(t => t.id === team.id);
            const style = getTeamStyle(teamIdx, game.teams[teamIdx]?.color);
            return (
              <div key={team.id} className={`rounded-xl ${style.card} p-4 text-center shadow-md`}>
                <div className="mb-2">
                  {idx <= 1 && <Medal className={`${idx === 0 ? 'w-6 h-6' : 'w-5 h-5'} mx-auto`} />}
                  {idx >= 2 && <span className="text-sm opacity-80">{idx + 2}º</span>}
                </div>
                <p className="font-display text-xs font-semibold mb-1">{team.name}</p>
                <p className="font-display text-xl font-bold">{team.points}</p>
                <p className="text-xs opacity-80">{idx + 2}º lugar</p>
              </div>
            );
          })}
        </div>

        {game.liveSessionId && (
          <section className="mb-6 rounded-xl border border-border bg-card p-5">
            <h2 className="mb-3 flex items-center gap-2 font-display font-bold">
              <GraduationCap className="w-5 h-5 text-primary" /> Notas lançadas na turma
            </h2>
            {grades && grades.length > 0 && grades.every(g => g.score === null) ? (
              <p className="text-sm text-muted-foreground">Este quiz não vale nota: nenhuma nota foi lançada na turma.</p>
            ) : gradeError ? (
              <p className="text-sm text-danger">{gradeError}</p>
            ) : !grades ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Lançando notas…</p>
            ) : grades.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum aluno estava nas equipes.</p>
            ) : (
              <div className="space-y-4">
                {game.teams.map((t, idx) => {
                  const rows = grades.filter(g => g.team_idx === idx);
                  if (rows.length === 0) return null;
                  return (
                    <div key={t.id}>
                      <p className={`mb-1.5 inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${getTeamStyle(idx, game.teams[idx]?.color).card}`}>{t.name}</p>
                      <ul className="divide-y divide-border/60">
                        {rows.map(r => (
                          <li key={r.user_id} className="flex items-center gap-3 py-1.5 text-sm">
                            <span className="flex-1 truncate">{r.display_name}</span>
                            {r.is_impostor && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
                                <Drama className="w-3 h-3" /> impostor
                              </span>
                            )}
                            <span className={`font-display font-bold ${gradeTone(r.score)}`}>{formatGrade(r.score)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
                <p className="text-xs text-muted-foreground">As notas já aparecem no quadro de notas da turma, no XP e no ranking dos alunos.</p>
              </div>
            )}
          </section>
        )}

        <GameHistory />

        <div className="flex justify-center mt-6">
          <Button onClick={handleRestart} size="lg" variant="outline" className="font-display gap-2">
            <RotateCcw className="w-4 h-4" /> Novo Jogo
          </Button>
        </div>

        {/* Footer */}
        <div className="text-center mt-10 py-4 border-t border-border">
          <p className="text-xs text-muted-foreground">powered by <span className="font-semibold text-foreground">Vinicius Aranha</span></p>
        </div>
      </div>
    </div>
  );
};

export default ResultsPage;
