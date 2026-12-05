import { useState } from 'react';
import { Download, Share, SquarePlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ClassOneMark } from '@/components/ClassOneLogo';
import { useInstallPrompt } from '@/lib/pwa';

const DISMISS_KEY = 'classone.installDismissed';

/** Convite para instalar o Class One na tela inicial do celular (PWA). */
const InstallAppBanner = () => {
  const { canPrompt, needsIosHelp, prompt } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1');

  if (dismissed || (!canPrompt && !needsIosHelp)) return null;

  const close = () => {
    localStorage.setItem(DISMISS_KEY, '1');
    setDismissed(true);
  };

  return (
    <div className="mb-6 flex items-start gap-4 rounded-2xl border-2 border-primary/70 bg-white p-4 shadow-md">
      <ClassOneMark className="h-12 w-12 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="font-display font-bold">Instale o Class One no celular</p>
        {canPrompt ? (
          <p className="text-sm text-muted-foreground">Abra suas atividades e notas direto da tela inicial, como um app.</p>
        ) : (
          <p className="text-sm text-muted-foreground">
            No Safari, toque em <Share className="inline w-4 h-4 -mt-0.5" /> <strong>Compartilhar</strong> e depois em{' '}
            <SquarePlus className="inline w-4 h-4 -mt-0.5" /> <strong>Adicionar à Tela de Início</strong>.
          </p>
        )}
        {canPrompt && (
          <Button size="sm" className="mt-3 gap-2" onClick={prompt}>
            <Download className="w-4 h-4" /> Instalar app
          </Button>
        )}
      </div>
      <button onClick={close} aria-label="Fechar" className="rounded-md p-1 text-muted-foreground hover:bg-secondary">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

export default InstallAppBanner;
