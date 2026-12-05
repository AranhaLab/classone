import { useEffect, useRef, useState } from 'react';
import QrScanner from 'qr-scanner';
import { CameraOff, Loader2 } from 'lucide-react';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { pathFromScan } from '@/lib/studentAuth';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Caminho no app lido do QR Code (turma ou quiz ao vivo). */
  onPath: (path: string) => void;
}

/** Leitor de QR Code pela câmera do celular (precisa de HTTPS ou localhost). */
const QrScanDialog = ({ open, onOpenChange, onPath }: Props) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let scanner: QrScanner | null = null;
    let done = false;
    setStatus('starting');
    setMessage(null);

    // Espera o <video> do diálogo montar.
    const timer = setTimeout(async () => {
      const video = videoRef.current;
      if (!video) return;
      scanner = new QrScanner(
        video,
        result => {
          if (done) return;
          const path = pathFromScan(result.data);
          if (path) {
            done = true;
            scanner?.stop();
            onPath(path);
          } else {
            setMessage('Esse QR Code não é do Class One.');
          }
        },
        { preferredCamera: 'environment', highlightScanRegion: true, highlightCodeOutline: true, returnDetailedScanResult: true },
      );
      try {
        await scanner.start();
        setStatus('scanning');
      } catch {
        setStatus('error');
      }
    }, 50);

    return () => {
      clearTimeout(timer);
      scanner?.stop();
      scanner?.destroy();
    };
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Ler QR Code</DialogTitle>
          <DialogDescription>Aponte a câmera para o QR Code da turma ou do quiz que o professor está mostrando.</DialogDescription>
        </DialogHeader>
        <div className="relative aspect-square overflow-hidden rounded-xl bg-[#313841]">
          <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
          {status === 'starting' && (
            <div className="absolute inset-0 flex items-center justify-center text-[#eeeeee]">
              <Loader2 className="w-7 h-7 animate-spin" />
            </div>
          )}
          {status === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-[#eeeeee]">
              <CameraOff className="w-8 h-8 text-primary" />
              Não foi possível abrir a câmera. Libere o acesso à câmera ou digite o código da turma.
            </div>
          )}
        </div>
        {message && <p className="text-sm text-danger">{message}</p>}
      </DialogContent>
    </Dialog>
  );
};

export default QrScanDialog;
