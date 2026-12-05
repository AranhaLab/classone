import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowRight, Check, Lightbulb, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Statement } from '@/types/game';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  statement: Statement;
  roundNumber: number;
}

/** Modal claro, sobre fundo desfocado, com a resposta da afirmação e a justificativa. */
const AnswerRevealModal = ({ open, onOpenChange, statement, roundNumber }: Props) => {
  const isTrue = statement.isTrue;
  const justification = statement.justification?.trim();

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#313841]/25 backdrop-blur-md data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content
          className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-3xl bg-white text-[#313841] shadow-2xl shadow-[#313841]/25 focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95"
        >
          <div className={`h-2 ${isTrue ? 'bg-green-600' : 'bg-red-600'}`} />
          <div className="max-h-[85vh] overflow-y-auto p-6 sm:p-10 text-center">
            <p className="text-xs font-display uppercase tracking-[0.2em] text-[#3a4750]/70">
              Afirmação #{roundNumber}
            </p>

            {statement.contentType === 'code' ? (
              <pre className="mt-3 text-left text-sm font-mono bg-[#eeeeee] rounded-xl p-4 overflow-x-auto whitespace-pre">
                <code>{statement.text}</code>
              </pre>
            ) : (
              <DialogPrimitive.Description className="mt-3 text-lg sm:text-xl font-medium leading-relaxed text-[#3a4750]">
                “{statement.text}”
              </DialogPrimitive.Description>
            )}

            <DialogPrimitive.Title
              className={`mt-6 inline-flex items-center gap-3 rounded-full px-6 py-3 font-display text-2xl sm:text-4xl font-extrabold tracking-wide ${
                isTrue ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
              }`}
            >
              {isTrue ? <Check className="w-8 h-8 sm:w-10 sm:h-10" strokeWidth={3} /> : <X className="w-8 h-8 sm:w-10 sm:h-10" strokeWidth={3} />}
              {isTrue ? 'VERDADEIRO' : 'FALSO'}
            </DialogPrimitive.Title>

            {justification && (
              <div className="mt-8 rounded-2xl bg-[#eeeeee] p-5 text-left">
                <p className="mb-2 flex items-center gap-2 text-xs font-display font-semibold uppercase tracking-wider text-[#ea9216]">
                  <Lightbulb className="w-4 h-4" /> Justificativa
                </p>
                <p className="text-base leading-relaxed whitespace-pre-line">{justification}</p>
              </div>
            )}

            <Button size="lg" className="mt-8 gap-2 font-display" onClick={() => onOpenChange(false)}>
              Ver pontuação da rodada <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
          <DialogPrimitive.Close
            className="absolute right-4 top-5 rounded-full p-1.5 text-[#3a4750]/60 hover:bg-[#eeeeee] hover:text-[#313841]"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

export default AnswerRevealModal;
