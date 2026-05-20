import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Statement } from '@/types/game';
import { Plus, Trash2, Play, Edit2, Save, Loader2, UserPlus, UserMinus, ArrowLeft, Eye } from 'lucide-react';
import { saveQuiz, updateQuiz, SavedQuiz } from '@/lib/quizService';
import { useToast } from '@/hooks/use-toast';
import { getTeamStyle } from '@/lib/teamStyles';
import QuizPreviewDialog from '@/components/QuizPreviewDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';

const SetupPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const editQuiz = (location.state as any)?.editQuiz as SavedQuiz | undefined;
  const { game, setStatements, startGame, updateTeamName, updateTeamPoints, addTeam, removeTeam } = useGame();
  const [items, setItems] = useState<Statement[]>(
    editQuiz
      ? editQuiz.statements
      : game.statements.length > 0
        ? game.statements
        : []
  );
  const [editingTeam, setEditingTeam] = useState<number | null>(null);
  const [teamNameInput, setTeamNameInput] = useState('');
  const [quizTitle, setQuizTitle] = useState(editQuiz?.title || '');
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [pointsDialogOpen, setPointsDialogOpen] = useState(false);
  const { toast } = useToast();

  // Pre-fill team names when editing
  useEffect(() => {
    if (editQuiz) {
      editQuiz.team_names.forEach((name, idx) => {
        updateTeamName(idx + 1, name);
      });
    }
  }, []);

  const addItem = () => {
    setItems(prev => [...prev, { id: prev.length + 1, text: '', isTrue: true, justification: '', contentType: 'text' }]);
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
    setPointsDialogOpen(true);
  };

  const confirmStart = () => {
    const valid = items.filter(s => s.text.trim().length > 0);
    if (valid.length < 1) return;
    const statements = valid.map((s, i) => ({ ...s, id: i + 1 }));
    setStatements(statements);
    startGame(statements);
    setPointsDialogOpen(false);
    navigate('/game');
  };

  const validCount = items.filter(s => s.text.trim().length > 0).length;

  const handleSave = async () => {
    const valid = items.filter(s => s.text.trim().length > 0);
    if (valid.length < 1) return;
    const title = quizTitle.trim() || `Quiz ${new Date().toLocaleDateString('pt-BR')}`;
    try {
      setSaving(true);
      const statements = valid.map((s, i) => ({ ...s, id: i + 1 }));
      const teamNames = game.teams.map(t => t.name);
      if (editQuiz) {
        await updateQuiz(editQuiz.id, title, statements, teamNames);
        toast({ title: 'Quiz atualizado com sucesso!' });
      } else {
        await saveQuiz(title, statements, teamNames);
        toast({ title: 'Quiz salvo com sucesso!' });
      }
      navigate('/');
    } catch {
      toast({ title: 'Erro ao salvar quiz', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background bg-grid-pattern">
      <div className="max-w-3xl mx-auto px-4 py-8">
        {/* Back button */}
        <div className="mb-4">
          <Button variant="ghost" size="sm" onClick={() => navigate('/')} className="gap-1.5 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4" /> Voltar
          </Button>
        </div>

        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-2">
            <span className="text-3xl">👨‍🏫</span>
            <h1 className="font-display text-3xl md:text-4xl font-bold text-primary">
              Mestre Do Quiz
            </h1>
          </div>
          <p className="text-muted-foreground text-sm">
            Plataforma de quiz interativo para gamificação em sala de aula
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
        </div>

        {/* Teams */}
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
              const style = getTeamStyle(idx);
              return (
                <div key={team.id} className={`rounded-lg border ${style.border} ${style.bg} p-3 text-center relative`}>
                  {game.teams.length > 2 && (
                    <button
                      onClick={() => removeTeam(team.id)}
                      className="absolute top-1 right-1 text-muted-foreground hover:text-destructive transition-colors"
                    >
                      <UserMinus className="w-3 h-3" />
                    </button>
                  )}
                  {editingTeam === team.id ? (
                    <div className="flex gap-1">
                      <Input
                        value={teamNameInput}
                        onChange={e => setTeamNameInput(e.target.value)}
                        className="h-8 text-xs"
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
                      className={`font-display text-sm ${style.text} hover:underline inline-flex items-center gap-1`}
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
                      className="w-16 h-6 text-xs text-center bg-background/60 border border-border rounded px-1 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    <span className="text-[10px] text-muted-foreground">pts</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Statements */}
        <div className="rounded-xl border border-border bg-card p-5 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm text-primary">
              Afirmações ({validCount})
            </h2>
            <Button size="sm" variant="outline" onClick={addItem} className="gap-1">
              <Plus className="w-3 h-3" /> Adicionar
            </Button>
          </div>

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
                      <Label className={`text-xs font-display ${item.isTrue ? 'text-green-400' : 'text-red-400'}`}>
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
            disabled={validCount < 1}
            className="font-display gap-2 px-8"
          >
            <Play className="w-4 h-4" />
            Iniciar Jogo ({validCount} afirmações)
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
                const style = getTeamStyle(idx);
                return (
                  <div key={team.id} className={`flex items-center justify-between rounded-lg border ${style.border} ${style.bg} px-3 py-2`}>
                    <span className={`font-display text-sm ${style.text}`}>{team.name}</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        value={team.points}
                        onChange={e => updateTeamPoints(team.id, parseInt(e.target.value) || 1)}
                        className="w-20 h-8 text-sm text-center bg-background border border-border rounded px-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <span className="text-xs text-muted-foreground">pts</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPointsDialogOpen(false)}>Cancelar</Button>
              <Button onClick={confirmStart} className="font-display gap-2">
                <Play className="w-4 h-4" /> Começar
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
