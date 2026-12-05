import { useEffect, useState } from 'react';

// Evento do Chrome/Edge/Android que permite abrir o "Instalar app" pelo nosso botão.
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

/** Chamado uma vez no main.tsx, antes do React, para não perder o evento. */
export function captureInstallPrompt() {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
}

export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !(window as any).MSStream;

export function useInstallPrompt() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force(n => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);

  const installed = isStandalone();
  return {
    installed,
    /** Android/Chrome/Edge: dá para abrir o diálogo nativo. */
    canPrompt: !installed && Boolean(deferred),
    /** iOS não tem diálogo: mostra o passo a passo do Safari. */
    needsIosHelp: !installed && !deferred && isIos(),
    async prompt() {
      if (!deferred) return false;
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      notify();
      return outcome === 'accepted';
    },
  };
}
