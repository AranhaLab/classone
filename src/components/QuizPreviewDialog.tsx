import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Statement } from '@/types/game';
import { Check, X, ChevronLeft, ChevronRight, Coins } from 'lucide-react';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  statements: Statement[];
}

const QuizPreviewDialog = ({ open, onOpenChange, statements }: Props) => {
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const valid = statements.filter(s => s.text.trim().length > 0);
  const current = valid[idx];

  const go = (delta: number) => {
    setRevealed(false);
    setIdx(i => Math.max(0, Math.min(valid.length - 1, i + delta)));
  };

  if (!current) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader><DialogTitle>Preview</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Adicione ao menos uma afirmação para visualizar.</p>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setIdx(0); setRevealed(false); } }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-primary">
            Preview — {revealed ? 'Tela de Resultado' : 'Tela de Aposta'}
          </DialogTitle>
        </DialogHeader>

        {!revealed ? (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-6 text-center">
            <p className="text-xs text-primary font-display uppercase tracking-wider mb-2">
              Afirmação #{idx + 1}
            </p>
            {current.contentType === 'code' ? (
              <pre className="text-left text-sm font-mono bg-background/60 border border-border rounded-md p-3 overflow-x-auto whitespace-pre">
                <code>{current.text}</code>
              </pre>
            ) : (
              <p className="text-lg font-medium text-foreground leading-relaxed">"{current.text}"</p>
            )}
            <div className="mt-4 flex items-center justify-center gap-3 text-xs text-muted-foreground">
              <Coins className="w-4 h-4" /> Equipes apostam e respondem Verdadeiro ou Falso
            </div>
          </div>
        ) : (
          <div className={`rounded-xl border p-6 text-center ${
            current.isTrue ? 'border-green-500/50 bg-green-500/10' : 'border-red-500/50 bg-red-500/10'
          }`}>
            <p className="text-xs font-display uppercase tracking-wider mb-2 text-muted-foreground">
              Afirmação #{idx + 1}
            </p>
            {current.contentType === 'code' ? (
              <pre className="text-left text-sm font-mono bg-background/60 border border-border rounded-md p-3 overflow-x-auto whitespace-pre mb-3">
                <code>{current.text}</code>
              </pre>
            ) : (
              <p className="text-lg font-medium text-foreground mb-3">"{current.text}"</p>
            )}
            <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-display text-sm ${
              current.isTrue ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
            }`}>
              {current.isTrue ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
              {current.isTrue ? 'VERDADEIRO' : 'FALSO'}
            </div>
            {current.justification && current.justification.trim().length > 0 && (
              <p className="mt-4 text-sm text-muted-foreground italic max-w-2xl mx-auto">
                {current.justification}
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={() => go(-1)} disabled={idx === 0}>
            <ChevronLeft className="w-4 h-4" /> Anterior
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setRevealed(r => !r)}>
            {revealed ? 'Ver Aposta' : 'Revelar Resposta'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => go(1)} disabled={idx === valid.length - 1}>
            Próxima <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
        <p className="text-center text-xs text-muted-foreground">{idx + 1} / {valid.length}</p>
      </DialogContent>
    </Dialog>
  );
};

export default QuizPreviewDialog;