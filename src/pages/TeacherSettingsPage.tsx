import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, FileText, Image, KeyRound, User, Users } from 'lucide-react';
import TeacherLayout from '@/components/TeacherLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/AuthContext';
import { INSTITUTION_KINDS } from '@/lib/legal';
import LogoField from '@/components/LogoField';
import { Switch } from '@/components/ui/switch';
import { institutionError, leaveInstitution, setDiscoverable } from '@/lib/institution';
import { accountErrorMessage, changeMyPassword, fetchTenant, updateMyName, updateTenant } from '@/lib/accountService';

const Card = ({ icon: Icon, title, children }: { icon: any; title: string; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-border bg-card p-5">
    <h2 className="mb-4 flex items-center gap-2 font-display font-bold"><Icon className="h-5 w-5 text-primary" /> {title}</h2>
    {children}
  </section>
);

/** Configurações do professor: perfil, senha e dados da instituição. */
const TeacherSettingsPage = () => {
  const { user, tenant, tenants, applyMe, refreshMemberships } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState(user?.full_name ?? '');
  const [cur, setCur] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [instName, setInstName] = useState('');
  const [kind, setKind] = useState('faculdade');
  const [logo, setLogo] = useState<string | null>(null);
  const standalone = tenants.some(t => t.kind === 'independente');
  const linked = tenants.filter(t => t.kind !== 'independente' && t.role !== 'owner');
  const canEditInstitution = tenant?.role === 'owner' || tenant?.role === 'admin';

  useEffect(() => {
    if (tenant) fetchTenant(tenant.id).then(t => { setInstName(t.name); setKind(t.kind); setLogo(t.logo); }).catch(() => {});
  }, [tenant]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast({ title: ok }); return true; } catch (err) { toast({ title: accountErrorMessage(err), variant: 'destructive' }); return false; }
  };

  const saveName = (e: FormEvent) => { e.preventDefault(); run(async () => applyMe(await updateMyName(name)), 'Perfil atualizado.'); };
  const savePass = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => changeMyPassword(cur, pass), 'Senha alterada.')) { setCur(''); setPass(''); setPass2(''); }
  };
  const saveInst = (e: FormEvent) => {
    e.preventDefault();
    if (tenant) run(async () => { await updateTenant(tenant.id, instName, kind); await refreshMemberships(); }, 'Instituição atualizada.');
  };

  return (
    <TeacherLayout title="Configurações" subtitle="Seu perfil e os dados da instituição">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card icon={User} title="Meu perfil">
          <form onSubmit={saveName} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="t-name">Nome completo</Label>
              <Input id="t-name" value={name} onChange={e => setName(e.target.value)} className="bg-background" />
              <p className="text-[11px] text-muted-foreground">Aparece na saudação e no histórico das ações.</p>
            </div>
            <p className="text-sm"><span className="text-muted-foreground">E-mail de acesso:</span> {user?.email}</p>
            <Button type="submit" disabled={!name.trim() || name.trim() === user?.full_name}>Salvar perfil</Button>
          </form>
        </Card>

        <Card icon={KeyRound} title="Trocar senha">
          <form onSubmit={savePass} className="space-y-3">
            <Input type="password" autoComplete="current-password" placeholder="Senha atual" value={cur} onChange={e => setCur(e.target.value)} className="bg-background" />
            <Input type="password" autoComplete="new-password" placeholder="Nova senha (mínimo 6)" value={pass} onChange={e => setPass(e.target.value)} className="bg-background" />
            <Input type="password" autoComplete="new-password" placeholder="Repita a nova senha" value={pass2} onChange={e => setPass2(e.target.value)} className="bg-background" />
            {pass2 && pass !== pass2 && <p className="text-xs text-danger">As senhas não conferem.</p>}
            <Button type="submit" disabled={!cur || pass.length < 6 || pass !== pass2}>Alterar senha</Button>
          </form>
        </Card>

        {canEditInstitution && tenant?.kind !== 'independente' && (
        <Card icon={Building2} title="Instituição">
          <form onSubmit={saveInst} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="i-name">Nome da instituição</Label>
              <Input id="i-name" value={instName} onChange={e => setInstName(e.target.value)} placeholder="Ex.: Faculdade de Tecnologia" className="bg-background" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="i-kind">Tipo</Label>
              <select id="i-kind" value={kind} onChange={e => setKind(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground">
                {Object.entries(INSTITUTION_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <Button type="submit" disabled={!instName.trim()}>Salvar instituição</Button>
          </form>
        </Card>
        )}

        {canEditInstitution && tenant && (
          <Card icon={Image} title={tenant.kind === 'independente' ? 'Sua logo' : 'Logo da instituição'}>
            <LogoField tenantId={tenant.id} logo={logo} onChange={setLogo} />
          </Card>
        )}

        {(standalone || linked.length > 0) && (
          <Card icon={Users} title="Vínculo com instituições">
            {standalone && (
              <label className="flex items-start gap-3 text-sm">
                <Switch checked={!!user?.discoverable} onCheckedChange={v => run(async () => applyMe(await setDiscoverable(v)), v ? 'Você aparece na busca.' : 'Você não aparece mais na busca.')} />
                <span>Instituições podem me encontrar pelo nome<span className="block text-xs text-muted-foreground">Elas veem seu nome e parte do e-mail e mandam um convite. O vínculo só existe se você aceitar.</span></span>
              </label>
            )}
            {linked.map(t => (
              <div key={t.id} className="mt-3 flex items-center gap-3 border-t border-border pt-3 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                <Button size="sm" variant="ghost" className="text-danger" onClick={async () => {
                  if (!window.confirm(`Sair de ${t.name}? Você perde na hora o acesso às turmas, notas e horários de lá. Eles ficam com a instituição.`)) return;
                  try { applyMe(await leaveInstitution(t.id)); toast({ title: 'Vínculo encerrado' }); } catch (err) { toast({ title: institutionError(err, 'Não foi possível sair.'), variant: 'destructive' }); }
                }}>Sair da instituição</Button>
              </div>
            ))}
          </Card>
        )}

        <Card icon={FileText} title="Termos e privacidade">
          <p className="mb-3 text-sm text-muted-foreground">Documentos que alunos e professores aceitam ao usar a plataforma (LGPD).</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" className="bg-transparent"><Link to="/termos">Termos de Uso</Link></Button>
            <Button asChild variant="outline" className="bg-transparent"><Link to="/privacidade">Política de Privacidade</Link></Button>
          </div>
        </Card>
      </div>
    </TeacherLayout>
  );
};

export default TeacherSettingsPage;
