import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { ROLE_LABEL, StaffRole, TeacherFound, institutionError, inviteTeacher, searchTeachers } from '@/lib/institution';

interface Props { open: boolean; onOpenChange: (o: boolean) => void; tenantId: string; roles: StaffRole[]; onInvited: () => void }

/** Busca professores que já têm conta própria e manda convite (evita recadastrar). */
const TeacherSearchDialog = ({ open, onOpenChange, tenantId, roles, onInvited }: Props) => {
  const { toast } = useToast();
  const [q, setQ] = useState('');
  const [role, setRole] = useState<StaffRole>('member');
  const [list, setList] = useState<TeacherFound[] | null>(null);

  useEffect(() => {
    if (!open || q.trim().length < 3) { setList(null); return; }
    const t = setTimeout(() => searchTeachers(tenantId, q.trim()).then(setList).catch(() => setList([])), 300);
    return () => clearTimeout(t);
  }, [q, open, tenantId]);

  const invite = async (p: TeacherFound) => {
    try {
      await inviteTeacher(tenantId, p.id, { role, weekly_hours: '', teaches: role === 'member' });
      setList(l => l?.map(x => (x.id === p.id ? { ...x, invited: true } : x)) ?? null);
      toast({ title: `Convite enviado para ${p.full_name}` });
      onInvited();
    } catch (err) { toast({ title: institutionError(err, 'Não foi possível convidar.'), variant: 'destructive' }); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Buscar professor</DialogTitle>
          <DialogDescription>Por nome aparecem os professores que aceitaram ser encontrados. Pelo e-mail completo você acha qualquer professor com conta própria. O vínculo só vale quando a pessoa aceitar.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
          <div className="space-y-2">
            <Label htmlFor="ts-q">Nome ou e-mail</Label>
            <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input id="ts-q" value={q} onChange={e => setQ(e.target.value)} className="pl-9" autoComplete="off" /></div>
          </div>
          <div className="space-y-2">
            <Label>Cargo</Label>
            <Select value={role} onValueChange={v => setRole(v as StaffRole)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{roles.map(r => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}</SelectContent></Select>
          </div>
        </div>
        <ul className="max-h-72 space-y-2 overflow-y-auto">
          {list?.map(p => (
            <li key={p.id} className="flex items-center gap-3 rounded-xl border border-border px-3 py-2">
              <div className="min-w-0 flex-1"><p className="truncate font-medium">{p.full_name}</p><p className="truncate text-xs text-muted-foreground">{p.email}</p></div>
              <Button size="sm" disabled={p.invited} onClick={() => invite(p)}>{p.invited ? 'Convidado' : 'Convidar'}</Button>
            </li>
          ))}
          {list?.length === 0 && <li className="py-4 text-center text-sm text-muted-foreground">Ninguém encontrado. Tente o e-mail completo ou cadastre a pessoa.</li>}
        </ul>
      </DialogContent>
    </Dialog>
  );
};

export default TeacherSearchDialog;
