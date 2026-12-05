import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Maximize2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ClassOneMark } from '@/components/ClassOneLogo';
import type { ClassRoom } from '@/lib/classService';

export const joinUrl = (code: string) => `${window.location.origin}/entrar/${code}`;

interface Props {
  classRoom: ClassRoom;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ClassQrDialog = ({ classRoom, open, onOpenChange }: Props) => {
  const [copied, setCopied] = useState(false);
  const [projecting, setProjecting] = useState(false);
  const url = joinUrl(classRoom.join_code);

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (projecting) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-8 bg-white p-8 text-[#313841]">
        <button
          onClick={() => setProjecting(false)}
          className="absolute right-6 top-6 rounded-full p-2 hover:bg-black/5"
          aria-label="Fechar"
        >
          <X className="w-6 h-6" />
        </button>
        <div className="text-center">
          <p className="text-lg text-[#3a4750]">Escaneie para entrar na turma</p>
          <h2 className="text-4xl md:text-5xl font-extrabold">{classRoom.name}</h2>
        </div>
        <div className="rounded-3xl bg-white p-6 shadow-2xl ring-8 ring-[#ea9216]">
          <QRCodeSVG value={url} size={Math.min(window.innerHeight * 0.5, 460)} marginSize={1} fgColor="#313841" />
        </div>
        <p className="text-xl">
          ou acesse <span className="font-semibold">{window.location.host}/entrar</span> e digite{' '}
          <span className="font-mono text-3xl font-bold tracking-[0.3em] text-[#ea9216]">{classRoom.join_code}</span>
        </p>
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Entrada na turma</DialogTitle>
          <DialogDescription>
            O aluno escaneia o QR Code, faz login ou cria a conta, e já fica vinculado à turma {classRoom.name}.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4 py-2">
          <div className="relative rounded-2xl bg-white p-4 shadow-md ring-4 ring-primary">
            <QRCodeSVG value={url} size={220} marginSize={1} level="H" fgColor="#313841" />
            <ClassOneMark className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-lg ring-4 ring-white" />
          </div>
          <div className="text-center">
            <p className="text-xs text-muted-foreground">Código da turma</p>
            <p className="font-mono text-3xl font-bold tracking-[0.3em] text-primary">{classRoom.join_code}</p>
          </div>
          <div className="flex w-full gap-2">
            <Button variant="outline" className="flex-1 gap-2" onClick={copy}>
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? 'Copiado' : 'Copiar link'}
            </Button>
            <Button className="flex-1 gap-2" onClick={() => { onOpenChange(false); setProjecting(true); }}>
              <Maximize2 className="w-4 h-4" /> Projetar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ClassQrDialog;
