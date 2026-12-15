import { useState, useEffect } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useClasses } from '@/hooks/use-classes';
import PeriodSelect from '@/components/PeriodSelect';
import { hasPeriods } from '@/lib/periods';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const NO_CLASS = 'none';
import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Statement } from '@/types/game';
import { ClipboardPaste, Plus, Trash2, Play, Edit2, Save, Loader2, UserPlus, UserMinus, ArrowLeft, Eye, Users, User } from 'lucide-react';
import { QuizMode, createQuizSession } from '@/lib/liveQuizService';
import { saveQuiz, updateQuiz, SavedQuiz } from '@/lib/quizService';
import { useToast } from '@/hooks/use-toast';
import { getTeamStyle } from '@/lib/teamStyles';
import QuizPreviewDialog from '@/components/QuizPreviewDialog';
import TeamColorPicker from '@/components/TeamColorPicker';
import BulkImportDialog from '@/components/BulkImportDialog';
import type { ParsedStatement } from '@/lib/bulkImport';
import AppHeader from '@/components/AppHeader';
import { useAuth } from '@/context/AuthContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';

const SetupPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const editQuiz = (location.state as any)?.editQuiz as SavedQuiz | undefined;
  const { game, setStatements, startGame, updateTeamName, updateTeamColor, loadTeams, updateTeamPoints, addTeam, removeTeam, setLiveSession } = useGame();
  const [mode, setMode] = useState<QuizMode>(((location.state as any)?.mode as QuizMode) || 'team');
  const [creating, setCreating] = useState(false);
  // Novo quiz começa zerado; só "Editar" traz as afirmações de um quiz salvo.
  const [items, setItems] = useState<Statement[]>(editQuiz ? editQuiz.statements : []);
  const [editingTeam, setEditingTeam] = useState<number | null>(null);
  const [teamNameInput, setTeamNameInput] = useState('');
  const [quizTitle, setQuizTitle] = useState(editQuiz?.title || '');
  const [graded, setGraded] = useState<boolean>(editQuiz?.graded ?? true);
  const [maxScore, setMaxScore] = useState<string>(String(editQuiz?.max_score ?? 10));
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [pointsDialogOpen, setPointsDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const { toast } = useToast();
  const { tenant } = useAuth();
  const { classes } = useClasses();
  const [searchParams] = useSearchParams();
  const [classId, setClassId] = useState<string>(editQuiz?.class_id || searchParams.get('turma') || NO_CLASS);
  const [periodPick, setPeriodPick] = useState<number | null>(editQuiz?.period ?? (Number(searchParams.get('periodo')) || null));
  const selectedClass = classes.find(c => c.id === classId);
  const period = hasPeriods(selectedClass) ? periodPick : null;
  const grade = { graded, max_score: Number(maxScore) > 0 ? Number(maxScore) : 10, team_colors: game.teams.map((t, i) => t.color ?? i), period };
  const backTo = classId !== NO_CLASS ? `/turmas/${classId}?aba=gamificacao` : '/gamificacao';

  // Pre-fill team names when editing
  useEffect(() => {
    if (editQuiz) {
      loadTeams(editQuiz.team_names, editQuiz.team_colors);
    }
  }, []);

  const addItem = () => {
    setItems(prev => [...prev, { id: prev.length + 1, text: '', isTrue: true, justification: '', contentType: 'text' }]);
  };

  const importItems = (parsed: ParsedStatement[], replace: boolean) => {
    setItems(prev => {
      // Linhas vazias (ainda não preenchidas) não ficam na frente das importadas.
      const base = replace ? [] : prev.filter(s => s.text.trim());
      return [...base, ...parsed.map(p => ({ id: 0, text: p.text, isTrue: p.isTrue, justification: p.justification, contentType: 'text' as const }))]
        .map((s, i) => ({ ...s, id: i + 1 }));
    });
  };

  const removeItem = (id: number) => {
    setItems(prev => prev.filter(s => s.id !== id).map((s, i) => ({ ...s, id: i + 1 })));
  };

  const updateItem = (id: number, field: 'text' | 'isTrue' | 'justification' | 'contentType', value: string | boolean) => {
    setItems(prev => prev.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const handleStart = () => {
    const valid = items.filter(s => s.text.trim().length > 0);
    if (valid.length < 1) return;
    if (mode === 'individual') {
      createLive('individual');
      return;
    }
    setPointsDialogOpen(true);
  };

  const validStatements = () =>
    items.filter(s => s.text.trim().length > 0).map((s, i) => ({ ...s, id: i + 1 }));

  // Com turma, a partida vira um quiz ao vivo: alunos entram pelo QR Code e as notas são lançadas no fim.
  const createLive = async (liveMode: QuizMode) => {
    if (!tenant || classId === NO_CLASS) return;
    setCreating(true);
    try {
      const statements = validStatements();
      const session = await createQuizSession({
        tenant_id: tenant.id,
        class_id: classId,
        quiz_id: editQuiz?.id ?? null,
        title: quizTitle.trim() || `Quiz ${new Date().toLocaleDateString('pt-BR')}`,
        mode: liveMode,
        statements,
        teams: liveMode === 'team' ? game.teams.map(t => t.name) : [],
        team_colors: grade.team_colors,
        graded: grade.graded,
        max_score: grade.max_score,
        period,
      });
      if (liveMode === 'team') {
        setStatements(statements);
        navigate(`/jogo/sala/${session.id}`);
      } else {
        navigate(`/quiz-ao-vivo/${session.id}`);
      }
    } catch {
      toast({ title: 'Não foi possível criar a sala do quiz', variant: 'destructive' });
    } finally {
      setCreating(false);
      setPointsDialogOpen(false);
    }
  };

  const confirmStart = () => {
    const statements = validStatements();
    if (statements.length < 1) return;
    if (classId !== NO_CLASS) {
      createLive('team');
      return;
    }
    setLiveSession(null);
    setStatements(statements);
    startGame(statements);
    setPointsDialogOpen(false);
    navigate('/game');
  };

  const validCount = items.filter(s => s.text.trim().length > 0).length;

  const handleSave = async () => {
    const valid = items.filter(s => s.text.trim().length > 0);
    if (valid.length < 1 || !tenant) return;
    const title = quizTitle.trim() || `Quiz ${new Date().toLocaleDateString('pt-BR')}`;
    try {
      setSaving(true);
      const statements = valid.map((s, i) => ({ ...s, id: i + 1 }));
      const teamNames = game.teams.map(t => t.name);
      const linkedClass = classId === NO_CLASS ? null : classId;
      if (editQuiz) {
        await updateQuiz(editQuiz.id, linkedClass, title, statements, teamNames, grade);
        toast({ title: 'Quiz atualizado com sucesso!' });
      } else {
        await saveQuiz(tenant.id, linkedClass, title, statements, teamNames, grade);
        toast({ title: 'Quiz salvo com sucesso!' });
      }
      navigate(backTo);
    } catch {
      toast({ title: 'Erro ao salvar quiz', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background bg-grid-pattern">
      <AppHeader homeTo="/gamificacao">
        <Button variant="ghost" size="sm" onClick={() => navigate(backTo)} className="gap-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-secondary">
          <ArrowLeft className="w-4 h-4" /> Voltar
        </Button>
      </AppHeader>
      <div className="max-w-3xl mx-auto px-4 py-8">
        {/* Título */}
        <div className="mb-8">
          <h1 className="font-display text-2xl md:text-3xl font-bold">Configurar quiz</h1>
          <p className="text-muted-foreground text-sm">
            Monte as equipes e as afirmações da partida de gamificação.
          </p>
        </div>

        {/* Quiz Title */}
        <div className="rounded-xl border border-border bg-card p-5 mb-6">
          <h2 className="font-display text-sm text-primary mb-3">Título do Quiz</h2>
          <Input
            value={quizTitle}
            onChange={e => setQuizTitle(e.target.value)}
            placeholder="Ex: Quiz de Revisão - Aula 5"
            className="bg-background/50"
          />
          <div className="mt-4 space-y-2">
            <Label className="text-xs text-muted-foreground">Turma</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_CLASS}>Sem turma</SelectItem>
                {classes.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <PeriodSelect classRoom={selectedClass} value={periodPick} onChange={setPeriodPick} className="mt-4" />
        </div>

        {/* Modalidade */}
        <div className="grid gap-3 sm:grid-cols-2 mb-6" role="radiogroup" aria-label="Modalidade do quiz">
          {([
            { value: 'team', icon: Users, title: 'Por equipe', text: 'Cores, apostas e placar no telão. Alunos entram na equipe pelo QR Code. Dinâmica do impostor opcional (só o professor vê).' },
            { value: 'individual', icon: User, title: 'Individual', text: 'Pergunta no telão; cada aluno responde no celular em até 1 minuto e vê se acertou.' },
          ] as const).map(opt => {
            const active = mode === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setMode(opt.value)}
                className={`rounded-xl border-2 p-4 text-left transition-colors ${
                  active ? 'border-primary bg-primary text-[#313841]' : 'border-border bg-card hover:border-primary/60'
                }`}
              >
                <p className="flex items-center gap-2 font-display font-bold"><opt.icon className="w-5 h-5" /> {opt.title}</p>
                <p className={`mt-1 text-xs ${active ? 'text-[#313841]/80' : 'text-muted-foreground'}`}>{opt.text}</p>
              </button>
            );
          })}
        </div>
        {/* Nota */}
        {classId !== NO_CLASS && (
          <div className="rounded-xl border border-border bg-card p-5 mb-6">
            <h2 className="font-display text-sm text-primary mb-3">Haverá associação de nota?</h2>
            <div className="flex gap-2" role="radiogroup" aria-label="Vale nota">
              {[{ v: true, label: 'Sim, vale nota' }, { v: false, label: 'Não, só diversão' }].map(o => (
                <button key={String(o.v)} type="button" role="radio" aria-checked={graded === o.v} onClick={() => setGraded(o.v)}
                  className={`flex-1 rounded-lg border-2 px-3 py-2 text-sm font-semibold ${graded === o.v ? 'border-primary bg-primary text-[#313841]' : 'border-border hover:border-primary/60'}`}>
                  {o.label}
                </button>
              ))}
            </div>
            {graded && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Label htmlFor="quiz-max-score" className="text-sm">{mode === 'team' ? 'Nota da equipe vencedora' : 'Nota do 1º colocado'}</Label>
                <Input id="quiz-max-score" type="number" min={0.5} step={0.5} value={maxScore} onChange={e => setMaxScore(e.target.value)} className="w-24 bg-background" />
              </div>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              {!graded
                ? 'A partida não lança nota na turma.'
                : mode === 'team'
                  ? `Cada integrante da equipe vencedora recebe ${grade.max_score} (empate no 1º lugar: todas as empatadas recebem). As outras equipes ficam com 0. A nota entra nas notas da turma.`
                  : `Só o 1º colocado do ranking recebe ${grade.max_score} (empate em pontos: vence o menor tempo médio). Os demais ficam com 0. Entra nas notas da turma.`}
            </p>
          </div>
        )}

        {classId === NO_CLASS && (
          <p className="-mt-3 mb-6 text-xs text-muted-foreground">
            {mode === 'individual'
              ? 'O quiz individual precisa de uma turma: escolha a turma acima.'
              : 'Sem turma, a partida roda só no telão e não gera notas. Escolha uma turma para os alunos entrarem pelo QR Code e receberem nota.'}
          </p>
        )}

        {/* Teams */}
        {mode === 'team' && (
        <div className="rounded-xl border border-border bg-card p-5 mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-sm text-primary">Equipes ({game.teams.length})</h2>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={addTeam}
                disabled={game.teams.length >= 8}
                className="gap-1 text-xs"
              >
                <UserPlus className="w-3 h-3" /> Adicionar
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {game.teams.map((team, idx) => {
              const style = getTeamStyle(idx, game.teams[idx]?.color);
              return (
                <div key={team.id} className={`rounded-lg ${style.card} p-3 text-center relative shadow-md`}>
                  <TeamColorPicker
                    className="absolute top-1 left-1"
                    value={team.color ?? idx}
                    used={game.teams.filter(t => t.id !== team.id).map(t => t.color ?? game.teams.indexOf(t))}
                    onChange={c => updateTeamColor(team.id, c)}
                  />
                  {game.teams.length > 2 && (
                    <button
                      onClick={() => removeTeam(team.id)}
                      className="absolute top-1 right-1 opacity-70 hover:opacity-100 transition-opacity"
                    >
                      <UserMinus className="w-3 h-3" />
                    </button>
                  )}
                  {editingTeam === team.id ? (
                    <div className="flex gap-1">
                      <Input
                        value={teamNameInput}
                        onChange={e => setTeamNameInput(e.target.value)}
                        className="h-8 text-xs border-0 bg-white text-[#313841]"
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            updateTeamName(team.id, teamNameInput);
                            setEditingTeam(null);
                          }
                        }}
                      />
                      <Button size="sm" variant="ghost" className="h-8 px-2" onClick={() => {
                        updateTeamName(team.id, teamNameInput);
                        setEditingTeam(null);
                      }}>✓</Button>
                    </div>
                  ) : (
                    <button
                      onClick={() => { setEditingTeam(team.id); setTeamNameInput(team.name); }}
                      className={`font-display text-sm font-semibold hover:underline inline-flex items-center gap-1`}
                    >
                      {team.name} <Edit2 className="w-3 h-3" />
                    </button>
                  )}
                  <div className="mt-1 flex items-center justify-center gap-1">
                    <input
                      type="number"
                      min={1}
                      value={team.points}
                      onChange={e => updateTeamPoints(team.id, parseInt(e.target.value) || 1)}
                      className="w-16 h-6 text-xs text-center bg-white text-[#313841] rounded px-1 focus:outline-none focus:ring-2 focus:ring-[#313841]"
                    />
                    <span className="text-[10px] opacity-80">pts</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        )}

        {/* Statements */}
        <div className="rounded-xl border border-border bg-card p-5 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm text-primary">
              Afirmações ({validCount})
            </h2>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setImportOpen(true)} className="gap-1">
                <ClipboardPaste className="w-3 h-3" /> Colar texto
              </Button>
              <Button size="sm" variant="outline" onClick={addItem} className="gap-1">
                <Plus className="w-3 h-3" /> Adicionar
              </Button>
            </div>
          </div>

          {items.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Crie uma por uma em <strong>Adicionar</strong> ou cole uma lista pronta (afirmação, resposta e justificativa) em <strong>Colar texto</strong>.
            </p>
          )}
          <BulkImportDialog
            kind="statements"
            open={importOpen}
            onOpenChange={setImportOpen}
            hasItems={items.some(s => s.text.trim())}
            onImport={importItems}
          />

          <div className="space-y-3">
            {items.map((item, idx) => (
              <div key={item.id} className="flex gap-3 items-start p-3 rounded-lg bg-secondary/30 border border-border/50">
                <span className="font-display text-xs text-muted-foreground mt-2 w-6 shrink-0">
                  {idx + 1}.
                </span>
                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <Label className="text-[10px] uppercase tracking-wider text-muted-foreground font-display">Tipo:</Label>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={item.contentType !== 'code' ? 'default' : 'outline'}
                        onClick={() => updateItem(item.id, 'contentType', 'text')}
                        className="h-6 px-2 text-xs"
                      >
                        Texto
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={item.contentType === 'code' ? 'default' : 'outline'}
                        onClick={() => updateItem(item.id, 'contentType', 'code')}
                        className="h-6 px-2 text-xs"
                      >
                        Código
                      </Button>
                    </div>
                  </div>
                  <Textarea
                    value={item.text}
                    onChange={e => updateItem(item.id, 'text', e.target.value)}
                    placeholder={item.contentType === 'code' ? 'Cole o código aqui (a formatação será preservada)...' : 'Digite a afirmação...'}
                    className={`min-h-[60px] bg-background/50 text-sm resize-none ${item.contentType === 'code' ? 'font-mono whitespace-pre' : ''}`}
                    spellCheck={item.contentType !== 'code'}
                  />
                  <Textarea
                    value={item.justification || ''}
                    onChange={e => updateItem(item.id, 'justification', e.target.value)}
                    placeholder="Justificativa da resposta (exibida após a revelação)..."
                    className="min-h-[50px] bg-background/50 text-xs resize-none"
                  />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={item.isTrue}
                        onCheckedChange={v => updateItem(item.id, 'isTrue', v)}
                      />
                      <Label className={`text-xs font-display ${item.isTrue ? 'text-success' : 'text-danger'}`}>
                        {item.isTrue ? 'Verdadeiro' : 'Falso'}
                      </Label>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeItem(item.id)}
                      className="text-muted-foreground hover:text-destructive h-7 px-2"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row justify-center gap-3">
          <Button
            size="lg"
            variant="outline"
            onClick={() => setPreviewOpen(true)}
            disabled={validCount < 1}
            className="font-display gap-2 px-8"
          >
            <Eye className="w-4 h-4" />
            Preview
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={handleSave}
            disabled={validCount < 1 || saving}
            className="font-display gap-2 px-8"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {editQuiz ? 'Atualizar Quiz' : 'Salvar Quiz'}
          </Button>
          <Button
            size="lg"
            onClick={handleStart}
            disabled={validCount < 1 || creating || (mode === 'individual' && classId === NO_CLASS)}
            className="font-display gap-2 px-8"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {mode === 'individual' ? 'Abrir quiz individual' : classId !== NO_CLASS ? 'Abrir sala das equipes' : 'Iniciar Jogo'} ({validCount} afirmações)
          </Button>
        </div>

        <QuizPreviewDialog open={previewOpen} onOpenChange={setPreviewOpen} statements={items} />

        <Dialog open={pointsDialogOpen} onOpenChange={setPointsDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="font-display text-primary">Pontuação Inicial</DialogTitle>
              <DialogDescription>
                Defina a pontuação inicial de cada equipe antes de começar.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              {game.teams.map((team, idx) => {
                const style = getTeamStyle(idx, game.teams[idx]?.color);
                return (
                  <div key={team.id} className={`flex items-center justify-between rounded-lg ${style.card} px-3 py-2`}>
                    <span className="font-display text-sm font-semibold">{team.name}</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        value={team.points}
                        onChange={e => updateTeamPoints(team.id, parseInt(e.target.value) || 1)}
                        className="w-20 h-8 text-sm text-center bg-white text-[#313841] rounded px-2 focus:outline-none focus:ring-2 focus:ring-[#313841]"
                      />
                      <span className="text-xs opacity-80">pts</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPointsDialogOpen(false)}>Cancelar</Button>
              <Button onClick={confirmStart} disabled={creating} className="font-display gap-2">
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {classId !== NO_CLASS ? 'Abrir sala das equipes' : 'Começar'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Footer */}
        <div className="text-center mt-10 py-4 border-t border-border">
          <p className="text-xs text-muted-foreground">powered by <span className="font-semibold text-foreground">Vinicius Aranha</span></p>
        </div>
      </div>
    </div>
  );
};

export default SetupPage;
