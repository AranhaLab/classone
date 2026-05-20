import { useState } from 'react';
import { Statement } from '@/types/game';
import { Button } from '@/components/ui/button';
import { Maximize2, Minimize2, Check, X } from 'lucide-react';

interface Props {
  statement: Statement;
  roundNumber: number;
  showAnswer?: boolean;
  showJustification?: boolean;
  children: React.ReactNode;
}

const StatementFullscreenModal = ({
  statement,
  roundNumber,
  showAnswer = false,
  showJustification = false,
  children,
}: Props) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="relative group">
        {children}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setOpen(true)}
          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity bg-background/80 hover:bg-background"
        >
          <Maximize2 className="w-4 h-4" />
        </Button>
      </div>

      {open && (
        <div className="fixed inset-0 z-[100] bg-background flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
            <p className="text-sm text-primary font-display uppercase tracking-wider">
              Afirmação #{roundNumber}
            </p>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
              <Minimize2 className="w-4 h-4 mr-1" /> Fechar
            </Button>
          </div>

          {/* Content */}
          <div className="flex-1 flex items-center justify-center p-6 overflow-auto">
            <div className="w-full max-w-5xl">
              {statement.contentType === 'code' ? (
                <pre className="text-left text-xl md:text-2xl font-mono bg-secondary/50 border border-border rounded-xl p-8 overflow-x-auto whitespace-pre">
                  <code>{statement.text}</code>
                </pre>
              ) : (
                <p className="text-3xl md:text-5xl font-medium text-foreground text-center leading-relaxed">
                  "{statement.text}"
                </p>
              )}

              {showAnswer && (
                <div
                  className={`mt-8 inline-flex items-center gap-3 px-6 py-3 rounded-full font-display text-xl md:text-2xl mx-auto w-full justify-center ${
                    statement.isTrue
                      ? 'bg-green-500/20 text-green-400'
                      : 'bg-red-500/20 text-red-400'
                  }`}
                >
                  {statement.isTrue ? <Check className="w-6 h-6" /> : <X className="w-6 h-6" />}
                  {statement.isTrue ? 'VERDADEIRO' : 'FALSO'}
                </div>
              )}

              {showJustification && statement.justification && statement.justification.trim().length > 0 && (
                <p className="mt-8 text-xl md:text-2xl text-muted-foreground italic text-center max-w-4xl mx-auto">
                  {statement.justification}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default StatementFullscreenModal;
