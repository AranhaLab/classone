import { useEffect, useState } from 'react';
import { Loader2, QrCode, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import EmptyState from '@/components/EmptyState';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { LeaderboardRow, fetchLeaderboard, friendlyError, removeClassStudent } from '@/lib/classService';
import { formatGrade, gradeTone, levelOf } from '@/lib/grades';

interface Props {
  classId: string;
  onShowQr: () => void;
  onCountChange?: (count: number) => void;
}

const medal = ['🥇', '🥈', '🥉'];

const StudentsPanel = ({ classId, onShowQr, onCountChange }: Props) => {
  const { toast } = useToast();
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<LeaderboardRow | null>(null);

  useEffect(() => {
    setLoading(true);
    fetchLeaderboard(classId)
      .then(r => { setRows(r); onCountChange?.(r.length); })
      .catch(err => setError(friendlyError(err, 'Não foi possível carregar os alunos.')))
      .finally(() => setLoading(false));
  }, [classId]);

  const confirmRemove = async () => {
    if (!removing) return;
    try {
      await removeClassStudent(classId, removing.user_id);
      setRows(prev => {
        const next = prev.filter(r => r.user_id !== removing.user_id);
        onCountChange?.(next.length);
        return next;
      });
      toast({ title: 'Aluno removido da turma' });
    } catch {
      toast({ title: 'Erro ao remover aluno', variant: 'destructive' });
    } finally {
      setRemoving(null);
    }
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>;
  if (error) return <EmptyState icon={Users} title="Alunos indisponíveis" description={error} />;
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Nenhum aluno ainda"
        description="Projete o QR Code em sala. Cada aluno escaneia, faz login e já entra na turma."
        action={<Button onClick={onShowQr} className="gap-2"><QrCode className="w-4 h-4" /> Mostrar QR Code</Button>}
      />
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="px-4 py-3 font-medium w-12">#</th>
              <th className="px-4 py-3 font-medium">Aluno</th>
              <th className="px-4 py-3 text-center font-medium">Nível</th>
              <th className="px-4 py-3 text-center font-medium">XP</th>
              <th className="px-4 py-3 text-center font-medium">Entregas</th>
              <th className="px-4 py-3 text-center font-medium">Média</th>
              <th className="px-2 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.user_id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3 font-display">{medal[i] && r.xp > 0 ? medal[i] : i + 1}</td>
                <td className="px-4 py-3 font-medium">{r.display_name}</td>
                <td className="px-4 py-3 text-center font-display">{levelOf(r.xp).level}</td>
                <td className="px-4 py-3 text-center font-display text-primary">{r.xp}</td>
                <td className="px-4 py-3 text-center">{r.activities_done}</td>
                <td className={`px-4 py-3 text-center font-display ${gradeTone(r.activities_done ? r.average : null)}`}>
                  {formatGrade(r.activities_done ? r.average : null)}
                </td>
                <td className="px-2 py-3 text-right">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-secondary"
                    onClick={() => setRemoving(r)}
                    aria-label={`Remover ${r.display_name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AlertDialog open={Boolean(removing)} onOpenChange={o => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover {removing?.display_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              O aluno sai da turma e deixa de ver as atividades. As entregas já feitas continuam salvas e voltam se ele entrar de novo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRemove}>Remover</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default StudentsPanel;
