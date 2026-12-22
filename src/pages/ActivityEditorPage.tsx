import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import PeriodSelect from '@/components/PeriodSelect';
import { ArrowLeft, CheckCircle2, Circle, ClipboardPaste, Code2, Loader2, Lock, Plus, Printer, Save, Trash2 } from 'lucide-react';
import LabQuestionFields from '@/components/lab/LabQuestionFields';
import ExamConfigFields, { DEFAULT_EXAM } from '@/components/exam/ExamConfigFields';
import ExamMonitor from '@/components/exam/ExamMonitor';
import ReviewSheet from '@/components/ReviewSheet';
import { newLab } from '@/lib/lab';
import { isTech } from '@/lib/institution';
import BulkImportDialog from '@/components/BulkImportDialog';
import type { ParsedQuestion } from '@/lib/bulkImport';
import TeacherLayout from '@/components/TeacherLayout';
import EmptyState from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import {
  ActivityQuestion, ActivityStatus, ExamConfig, fetchAttempts, ClassRoom, ClassStudent, STATUS_LABEL, Submission,
  deleteActivity, deleteSubmission, fetchActivity, fetchClass, fetchClassStudents, fetchSubmissions, friendlyError, saveActivity,
} from '@/lib/classService';
import { formatGrade, gradeTone, toTen } from '@/lib/grades';
import { hasPeriods } from '@/lib/periods';

const LETTERS = 'ABCDEFGH';
const today = () => new Date().toISOString().slice(0, 10);

const newQuestion = (kind: 'multiple' | 'truefalse' | 'code'): ActivityQuestion => ({
  position: 0,
  prompt: '',
  kind: kind === 'code' ? 'code' : 'choice',
  lab: kind === 'code' ? newLab('sql') : null,
  options: kind === 'code' ? [] : kind === 'truefalse' ? ['Verdadeiro', 'Falso'] : ['', '', '', ''],
  correct_index: 0,
  points: 1,
});

const ActivityEditorPage = () => {
  const { classId = '', activityId } = useParams();
  const isNew = !activityId || activityId === 'nova';
  const navigate = useNavigate();
  const { tenant } = useAuth();
  const { toast } = useToast();

  const [classRoom, setClassRoom] = useState<ClassRoom | null>(null);
  const [students, setStudents] = useState<ClassStudent[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [appliedOn, setAppliedOn] = useState(today());
  const [searchParams] = useSearchParams();
  const [period, setPeriod] = useState<number | null>(Number(searchParams.get('periodo')) || null);
  const [maxScore, setMaxScore] = useState('10');
  const [status, setStatus] = useState<ActivityStatus>('draft');
  const [questions, setQuestions] = useState<ActivityQuestion[]>([newQuestion('multiple')]);

  const [exam, setExam] = useState(false);
  const [examConfig, setExamConfig] = useState<ExamConfig>(DEFAULT_EXAM);
  const [attempted, setAttempted] = useState(false);
  const [reviewing, setReviewing] = useState<Submission | null>(null);
  const [tab, setTab] = useState('editar');

  useEffect(() => {
    setLoading(true);
    const load = async () => {
      const [cls, st] = await Promise.all([fetchClass(classId), fetchClassStudents(classId)]);
      setClassRoom(cls);
      setStudents(st);
      if (!isNew && activityId) {
        const { activity, questions: qs } = await fetchActivity(activityId);
        setTitle(activity.title);
        setDescription(activity.description || '');
        setAppliedOn(activity.applied_on);
        setPeriod(activity.period ?? null);
        setMaxScore(String(activity.max_score));
        setStatus(activity.status);
        setQuestions(qs.length ? qs : [newQuestion('multiple')]);
        setExam(!!activity.exam);
        setExamConfig(activity.exam ? activity.exam_config ?? DEFAULT_EXAM : DEFAULT_EXAM);
        const subs = await fetchSubmissions([activity.id]);
        setSubmissions(subs);
        if (activity.exam) setAttempted((await fetchAttempts(activity.id)).length > 0);
        setTab(activity.exam && activity.status === 'open' ? 'prova' : subs.length > 0 ? 'resultados' : 'editar');
      }
    };
    load()
      .catch(err => setError(friendlyError(err, 'Atividade não encontrada.')))
      .finally(() => setLoading(false));
  }, [classId, activityId, isNew]);

  const locked = submissions.length > 0 || attempted;
  const paper = exam && examConfig.answer === 'paper';
  const canCode = isTech(classRoom?.area) || questions.some(q => q.kind === 'code');
  const reviewable = submissions.some(s => Object.keys(s.review ?? {}).length > 0);
  const refresh = async (next?: ActivityStatus) => {
    if (next) setStatus(next);
    if (activityId) setSubmissions(await fetchSubmissions([activityId]));
  };

  const isBlank = (q: ActivityQuestion) => q.kind !== 'code' && !q.prompt.trim() && q.options.every(o => !o.trim() || o === 'Verdadeiro' || o === 'Falso');

  const importQuestions = (parsed: ParsedQuestion[], replace: boolean) =>
    setQuestions(prev => [
      // A pergunta vazia inicial não fica na frente das importadas.
      ...(replace ? [] : prev.filter(q => !isBlank(q))),
      ...parsed.map(p => ({ position: 0, prompt: p.prompt, options: p.options, correct_index: p.correct_index, points: p.points })),
    ]);

  const updateQuestion = (idx: number, patch: Partial<ActivityQuestion>) =>
    setQuestions(prev => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));

  const updateOption = (qIdx: number, oIdx: number, value: string) =>
    setQuestions(prev => prev.map((q, i) => (i === qIdx ? { ...q, options: q.options.map((o, j) => (j === oIdx ? value : o)) } : q)));

  const addOption = (qIdx: number) =>
    setQuestions(prev => prev.map((q, i) => (i === qIdx && q.options.length < 6 ? { ...q, options: [...q.options, ''] } : q)));

  const removeOption = (qIdx: number, oIdx: number) =>
    setQuestions(prev => prev.map((q, i) => {
      if (i !== qIdx || q.options.length <= 2) return q;
      const options = q.options.filter((_, j) => j !== oIdx);
      const correct = q.correct_index === oIdx ? 0 : q.correct_index > oIdx ? q.correct_index - 1 : q.correct_index;
      return { ...q, options, correct_index: correct };
    }));

  const validation = useMemo(() => {
    if (!title.trim()) return 'Dê um título para a atividade.';
    if (!(Number(maxScore) > 0)) return 'A nota máxima precisa ser maior que zero.';
    if (questions.length === 0) return 'Adicione pelo menos uma pergunta.';
    for (const [i, q] of questions.entries()) {
      if (!q.prompt.trim()) return `Escreva o enunciado da pergunta ${i + 1}.`;
      if (q.kind === 'code' && !q.lab) return `Escolha a linguagem da pergunta ${i + 1}.`;
      if (q.options.some(o => !o.trim())) return `Preencha todas as alternativas da pergunta ${i + 1}.`;
      if (!(q.points > 0)) return `A pergunta ${i + 1} precisa valer pelo menos 1 ponto.`;
    }
    return null;
  }, [title, maxScore, questions]);

  const handleSave = async (nextStatus?: ActivityStatus) => {
    if (!tenant || !classRoom || validation) return;
    setSaving(true);
    try {
      const finalStatus = nextStatus ?? status;
      const id = await saveActivity(
        isNew ? null : activityId!,
        {
          class_id: classRoom.id,
          tenant_id: tenant.id,
          title: title.trim(),
          description: description.trim() || null,
          applied_on: appliedOn,
          period: hasPeriods(classRoom) ? period : null,
          max_score: Number(maxScore),
          status: finalStatus,
          exam,
          exam_config: exam ? examConfig : {},
        },
        locked ? null : questions,
      );
      setStatus(finalStatus);
      toast({ title: finalStatus === 'open' && status !== 'open' ? 'Atividade publicada para a turma!' : 'Atividade salva' });
      if (isNew) navigate(`/turmas/${classRoom.id}/atividades/${id}`, { replace: true });
    } catch (err) {
      toast({ title: friendlyError(err, 'Erro ao salvar atividade'), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (isNew || !activityId) return;
    try {
      await deleteActivity(activityId);
      toast({ title: 'Atividade excluída' });
      navigate(`/turmas/${classId}?aba=atividades`);
    } catch {
      toast({ title: 'Erro ao excluir', variant: 'destructive' });
    }
  };

  const handleResetSubmission = async (s: Submission) => {
    try {
      await deleteSubmission(s.id);
      setSubmissions(prev => prev.filter(x => x.id !== s.id));
      toast({ title: 'Entrega liberada para refazer' });
    } catch {
      toast({ title: 'Erro ao liberar entrega', variant: 'destructive' });
    }
  };

  if (loading) {
    return <TeacherLayout><div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div></TeacherLayout>;
  }
  if (error || !classRoom) {
    return <TeacherLayout><EmptyState icon={Circle} title="Atividade indisponível" description={error || undefined} /></TeacherLayout>;
  }

  const totalPoints = questions.reduce((s, q) => s + (Number(q.points) || 0), 0);
  const graded = submissions.filter(s => !s.needs_review);
  const avg = graded.length ? graded.reduce((s, x) => s + toTen(x), 0) / graded.length : null;

  const editor = (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="space-y-4">
        {locked && (
          <div className="flex items-start gap-3 rounded-xl border border-primary/40 bg-primary/10 p-4 text-sm">
            <Lock className="w-4 h-4 mt-0.5 text-primary shrink-0" />
            Já existem respostas, então as perguntas estão travadas para não mudar notas já dadas. Ainda dá para mudar título, data, nota e situação.
          </div>
        )}

        {questions.map((q, qi) => (
          <div key={qi} className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-display text-sm font-semibold text-primary">Pergunta {qi + 1}</span>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground">Pontos</Label>
                <Input
                  type="number"
                  min={1}
                  step={1}
                  value={q.points}
                  disabled={locked}
                  onChange={e => updateQuestion(qi, { points: Number(e.target.value) })}
                  className="h-8 w-16 bg-background text-center"
                />
                {!locked && questions.length > 1 && (
                  <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-secondary" onClick={() => setQuestions(prev => prev.filter((_, i) => i !== qi))} aria-label="Remover pergunta">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </div>
            <Textarea
              value={q.prompt}
              disabled={locked}
              onChange={e => updateQuestion(qi, { prompt: e.target.value })}
              placeholder="Enunciado da pergunta"
              className="min-h-[72px] bg-background"
            />
            {q.kind === 'code' && q.lab ? (
              <LabQuestionFields lab={q.lab} disabled={locked} onChange={lab => updateQuestion(qi, { lab })} />
            ) : (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Clique na letra para marcar a resposta certa.</p>
              {q.options.map((opt, oi) => {
                const correct = q.correct_index === oi;
                return (
                  <div key={oi} className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => updateQuestion(qi, { correct_index: oi })}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-display text-sm font-bold transition-colors ${correct ? 'border-success bg-success/20 text-success' : 'border-border text-muted-foreground hover:border-primary'}`}
                      aria-label={`Marcar alternativa ${LETTERS[oi]} como correta`}
                    >
                      {correct ? <CheckCircle2 className="w-4 h-4" /> : LETTERS[oi]}
                    </button>
                    <Input
                      value={opt}
                      disabled={locked}
                      onChange={e => updateOption(qi, oi, e.target.value)}
                      placeholder={`Alternativa ${LETTERS[oi]}`}
                      className="bg-background"
                    />
                    {!locked && q.options.length > 2 && (
                      <Button size="sm" variant="ghost" className="h-9 w-9 p-0 text-muted-foreground hover:bg-secondary" onClick={() => removeOption(qi, oi)} aria-label="Remover alternativa">
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                );
              })}
              {!locked && q.options.length < 6 && (
                <Button size="sm" variant="ghost" className="gap-1.5 text-xs hover:bg-secondary" onClick={() => addOption(qi)}>
                  <Plus className="w-3.5 h-3.5" /> Alternativa
                </Button>
              )}
            </div>
            )}
          </div>
        ))}

        {!locked && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-2" onClick={() => setQuestions(prev => [...prev, newQuestion('multiple')])}>
              <Plus className="w-4 h-4" /> Múltipla escolha
            </Button>
            <Button variant="outline" className="gap-2" onClick={() => setQuestions(prev => [...prev, newQuestion('truefalse')])}>
              <Plus className="w-4 h-4" /> Verdadeiro ou falso
            </Button>
            {canCode && (
              <Button variant="outline" className="gap-2" onClick={() => setQuestions(prev => [...prev.filter(q => !isBlank(q)), newQuestion('code')])}>
                <Code2 className="w-4 h-4" /> Código ou banco de dados
              </Button>
            )}
            <Button variant="outline" className="gap-2" onClick={() => setImportOpen(true)}>
              <ClipboardPaste className="w-4 h-4" /> Colar texto
            </Button>
            <BulkImportDialog
              kind="questions"
              open={importOpen}
              onOpenChange={setImportOpen}
              hasItems={questions.some(q => !isBlank(q))}
              onImport={importQuestions}
            />
            {!canCode && <p className="w-full text-xs text-muted-foreground">Quer exercício de programação ou banco de dados? Em “Editar turma”, defina a área como Tecnologia.</p>}
          </div>
        )}
      </div>

      {/* Configurações */}
      <aside className="space-y-4 lg:sticky lg:top-6 self-start">
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="act-title">Título</Label>
            <Input id="act-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex: Revisão de SQL" className="bg-background" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="act-desc">Instruções (opcional)</Label>
            <Textarea id="act-desc" value={description} onChange={e => setDescription(e.target.value)} className="min-h-[64px] bg-background" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="act-date">Aplicação</Label>
              <Input id="act-date" type="date" value={appliedOn} onChange={e => setAppliedOn(e.target.value)} className="bg-background" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="act-max">Vale (nota)</Label>
              <Input id="act-max" type="number" min={1} step={0.5} value={maxScore} onChange={e => setMaxScore(e.target.value)} className="bg-background" />
            </div>
            <PeriodSelect classRoom={classRoom} value={period} onChange={setPeriod} className="col-span-2" />
          </div>
          <ExamConfigFields exam={exam} config={examConfig} disabled={locked} onChange={(e, c) => { setExam(e); setExamConfig(c); }} />
          <div className="space-y-2">
            <Label>Situação</Label>
            <Select value={status} onValueChange={v => setStatus(v as ActivityStatus)}>
              <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(STATUS_LABEL) as ActivityStatus[]).map(s => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Rascunho: só você vê. Aberta: alunos respondem. Encerrada: não aceita mais entregas.
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            {questions.length} pergunta{questions.length === 1 ? '' : 's'} · {totalPoints} ponto{totalPoints === 1 ? '' : 's'} → nota de 0 a {formatGrade(Number(maxScore) || 0)}
          </p>
          {validation && <p className="text-xs text-danger">{validation}</p>}
          <div className="flex flex-col gap-2">
            {status === 'draft' && (
              <Button onClick={() => handleSave('open')} disabled={saving || Boolean(validation)} className="gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Salvar e publicar
              </Button>
            )}
            <Button variant={status === 'draft' ? 'outline' : 'default'} onClick={() => handleSave()} disabled={saving || Boolean(validation)} className="gap-2">
              <Save className="w-4 h-4" /> Salvar
            </Button>
            {!isNew && (
              <Button asChild variant="outline" className="gap-2 bg-transparent">
                <Link to={`/turmas/${classRoom.id}/atividades/${activityId}/imprimir`}><Printer className="w-4 h-4" /> Imprimir</Link>
              </Button>
            )}
            {!isNew && (
              <Button variant="ghost" className="gap-2 text-muted-foreground hover:text-destructive hover:bg-secondary" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="w-4 h-4" /> Excluir atividade
              </Button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );

  const results = (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Entregas', value: `${submissions.length}/${students.length}` },
          { label: 'Média da turma', value: formatGrade(avg) },
          { label: 'Pendentes', value: String(Math.max(0, students.length - submissions.length)) },
        ].map(s => (
          <div key={s.label} className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="font-display text-2xl font-bold text-primary">{s.value}</p>
          </div>
        ))}
      </div>

      {questions.length > 0 && submissions.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="font-display text-sm font-semibold mb-3">Acerto por pergunta</p>
          <div className="space-y-3">
            {questions.map((q, i) => {
              const hits = submissions.filter(s => { const r = q.id && s.review?.[q.id]; return r ? r.points !== null && r.points >= r.max : q.id && s.answers?.[q.id] === q.correct_index; }).length;
              const pct = Math.round((hits / submissions.length) * 100);
              return (
                <div key={q.id ?? i}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="truncate">{i + 1}. {q.prompt}</span>
                    <span className="font-display shrink-0">{pct}%</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-secondary">
                    <div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="px-4 py-3 font-medium">Aluno</th>
              <th className="px-4 py-3 text-center font-medium">Acertos</th>
              <th className="px-4 py-3 text-center font-medium">Nota</th>
              <th className="px-4 py-3 text-center font-medium">Entregue em</th>
              <th className="px-2 py-3" />
            </tr>
          </thead>
          <tbody>
            {students.map(st => {
              const s = submissions.find(x => x.user_id === st.user_id);
              return (
                <tr key={st.user_id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3 font-medium">{st.display_name}</td>
                  <td className="px-4 py-3 text-center">{s ? `${s.correct_count}/${s.question_count}` : '—'}</td>
                  <td className={`px-4 py-3 text-center font-display font-bold ${gradeTone(s ? toTen(s) : null)}`}>
                    {s?.needs_review ? <span className="text-xs font-semibold text-primary">corrigir</span> : s ? formatGrade(s.score) : <span className="text-xs font-normal text-muted-foreground">pendente</span>}
                  </td>
                  <td className="px-4 py-3 text-center text-xs text-muted-foreground">
                    {s ? new Date(s.submitted_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-2 py-3 text-right">
                    {s && reviewable && Object.keys(s.review ?? {}).length > 0 && (
                      <Button size="sm" variant={s.needs_review ? 'default' : 'ghost'} className="mr-1 h-8 text-xs" onClick={() => setReviewing(s)}>{s.needs_review ? 'Corrigir' : 'Ver correção'}</Button>
                    )}
                    {s && (
                      <Button size="sm" variant="ghost" className="h-8 text-xs hover:bg-secondary" onClick={() => handleResetSubmission(s)}>
                        Liberar refazer
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {students.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nenhum aluno na turma ainda.</p>}
      </div>
    </div>
  );

  return (
    <TeacherLayout
      title={isNew ? 'Nova atividade' : title || 'Atividade'}
      subtitle={
        <Link to={`/turmas/${classRoom.id}?aba=atividades`} className="inline-flex items-center gap-1 hover:text-primary">
          <ArrowLeft className="w-3.5 h-3.5" /> {classRoom.name}
        </Link>
      }
    >
      {isNew ? editor : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="mb-6 p-1">
            <TabsTrigger value="editar" className="px-4 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Perguntas</TabsTrigger>
            <TabsTrigger value="resultados" className="px-4 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              Resultados ({submissions.length})
            </TabsTrigger>
            {exam && <TabsTrigger value="prova" className="px-4 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Acompanhar prova</TabsTrigger>}
          </TabsList>
          <TabsContent value="editar">{editor}</TabsContent>
          <TabsContent value="resultados">{results}</TabsContent>
          {exam && <TabsContent value="prova"><ExamMonitor activityId={activityId!} status={status} students={students} questionCount={questions.length} paper={paper} onChanged={refresh} /></TabsContent>}
        </Tabs>
      )}

      <ReviewSheet
        submission={reviewing}
        studentName={students.find(st => st.user_id === reviewing?.user_id)?.display_name ?? 'aluno'}
        questions={questions}
        onClose={() => setReviewing(null)}
        onSaved={s => setSubmissions(prev => prev.map(x => (x.id === s.id ? s : x)))}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir “{title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              A atividade, as perguntas e todas as {submissions.length} entregas serão apagadas, e as notas saem do boletim. Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </TeacherLayout>
  );
};

export default ActivityEditorPage;
