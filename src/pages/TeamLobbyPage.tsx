import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Drama, Eye, EyeOff, Loader2, Maximize2, Play, Search, Shuffle, Trash2, UserPlus, Users } from 'lucide-react';
import AppHeader from '@/components/AppHeader';
import EmptyState from '@/components/EmptyState';
import TeamColorPicker from '@/components/TeamColorPicker';
import QrFullscreen from '@/components/QrFullscreen';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useGame } from '@/context/GameContext';
import { useToast } from '@/hooks/use-toast';
import { ClassStudent, fetchClassStudents } from '@/lib/classService';
import {
  QuizPlayer, QuizSession, addQuizPlayer, fetchQuizPlayers, fetchQuizSession, quizControl, quizJoinUrl,
  removeQuizPlayer, updateQuizPlayer, updateQuizSession, usePolling, teamJoinCode } from '@/lib/liveQuizService';
import { getTeamStyle, renameForColor } from '@/lib/teamStyles';

/**
 * Sala do quiz por equipe: os alunos entram pelo QR Code da equipe (ou o professor
 * adiciona pelo nome/RA), o professor escolhe os impostores e começa a partida.
 */
const TeamLobbyPage = () => {
  const { sessionId = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { game, startGame, setLiveSession, loadTeams } = useGame();
  const [session, setSession] = useState<QuizSession | null>(null);
  const [players, setPlayers] = useState<QuizPlayer[]>([]);
  const [roster, setRoster] = useState<ClassStudent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [projecting, setProjecting] = useState<number | null>(null);
  const [search, setSearch] = useState<Record<number, string>>({});
  const [starting, setStarting] = useState(false);
  // A sala costuma estar projetada: os impostores só aparecem quando o professor pede.
  const [showImpostors, setShowImpostors] = useState(false);

  useEffect(() => {
    fetchQuizSession(sessionId)
      .then(async s => {
        setSession(s);
        setRoster(await fetchClassStudents(s.class_id));
        if (s.status !== 'lobby') navigate(s.status === 'finished' ? '/gamificacao' : '/game', { replace: true });
      })
      .catch(() => setError('Sala não encontrada.'));
  }, [sessionId]);

  usePolling(async () => setPlayers(await fetchQuizPlayers(sessionId)), 2000, Boolean(session));

  const inSession = useMemo(() => new Set(players.map(p => p.user_id)), [players]);

  if (error) return <EmptyState icon={Users} title="Sala indisponível" description={error} />;
  if (!session) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="w-7 h-7 text-primary animate-spin" /></div>;

  const backTo = `/turmas/${session.class_id}?aba=gamificacao`;

  const add = async (st: ClassStudent, teamIdx: number) => {
    try {
      await addQuizPlayer({ session_id: session.id, user_id: st.user_id, display_name: st.display_name, ra: st.ra, team_idx: teamIdx });
      setPlayers(await fetchQuizPlayers(session.id));
      setSearch(prev => ({ ...prev, [teamIdx]: '' }));
    } catch {
      toast({ title: 'Erro ao adicionar aluno', variant: 'destructive' });
    }
  };

  const remove = async (p: QuizPlayer) => {
    await removeQuizPlayer(session.id, p.user_id);
    setPlayers(prev => prev.filter(x => x.user_id !== p.user_id));
  };

  // Um impostor por equipe
  const toggleImpostor = async (p: QuizPlayer) => {
    const next = !p.is_impostor;
    const others = players.filter(x => x.team_idx === p.team_idx && x.user_id !== p.user_id && x.is_impostor);
    await Promise.all([
      updateQuizPlayer(session.id, p.user_id, { is_impostor: next }),
      ...(next ? others.map(o => updateQuizPlayer(session.id, o.user_id, { is_impostor: false })) : []),
    ]);
    setPlayers(prev => prev.map(x =>
      x.user_id === p.user_id ? { ...x, is_impostor: next }
        : next && x.team_idx === p.team_idx ? { ...x, is_impostor: false } : x));
  };

  const setImpostorEnabled = async (v: boolean) => {
    await updateQuizSession(session.id, { impostor_enabled: v });
    setSession({ ...session, impostor_enabled: v });
  };

  const setMaxScore = async (v: number) => {
    if (!v || v <= 0) return;
    setSession({ ...session, max_score: v });
    await updateQuizSession(session.id, { max_score: v });
  };

  // Distribui os alunos da turma que ainda não estão na sala, equilibrando as equipes
  const distribute = async () => {
    const free = roster.filter(s => !inSession.has(s.user_id)).sort(() => Math.random() - 0.5);
    const counts = session.teams.map(t => players.filter(p => p.team_idx === t.idx).length);
    for (const st of free) {
      const idx = counts.indexOf(Math.min(...counts));
      counts[idx] += 1;
      await addQuizPlayer({ session_id: session.id, user_id: st.user_id, display_name: st.display_name, ra: st.ra, team_idx: idx });
    }
    setPlayers(await fetchQuizPlayers(session.id));
    toast({ title: `${free.length} aluno${free.length === 1 ? '' : 's'} distribuído${free.length === 1 ? '' : 's'}` });
  };

  const changeTeamColor = async (idx: number, color: number) => {
    const teams = session.teams.map(t => (t.idx === idx ? { ...t, color, name: renameForColor(t.name, color) } : t));
    setSession({ ...session, teams });
    await updateQuizSession(session.id, { teams }).catch(() => {});
  };

  const start = async () => {
    setStarting(true);
    try {
      await quizControl(session.id, 'start');
      loadTeams(session.teams.map(t => t.name), session.teams.map(t => t.color));
      startGame(session.statements);
      setLiveSession(session.id);
      navigate('/game');
    } catch {
      toast({ title: 'Não foi possível começar a partida', variant: 'destructive' });
      setStarting(false);
    }
  };

  const projected = projecting !== null ? session.teams[projecting] : null;

  return (
    <div className="min-h-screen bg-background bg-grid-pattern">
      <AppHeader homeTo="/gamificacao" maxWidth="max-w-6xl">
        <Button variant="ghost" size="sm" onClick={() => navigate(backTo)} className="gap-1.5 text-xs hover:bg-secondary">
          <ArrowLeft className="w-4 h-4" /> Voltar
        </Button>
      </AppHeader>

      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Quiz por equipe · sala de espera</p>
            <h1 className="font-display text-2xl md:text-3xl font-bold">{session.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              1. Cada equipe lê o próprio QR Code (ou digita o código da equipe em /entrar). 2. Confira os alunos. 3. Clique em <strong>Começar partida</strong>.
            </p>
            <p className="text-sm text-muted-foreground">
              Cada equipe tem seu QR Code. O aluno escaneia, entra com RA e senha e cai na equipe certa.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-2" onClick={distribute} disabled={roster.length === 0}>
              <Shuffle className="w-4 h-4" /> Distribuir alunos da turma
            </Button>
            <Button className="gap-2" onClick={start} disabled={starting || players.length === 0}>
              {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Começar partida
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 rounded-xl border border-border bg-card p-4">
          <label className="flex items-center gap-3 text-sm">
            <Switch checked={session.impostor_enabled} onCheckedChange={setImpostorEnabled} />
            <span>
              <span className="font-semibold flex items-center gap-1.5"><Drama className="w-4 h-4 text-primary" /> Dinâmica do impostor</span>
              <span className="block text-xs text-muted-foreground">
                Um aluno por equipe tenta atrapalhar, e só você sabe quem é. Se a equipe dele não vencer, ele leva a nota máxima; se vencer, só ele fica sem nota.
              </span>
            </span>
          </label>
          {session.impostor_enabled && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowImpostors(v => !v)}
              className="gap-1.5 bg-transparent text-xs hover:bg-secondary"
            >
              {showImpostors ? <><EyeOff className="w-3.5 h-3.5" /> Ocultar impostores</> : <><Eye className="w-3.5 h-3.5" /> Escolher impostores</>}
            </Button>
          )}
          {session.graded === false ? (
            <span className="rounded-full bg-secondary px-3 py-1 text-xs">Sem nota (só diversão)</span>
          ) : (
          <div className="flex items-center gap-2">
            <Label htmlFor="max-score" className="text-sm">Nota da vencedora</Label>
            <Input
              id="max-score"
              type="number"
              min={1}
              step={0.5}
              value={session.max_score}
              onChange={e => setMaxScore(Number(e.target.value))}
              className="w-20 bg-background"
            />
          </div>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {session.teams.map(team => {
            const style = getTeamStyle(team.idx, team.color);
            const members = players.filter(p => p.team_idx === team.idx);
            const term = (search[team.idx] || '').trim().toLowerCase();
            const matches = term
              ? roster.filter(s => !inSession.has(s.user_id) &&
                  (s.display_name.toLowerCase().includes(term) || (s.ra || '').toLowerCase().includes(term))).slice(0, 5)
              : [];
            return (
              <div key={team.idx} className={`flex flex-col rounded-xl ${style.card} p-4 shadow-md`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-2 font-display text-lg font-bold">
                      {team.name}
                      <TeamColorPicker
                        value={team.color ?? team.idx}
                        used={session.teams.filter(t => t.idx !== team.idx).map(t => t.color ?? t.idx)}
                        onChange={c => changeTeamColor(team.idx, c)}
                      />
                    </p>
                    <p className="text-xs opacity-80">{members.length} aluno{members.length === 1 ? '' : 's'}</p>
                  </div>
                  <button
                    onClick={() => setProjecting(team.idx)}
                    className="rounded-lg bg-white p-1.5 shadow hover:scale-105 transition-transform"
                    aria-label={`Projetar QR Code da ${team.name}`}
                    title="Projetar QR Code"
                  >
                    <QRCodeSVG value={quizJoinUrl(session.join_code, team.idx)} size={64} level="M" />
                  </button>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="rounded bg-white/90 px-2 py-0.5 font-mono text-sm font-bold tracking-wider text-[#313841]" title="Código da equipe">
                    {teamJoinCode(session.join_code, team.idx)}
                  </span>
                  <button onClick={() => setProjecting(team.idx)} className="inline-flex items-center gap-1 text-[11px] opacity-80 hover:opacity-100">
                    <Maximize2 className="w-3 h-3" /> projetar
                  </button>
                </div>

                <ul className="mt-3 flex-1 space-y-1.5">
                  {members.map(p => (
                    <li key={p.user_id} className="flex items-center gap-2 rounded-lg bg-white/90 px-2.5 py-1.5 text-[#313841]">
                      <div className="flex-1 min-w-0">
                        <p className="truncate text-sm font-medium">{p.display_name}</p>
                        {p.ra && <p className="font-mono text-[10px] text-[#3a4750]">{p.ra}</p>}
                      </div>
                      {session.impostor_enabled && showImpostors && (
                        <button
                          onClick={() => toggleImpostor(p)}
                          className={`rounded-md px-1.5 py-1 text-[11px] font-semibold ${p.is_impostor ? 'bg-[#313841] text-white' : 'text-[#3a4750] hover:bg-black/5'}`}
                          title={p.is_impostor ? 'É o impostor' : 'Marcar como impostor'}
                          aria-pressed={p.is_impostor}
                        >
                          <Drama className="inline w-3.5 h-3.5" /> {p.is_impostor ? 'Impostor' : ''}
                        </button>
                      )}
                      <button onClick={() => remove(p)} className="rounded p-1 text-[#3a4750] hover:text-red-600" aria-label={`Remover ${p.display_name}`}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                  {members.length === 0 && <li className="text-xs opacity-80">Aguardando alunos…</li>}
                </ul>

                <div className="relative mt-3">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 w-3.5 h-3.5 -translate-y-1/2 text-[#3a4750]" />
                  <input
                    value={search[team.idx] || ''}
                    onChange={e => setSearch(prev => ({ ...prev, [team.idx]: e.target.value }))}
                    placeholder="Adicionar por nome ou RA"
                    className="h-9 w-full rounded-md bg-white pl-8 pr-2 text-sm text-[#313841] placeholder:text-[#3a4750]/70 focus:outline-none focus:ring-2 focus:ring-[#313841]"
                  />
                  {matches.length > 0 && (
                    <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-md bg-white text-[#313841] shadow-lg">
                      {matches.map(s => (
                        <li key={s.user_id}>
                          <button onClick={() => add(s, team.idx)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[#eeeeee]">
                            <UserPlus className="w-3.5 h-3.5 shrink-0" />
                            <span className="flex-1 truncate">{s.display_name}</span>
                            <span className="font-mono text-[10px] text-[#3a4750]">{s.ra}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {projected && (
        <QrFullscreen
          url={quizJoinUrl(session.join_code, projected.idx)}
          code={teamJoinCode(session.join_code, projected.idx)}
          title={projected.name}
          subtitle={`Escaneie para entrar na equipe · ${session.title}`}
          tone={getTeamStyle(projected.idx, projected.color).card}
          onClose={() => setProjecting(null)}
        />
      )}
    </div>
  );
};

export default TeamLobbyPage;
