import { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { ROLE_LABEL, ReceivedInvite, answerInvite, fetchMyInvites } from '@/lib/institution';

/** Convites de instituições para o professor aceitar ou recusar. */
const InviteBanner = () => {
  const { user, applyMe } = useAuth();
  const { toast } = useToast();
  const [invites, setInvites] = useState<ReceivedInvite[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetchMyInvites().then(setInvites).catch(() => {}); }, [user?.id]);

  const answer = async (i: ReceivedInvite, accept: boolean) => {
    setBusy(true);
    try {
      applyMe(await answerInvite(i.id, accept));
      setInvites(l => l.filter(x => x.id !== i.id));
      toast({ title: accept ? `Você entrou em ${i.institution}` : 'Convite recusado', description: accept ? 'Use "Trocar" no menu para alternar entre os seus espaços.' : undefined });
    } catch {
      toast({ title: 'Esse convite não está mais disponível.', variant: 'destructive' });
      fetchMyInvites().then(setInvites).catch(() => {});
    } finally { setBusy(false); }
  };

  return (
    <>
      {invites.map(i => (
        <section key={i.id} aria-label={`Convite de ${i.institution}`} className="mb-6 flex flex-wrap items-center gap-4 rounded-2xl border-2 border-primary bg-card p-4">
          <span className="grid h-12 w-16 shrink-0 place-items-center rounded-lg bg-white p-1">{i.logo ? <img src={i.logo} alt="" className="max-h-full max-w-full object-contain" /> : <Building2 className="h-6 w-6 text-[#3a4750]" />}</span>
          <div className="min-w-52 flex-1">
            <p className="font-semibold">{i.institution} convidou você</p>
            <p className="text-xs text-muted-foreground">Cargo: {ROLE_LABEL[i.role]}. Ela vê só o que você fizer nas turmas dela; o seu espaço próprio continua só seu.</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => answer(i, false)}>Recusar</Button>
            <Button size="sm" disabled={busy} onClick={() => answer(i, true)}>Aceitar convite</Button>
          </div>
        </section>
      ))}
    </>
  );
};

export default InviteBanner;
