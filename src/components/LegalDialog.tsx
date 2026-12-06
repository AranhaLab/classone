import { ReactNode, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PrivacyContent, TermsContent } from '@/components/LegalContent';

/** Link que abre os Termos ou a Política num modal (sem sair do formulário). */
export const LegalLink = ({ kind, children }: { kind: 'terms' | 'privacy'; children: ReactNode }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="font-semibold text-primary underline underline-offset-2">{children}</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto bg-background text-foreground">
          <DialogHeader><DialogTitle>{kind === 'terms' ? 'Termos de Uso' : 'Política de Privacidade'}</DialogTitle></DialogHeader>
          {kind === 'terms' ? <TermsContent /> : <PrivacyContent />}
        </DialogContent>
      </Dialog>
    </>
  );
};

/** Caixa de aceite dos Termos e da Política. */
export const TermsCheckbox = ({ checked, onChange, id = 'accept-terms' }: { checked: boolean; onChange: (v: boolean) => void; id?: string }) => (
  <div className="flex items-start gap-2.5 rounded-lg border border-border p-3 text-sm">
    <input id={id} type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#ea9216]" />
    <label htmlFor={id} className="leading-snug">
      Li e aceito os <LegalLink kind="terms">Termos de Uso</LegalLink> e a <LegalLink kind="privacy">Política de Privacidade</LegalLink>,
      e concordo com o tratamento dos meus dados (nome, RA, notas e presenças) para as atividades das turmas.
    </label>
  </div>
);
