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
      <DialogContent className="max-w-2xl w-[95vw] max-h-[95vh] p-0 gap-1 overflow-hidden flex flex-col">
        <DialogHeader className="px-5 pt-4 pb-1 shrink-1">
          <DialogTitle className="font-display text-primary text-base">
            Preview — {revealed ? 'Resultado' : 'Aposta'}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-5 pb-2 min-h-2">
          {!revealed ? (
            <div className="rounded-lg bg-primary text-[#313841] p-3 text-center">
              <p className="text-[10px] font-display font-semibold uppercase tracking-wider mb-1 opacity-75">
                Afirmação #{idx + 1}
              </p>
              {current.contentType === 'code' ? (
                <pre className="text-left text-xs font-mono bg-white/90 text-[#313841] rounded-md p-2 overflow-x-auto whitespace-pre max-h-[45vh]">
                  <code>{current.text}</code>
                </pre>
              ) : (
                <p className="text-base font-medium leading-snug">"{current.text}"</p>
              )}
              <div className="mt-2 flex items-center justify-center gap-2 text-[10px] opacity-75">
                <Coins className="w-3 h-3" /> Equipes apostam e respondem V/F
              </div>
            </div>
          ) : (
            <div className={`rounded-lg p-3 text-center text-white ${
              current.isTrue ? "bg-green-600" : "bg-red-600"
            }`}>
              <p className="text-[10px] font-display font-semibold uppercase tracking-wider mb-1 text-white/80">
                Afirmação #{idx + 1}
              </p>
              {current.contentType === 'code' ? (
                <pre className="text-left text-xs font-mono bg-white/90 text-[#313841] rounded-md p-2 overflow-x-auto whitespace-pre max-h-[30vh]">
                  <code>{current.text}</code>
                </pre>
              ) : (
                <p className="text-base font-medium mb-2">"{current.text}"</p>
              )}
              <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-display text-xs ${
                current.isTrue ? "bg-white text-green-700" : "bg-white text-red-700"
              }`}>
                {current.isTrue ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                {current.isTrue ? 'VERDADEIRO' : 'FALSO'}
              </div>
              {current.justification && current.justification.trim().length > 0 && (
                <p className="mt-2 text-xs text-white/90 italic max-w-xl mx-auto">
                  {current.justification}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="px-5 pb-4 pt-1 shrink-1">
          <div className="flex items-center justify-between gap-2">
            <Button variant="outline" size="sm" onClick={() => go(-1)} disabled={idx === 0} className="h-8 text-xs">
              <ChevronLeft className="w-3 h-3" /> Anterior
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setRevealed(r => !r)} className="h-8 text-xs">
              {revealed ? 'Ver Aposta' : 'Revelar'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => go(1)} disabled={idx === valid.length - 1} className="h-8 text-xs">
              Próxima <ChevronRight className="w-3 h-3" />
            </Button>
          </div>
          <p className="text-center text-[10px] text-muted-foreground mt-1">{idx + 1} / {valid.length}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default QuizPreviewDialog;