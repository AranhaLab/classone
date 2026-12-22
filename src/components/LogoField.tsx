import { ChangeEvent, useState } from 'react';
import { ImagePlus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { institutionError, saveLogo } from '@/lib/institution';

/** Reduz a imagem no navegador (até 480 px), mantendo a transparência. */
async function toLogo(file: File): Promise<string> {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('invalid_logo'); });
  const scale = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const png = canvas.toDataURL('image/png');
  return png.length <= 400_000 ? png : canvas.toDataURL('image/webp', 0.85);
}

const LogoField = ({ tenantId, logo, onChange }: { tenantId: string; logo: string | null; onChange: (l: string | null) => void }) => {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (make: () => Promise<string | null>) => {
    setBusy(true);
    try { const l = await make(); await saveLogo(tenantId, l); onChange(l); toast({ title: l ? 'Logo salva' : 'Logo removida' }); }
    catch (err) { toast({ title: institutionError(err, 'Não foi possível salvar a logo.'), variant: 'destructive' }); } finally { setBusy(false); }
  };
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) save(() => toLogo(file));
  };
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="grid h-24 w-40 place-items-center rounded-xl bg-white p-2">
        {logo ? <img src={logo} alt="Logo" className="max-h-full max-w-full object-contain" /> : <ImagePlus className="h-7 w-7 text-[#3a4750]/40" />}
      </div>
      <div className="space-y-2">
        <div className="flex gap-2">
          <Button asChild size="sm"><label className="cursor-pointer gap-2">{busy && <Loader2 className="h-4 w-4 animate-spin" />} {logo ? 'Trocar' : 'Enviar logo'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={pick} disabled={busy} /></label></Button>
          {logo && <Button size="sm" variant="ghost" disabled={busy} onClick={() => save(async () => null)}>Remover</Button>}
        </div>
        <p className="max-w-60 text-[11px] text-muted-foreground">Aparece nas atividades, provas e folhas impressas.</p>
      </div>
    </div>
  );
};

export default LogoField;
