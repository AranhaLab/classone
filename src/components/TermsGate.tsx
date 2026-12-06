import { useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { TermsCheckbox } from '@/components/LegalDialog';
import { useAuth } from '@/context/AuthContext';
import { TERMS_VERSION } from '@/lib/legal';

/** Quem está logado e ainda não aceitou a versão atual dos termos precisa aceitar para continuar. */
const TermsGate = () => {
  const { user, acceptTerms, signOut } = useAuth();
  const { pathname } = useLocation();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!user || user.terms_version === TERMS_VERSION || pathname === '/termos' || pathname === '/privacidade') return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-background p-6 text-foreground shadow-2xl">
        <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold"><ShieldCheck className="h-6 w-6 text-primary" /> Termos e privacidade</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          {user.terms_version ? 'Atualizamos os Termos de Uso e a Política de Privacidade.' : 'Antes de continuar, leia os Termos de Uso e a Política de Privacidade.'}
          {' '}Eles explicam quais dados guardamos, por quê e quais são os seus direitos (LGPD).
        </p>
        <TermsCheckbox checked={checked} onChange={setChecked} id="gate-terms" />
        <div className="mt-4 flex gap-2">
          <Button variant="ghost" onClick={() => signOut()}>Sair</Button>
          <Button className="flex-1" disabled={!checked || busy} onClick={async () => { setBusy(true); try { await acceptTerms(); } finally { setBusy(false); } }}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Aceitar e continuar
          </Button>
        </div>
      </div>
    </div>
  );
};

export default TermsGate;
