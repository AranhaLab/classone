import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Trophy, Users } from 'lucide-react';
import { useGame } from '@/context/GameContext';
import { getTeamStyle } from '@/lib/teamStyles';
import { QuizPlayer, fetchQuizPlayers } from '@/lib/liveQuizService';

/** Ranking das equipes (1º, 2º...) com opção de expandir e ver quem está em cada uma. */
const RankingPanel = () => {
  const { game } = useGame();
  const [players, setPlayers] = useState<QuizPlayer[]>([]);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [allOpen, setAllOpen] = useState(false);

  useEffect(() => {
    if (!game.liveSessionId) return;
    let alive = true;
    const load = () => fetchQuizPlayers(game.liveSessionId!).then(p => { if (alive) setPlayers(p.filter(x => !x.pending)); }).catch(() => {});
    load();
    const timer = setInterval(load, 5000);
    return () => { alive = false; clearInterval(timer); };
  }, [game.liveSessionId]);

  const ranked = game.teams
    .map((team, idx) => ({ team, idx }))
    .sort((a, b) => b.team.points - a.team.points);

  // Empate divide a posição (1º, 1º, 3º).
  const positionOf = (i: number) => ranked.findIndex(r => r.team.points === ranked[i].team.points) + 1;
  const hasMembers = players.length > 0;
  const isOpen = (id: number) => allOpen || open[id];

  return (
    <aside className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-sm text-primary">
          <Trophy className="h-4 w-4" /> Ranking
        </h3>
        {hasMembers && (
          <button
            type="button"
            onClick={() => { setAllOpen(v => !v); setOpen({}); }}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <Users className="h-3 w-3" /> {allOpen ? 'Recolher todas' : 'Ver integrantes'}
          </button>
        )}
      </div>

      <ol className="space-y-2">
        {ranked.map(({ team, idx }, i) => {
          const style = getTeamStyle(idx, game.teams[idx]?.color);
          const members = players.filter(p => p.team_idx === idx).sort((a, b) => a.display_name.localeCompare(b.display_name, 'pt-BR'));
          const expanded = isOpen(team.id);
          return (
            <li key={team.id} className={`rounded-lg ${style.card} shadow-sm ${team.points <= 0 ? 'opacity-60' : ''}`}>
              <button
                type="button"
                disabled={!hasMembers}
                onClick={() => setOpen(p => ({ ...p, [team.id]: !expanded }))}
                className="flex w-full items-center gap-3 px-3 py-2 text-left disabled:cursor-default"
                aria-expanded={expanded}
              >
                <span className="w-7 shrink-0 font-display text-lg font-bold">{positionOf(i)}º</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-sm font-semibold">{team.name}</span>
                  {hasMembers && (
                    <span className="block text-[11px] opacity-80">
                      {members.length} aluno{members.length === 1 ? '' : 's'}
                    </span>
                  )}
                </span>
                <span className="font-display text-xl font-bold">{team.points}</span>
                {hasMembers && (expanded ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />)}
              </button>
              {expanded && (
                <ul className="border-t border-current/20 px-3 py-2 text-xs space-y-0.5">
                  {members.length === 0 && <li className="opacity-80">Nenhum aluno nesta equipe.</li>}
                  {members.map(m => (
                    <li key={m.user_id} className="flex justify-between gap-2">
                      <span className="truncate">{m.display_name}</span>
                      {m.ra && <span className="shrink-0 opacity-75">{m.ra}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      {!game.liveSessionId && (
        <p className="mt-3 text-[11px] text-muted-foreground">Partida sem turma: os integrantes aparecem quando o quiz é jogado pela sala da turma.</p>
      )}
    </aside>
  );
};

export default RankingPanel;
