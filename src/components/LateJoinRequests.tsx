import { useState } from 'react';
import { Check, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { QuizPlayer, pickTeamForLateJoiner, removeQuizPlayer, updateQuizPlayer } from '@/lib/liveQuizService';

interface Props {
  sessionId: string;
  players: QuizPlayer[];
  /** Equipes com pontos (quiz por equipe). Sem equipes = individual. */
  teams?: { name: string; points: number }[];
  onChange: () => void;
}

/** Aviso ao professor: aluno chegou com o quiz em andamento. Aceitar coloca na partida (e escolhe a equipe). */
const LateJoinRequests = ({ sessionId, players, teams, onChange }: Props) => {
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const pending = players.filter(p => p.pending);
  if (pending.length === 0) return null;

  const approve = async (p: QuizPlayer) => {
    setBusy(p.user_id);
    try {
      const team_idx = teams && teams.length ? pickTeamForLateJoiner(teams, players) : null;
      await updateQuizPlayer(sessionId, p.user_id, { pending: false, team_idx });
      toast({ title: team_idx !== null && teams ? `${p.display_name} entrou na ${teams[team_idx].name}` : `${p.display_name} entrou no quiz` });
      onChange();
    } catch {
      toast({ title: 'Não foi possível aceitar', variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const reject = async (p: QuizPlayer) => {
    setBusy(p.user_id);
    try { await removeQuizPlayer(sessionId, p.user_id); onChange(); } finally { setBusy(null); }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[min(92vw,360px)] space-y-2" role="alert" aria-live="polite">
      {pending.map(p => (
        <div key={p.user_id} className="rounded-xl border-2 border-primary bg-card p-4 shadow-2xl animate-in slide-in-from-bottom-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><UserPlus className="h-4 w-4 text-primary" /> Aluno quer entrar no quiz</p>
          <p className="mt-1 text-sm">{p.display_name} {p.ra && <span className="font-mono text-xs text-muted-foreground">({p.ra})</span>}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {teams?.length ? 'Ao aceitar, o sistema coloca na equipe com menos alunos (empate: a com menos pontos).' : 'Ao aceitar, ele responde a partir da pergunta atual.'}
          </p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" className="flex-1 gap-1" disabled={busy === p.user_id} onClick={() => approve(p)}><Check className="h-4 w-4" /> Aceitar</Button>
            <Button size="sm" variant="ghost" className="gap-1" disabled={busy === p.user_id} onClick={() => reject(p)}><X className="h-4 w-4" /> Recusar</Button>
          </div>
        </div>
      ))}
    </div>
  );
};

export default LateJoinRequests;
