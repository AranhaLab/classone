import AnimatedNumber from '@/components/AnimatedNumber';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, BookOpen, CalendarDays, ChevronRight, ClipboardCheck, KeyRound, Loader2, Plus, ScanLine, Sparkles, Trophy } from 'lucide-react';
import StudentShell from '@/components/StudentShell';
import InstallAppBanner from '@/components/InstallAppBanner';
import EmptyState from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/context/AuthContext';
import {
  ACTIVITY_KIND_LABEL, Activity, ClassRoom, ClassStudent, LeaderboardRow, Submission, isQuizActivity,
  fetchActivitiesForClasses, fetchClassesByIds, fetchLeaderboard, fetchMyEnrollments, fetchMySubmissions, friendlyError,
} from '@/lib/classService';
import { AttendanceRecord, AttendanceSession, fetchMyAttendance, frequencyOf, frequencyTone } from '@/lib/attendanceService';
import {
  XP_PER_LEVEL, badgesOf, formatGrade, gradeTone, levelOf, periodLabel, periodOf, toTen, xpOf,
} from '@/lib/grades';

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join('') || '?';

const StudentHomePage = () => {
  const { user, studentRa } = useAuth();
  const [filter, setFilter] = useState<string>('');
  const [enrollments, setEnrollments] = useState<ClassStudent[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [attendance, setAttendance] = useState<{ sessions: AttendanceSession[]; records: AttendanceRecord[] }>({ sessions: [], records: [] });
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [rankClassId, setRankClassId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    (async () => {
      const enr = await fetchMyEnrollments(user.id);
      const ids = enr.map(e => e.class_id);
      const [cls, acts, subs] = await Promise.all([
        fetchClassesByIds(ids),
        fetchActivitiesForClasses(ids),
        fetchMySubmissions(user.id),
      ]);
      setEnrollments(enr);
      setClasses(
        [...cls].sort((a, b) =>
          (a.subject || a.name).localeCompare(b.subject || b.name, 'pt-BR') || a.name.localeCompare(b.name, 'pt-BR')),
      );
      setActivities(acts);
      setSubmissions(subs);
      if (cls.length) setRankClassId(cls[0].id);
      // Chamada é opcional: se não houver, a frequência só não aparece.
      fetchMyAttendance(ids, user.id).then(setAttendance).catch(() => undefined);
    })()
      .catch(err => setError(friendlyError(err, 'Não foi possível carregar seus dados.')))
      .finally(() => setLoading(false));
  }, [user?.id]);

  useEffect(() => {
    if (!rankClassId) return;
    fetchLeaderboard(rankClassId).then(setLeaderboard).catch(() => setLeaderboard([]));
  }, [rankClassId]);

  const displayName = (user?.user_metadata?.full_name as string) || enrollments[0]?.display_name || user?.email?.split('@')[0] || 'Aluno';
  const classById = useMemo(() => new Map(classes.map(c => [c.id, c])), [classes]);
  const submissionByActivity = useMemo(() => new Map(submissions.map(s => [s.activity_id, s])), [submissions]);

  const myActivities = activities.filter(a => classById.has(a.class_id));
  const shown = filter ? myActivities.filter(a => a.class_id === filter) : myActivities;
  const pending = shown.filter(a => a.status === 'open' && !submissionByActivity.has(a.id));
  const done = shown.filter(a => submissionByActivity.has(a.id));

  // Resumo por turma (disciplina + turma)
  const classSummary = (c: ClassRoom) => {
    const acts = myActivities.filter(a => a.class_id === c.id);
    const subs = acts.map(a => submissionByActivity.get(a.id)).filter(Boolean) as Submission[];
    const avg = subs.length ? subs.reduce((s, x) => s + toTen(x), 0) / subs.length : null;
    const toDo = acts.filter(a => a.status === 'open' && !submissionByActivity.has(a.id)).length;
    const sessions = attendance.sessions.filter(s => s.class_id === c.id);
    const freq = user ? frequencyOf(user.id, sessions, attendance.records) : null;
    return { avg, toDo, freq };
  };

  const classLabel = (id: string) => {
    const c = classById.get(id);
    return c ? (c.subject ? `${c.subject} · ${c.name}` : c.name) : '';
  };

  const selectClass = (id: string) => {
    const next = filter === id ? '' : id;
    setFilter(next);
    if (next) setRankClassId(next);
  };
  const mySubs = submissions.filter(s => myActivities.some(a => a.id === s.activity_id));

  const xp = xpOf(mySubs);
  const { level, into, progress } = levelOf(xp);
  const average = mySubs.length ? mySubs.reduce((s, x) => s + toTen(x), 0) / mySubs.length : null;
  const badges = badgesOf(mySubs);
  const earned = badges.filter(b => b.earned).length;
  const frequency = user ? frequencyOf(user.id, attendance.sessions, attendance.records) : null;
  const myRa = studentRa || enrollments.find(e => e.ra)?.ra;

  if (loading) {
    return <StudentShell><div className="flex justify-center py-20"><Loader2 className="w-7 h-7 text-primary animate-spin" /></div></StudentShell>;
  }
  if (error) {
    return <StudentShell><EmptyState icon={Sparkles} title="Algo deu errado" description={error} /></StudentShell>;
  }

  return (
    <StudentShell>
      <InstallAppBanner />
      {/* Perfil */}
      <section className="rounded-2xl border border-border bg-card p-6 md:p-8 mb-6 overflow-hidden relative">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary font-display text-3xl font-extrabold text-primary-foreground shadow-lg">
            {initials(displayName)}
          </div>
          <div className="flex-1 min-w-[12rem]">
            <p className="text-sm text-muted-foreground">Olá,</p>
            <h1 className="text-2xl md:text-3xl font-extrabold">{displayName}</h1>
            <p className="text-sm text-muted-foreground">{myRa ? `RA ${myRa} · ` : ''}{classes.length} turma{classes.length === 1 ? '' : 's'}</p>
          </div>
          <div className="text-center">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Nível</p>
            <p className="font-display text-5xl font-extrabold text-primary leading-none"><AnimatedNumber value={level} /></p>
          </div>
        </div>
        <div className="mt-6">
          <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
            <span><span className="font-display font-semibold text-foreground"><AnimatedNumber value={xp} /> XP</span> no total</span>
            <span>{XP_PER_LEVEL - into} XP para o nível {level + 1}</span>
          </div>
          <Progress value={progress * 100} className="h-3 bg-secondary" />
        </div>
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          {[
            { label: 'Entregas', value: <AnimatedNumber value={mySubs.length} /> },
            { label: 'Média geral', value: <AnimatedNumber value={average} format={formatGrade} />, tone: gradeTone(average) },
            { label: 'Conquistas', value: `${earned}/${badges.length}` },
            { label: 'Frequência', value: <AnimatedNumber value={frequency} format={n => `${Math.round(n)}%`} />, tone: frequencyTone(frequency) },
          ].map(s => (
            <div key={s.label} className="rounded-xl bg-secondary/60 p-3">
              <p className={`font-display text-xl font-bold ${s.tone || ''}`}>{s.value}</p>
              <p className="text-[11px] text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {classes.length === 0 ? (
        <EmptyState
          icon={Plus}
          title="Você ainda não está em nenhuma turma"
          description="Leia o QR Code que o professor mostrar ou digite o código da turma. Você entra na turma e na lista de chamada na hora."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild className="gap-2"><Link to="/entrar?ler=1"><ScanLine className="w-4 h-4" /> Ler QR Code</Link></Button>
              <Button asChild variant="outline" className="gap-2"><Link to="/entrar"><KeyRound className="w-4 h-4" /> Digitar código</Link></Button>
            </div>
          }
        />
      ) : (
        <>
        {/* Minhas turmas: disciplina + turma */}
        <section className="mb-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold">
              <BookOpen className="w-5 h-5 text-primary" /> Minhas turmas
            </h2>
            <div className="flex gap-2">
              {filter && (
                <Button size="sm" variant="ghost" className="text-xs hover:bg-secondary" onClick={() => setFilter('')}>Ver todas</Button>
              )}
              <Button asChild size="sm" className="gap-1.5 text-xs">
                <Link to="/entrar?ler=1"><ScanLine className="w-4 h-4" /> Entrar em turma</Link>
              </Button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {classes.map(c => {
              const { avg, toDo, freq } = classSummary(c);
              const active = filter === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectClass(c.id)}
                  aria-pressed={active}
                  className={`rounded-xl border bg-card p-4 text-left transition-shadow hover:shadow-md ${
                    active ? 'border-primary ring-2 ring-primary' : 'border-border'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-display font-bold">{c.subject || 'Sem disciplina'}</p>
                      <p className="truncate text-xs text-muted-foreground">Turma {c.name} · {c.school_year}</p>
                    </div>
                    {toDo > 0 && (
                      <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
                        {toDo} para fazer
                      </span>
                    )}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-lg bg-secondary/60 px-2 py-1.5">
                      <p className={`font-display font-bold ${gradeTone(avg)}`}>{formatGrade(avg)}</p>
                      <p className="text-[10px] text-muted-foreground">Média</p>
                    </div>
                    <div className="rounded-lg bg-secondary/60 px-2 py-1.5">
                      <p className={`font-display font-bold ${frequencyTone(freq)}`}>{freq === null ? '—' : `${freq}%`}</p>
                      <p className="text-[10px] text-muted-foreground">Frequência</p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          {filter && (
            <p className="mt-2 text-xs text-muted-foreground">
              Mostrando atividades e notas de <span className="text-foreground">{classById.get(filter)?.subject || classById.get(filter)?.name}</span>.
            </p>
          )}
        </section>
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-6">
            {/* Para fazer */}
            <section>
              <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold">
                <ClipboardCheck className="w-5 h-5 text-primary" /> Para fazer
                {pending.length > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{pending.length}</span>}
              </h2>
              {pending.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                  Tudo em dia! Nenhuma atividade aberta. 🎉
                </p>
              ) : (
                <div className="space-y-3">
                  {pending.map(a => (
                    <Link
                      key={a.id}
                      to={a.exam ? `/aluno/prova/${a.id}` : `/aluno/atividades/${a.id}`}
                      className="flex items-center gap-4 rounded-xl border-2 border-primary/60 bg-card p-4 hover:shadow-md transition-shadow"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-display font-semibold truncate">{a.title}{a.exam && <span className="ml-2 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">Prova</span>}</p>
                        <p className="text-xs text-muted-foreground">{classLabel(a.class_id)} · vale {formatGrade(a.max_score)}</p>
                      </div>
                      <span className="flex items-center gap-1 text-sm font-semibold text-primary">Responder <ChevronRight className="w-4 h-4" /></span>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* Notas */}
            <section>
              <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold">
                <Award className="w-5 h-5 text-primary" /> Minhas notas
              </h2>
              {done.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                  Suas notas aparecem aqui depois da primeira entrega.
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                  {done.map(a => {
                    const s = submissionByActivity.get(a.id)!;
                    const ten = toTen(s);
                    // Nota de quiz ao vivo não tem correção para abrir.
                    const quiz = isQuizActivity(a);
                    const Row = (quiz ? 'div' : Link) as typeof Link;
                    return (
                      <Row
                        key={a.id}
                        to={quiz ? undefined! : `/aluno/atividades/${a.id}`}
                        className={`flex items-center gap-4 border-b border-border/60 px-4 py-3 last:border-0 ${quiz ? '' : 'hover:bg-secondary/40'}`}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">
                            {a.title}
                            {quiz && a.kind && <span className="ml-2 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">{ACTIVITY_KIND_LABEL[a.kind]}</span>}
                          </p>
                          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <CalendarDays className="w-3 h-3" />
                            {new Date(a.applied_on + 'T12:00:00').toLocaleDateString('pt-BR')} · {periodLabel(periodOf(a.applied_on, 'trimestre'), 'trimestre')} · {classLabel(a.class_id)}
                          </p>
                        </div>
                        <div className="text-right">
                          {s.needs_review ? <p className="text-xs font-medium text-muted-foreground">em correção</p> : <><p className={`font-display text-lg font-bold ${gradeTone(ten)}`}>{formatGrade(s.score)}<span className="text-xs text-muted-foreground">/{formatGrade(s.max_score)}</span></p>
                          <p className="text-[11px] text-muted-foreground">{s.correct_count}/{s.question_count} acertos</p></>}
                        </div>
                      </Row>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <div className="space-y-6">
            {/* Ranking */}
            <section className="rounded-xl border border-border bg-card p-5">
              <h2 className="mb-3 flex items-center gap-2 font-display font-bold">
                <Trophy className="w-5 h-5 text-primary" /> Ranking da turma
              </h2>
              {classes.length > 1 && (
                <div className="mb-3 flex flex-wrap gap-1">
                  {classes.map(c => (
                    <button
                      key={c.id}
                      onClick={() => setRankClassId(c.id)}
                      className={`rounded-full px-3 py-1 text-xs ${rankClassId === c.id ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'}`}
                    >
                      {c.subject || c.name}
                    </button>
                  ))}
                </div>
              )}
              <ol className="space-y-1.5">
                {leaderboard.slice(0, 10).map((r, i) => {
                  const me = r.user_id === user?.id;
                  return (
                    <li key={r.user_id} className={`flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm ${me ? 'bg-primary/20 ring-1 ring-primary' : ''}`}>
                      <span className="w-6 text-center font-display">{['🥇', '🥈', '🥉'][i] && r.xp > 0 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span>
                      <span className="flex-1 truncate">{me ? 'Você' : r.display_name}</span>
                      <span className="font-display text-xs text-primary">{r.xp} XP</span>
                    </li>
                  );
                })}
                {leaderboard.length === 0 && <li className="text-sm text-muted-foreground">Sem dados ainda.</li>}
              </ol>
            </section>

            {/* Conquistas */}
            <section className="rounded-xl border border-border bg-card p-5">
              <h2 className="mb-3 flex items-center gap-2 font-display font-bold">
                <Sparkles className="w-5 h-5 text-primary" /> Conquistas
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {badges.map(b => (
                  <div
                    key={b.id}
                    title={b.description}
                    className={`rounded-xl p-2 text-center ${b.earned ? 'bg-primary/15' : 'bg-secondary/50 opacity-40 grayscale'}`}
                  >
                    <div className="text-2xl">{b.emoji}</div>
                    <p className="mt-1 text-[10px] leading-tight">{b.title}</p>
                  </div>
                ))}
              </div>
            </section>

          </div>
        </div>
        </>
      )}
    </StudentShell>
  );
};

export default StudentHomePage;
