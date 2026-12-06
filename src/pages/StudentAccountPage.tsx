import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, History, KeyRound, Loader2, ShieldCheck, Trash2, User } from 'lucide-react';
import StudentShell from '@/components/StudentShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/AuthContext';
import { auditDetail, auditLabel } from '@/lib/legal';
import {
  PersonalData, accountErrorMessage, changeMyPassword, deleteMyAccount, downloadJson, fetchMyData, fmtDateTime, updateMyName,
} from '@/lib/accountService';

const Section = ({ icon: Icon, title, children }: { icon: any; title: string; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-border bg-card p-5">
    <h2 className="mb-4 flex items-center gap-2 font-display font-bold"><Icon className="h-5 w-5 text-primary" /> {title}</h2>
    {children}
  </section>
);

const STATUS: Record<string, string> = { present: 'Presente', absent: 'Falta', excused: 'Justificada' };

/** Conta do aluno: ver todos os dados (LGPD), corrigir nome, trocar senha, baixar dados, histórico e excluir conta. */
const StudentAccountPage = () => {
  const { applyMe, signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<PersonalData | null>(null);
  const [name, setName] = useState('');
  const [cur, setCur] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [delPass, setDelPass] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = () => fetchMyData().then(d => { setData(d); setName(d.user.full_name); }).catch(() => {});
  useEffect(() => { load(); }, []);

  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      toast({ title: ok });
      await load();
      return true;
    } catch (err) {
      toast({ title: accountErrorMessage(err), variant: 'destructive' });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const saveName = (e: FormEvent) => {
    e.preventDefault();
    act('name', async () => applyMe(await updateMyName(name)), 'Nome atualizado.');
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (await act('pass', () => changeMyPassword(cur, pass), 'Senha alterada.')) { setCur(''); setPass(''); setPass2(''); }
  };

  const remove = async () => {
    setBusy('del');
    try {
      await deleteMyAccount(delPass);
      await signOut();
      navigate('/aluno/login', { replace: true });
    } catch (err) {
      toast({ title: accountErrorMessage(err), variant: 'destructive' });
      setBusy(null);
    }
  };

  if (!data) return <StudentShell><Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /></StudentShell>;
  const u = data.user;

  return (
    <StudentShell>
      <h1 className="mb-1 text-2xl font-bold">Minha conta</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Aqui estão todos os dados que a plataforma guarda sobre você (LGPD, art. 18).{' '}
        <Link to="/privacidade" className="text-primary underline">Política de Privacidade</Link>
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section icon={User} title="Meus dados">
          <dl className="mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">RA</dt><dd className="font-mono">{u.ra}</dd>
            <dt className="text-muted-foreground">Conta criada</dt><dd>{fmtDateTime(u.created_at)}</dd>
            <dt className="text-muted-foreground">Termos aceitos</dt><dd>{fmtDateTime(u.terms_accepted_at)} {u.terms_version && <span className="text-muted-foreground">(versão {u.terms_version})</span>}</dd>
            <dt className="text-muted-foreground">Senha</dt><dd>guardada criptografada (bcrypt)</dd>
          </dl>
          <form onSubmit={saveName} className="space-y-2">
            <Label htmlFor="me-name">Nome completo</Label>
            <div className="flex gap-2">
              <Input id="me-name" value={name} onChange={e => setName(e.target.value)} className="bg-background" />
              <Button type="submit" disabled={busy === 'name' || name.trim() === u.full_name}>Salvar</Button>
            </div>
            <p className="text-[11px] text-muted-foreground">O RA só pode ser corrigido pelo professor.</p>
          </form>
        </Section>

        <Section icon={KeyRound} title="Trocar senha">
          <form onSubmit={savePassword} className="space-y-3">
            <Input type="password" autoComplete="current-password" placeholder="Senha atual" value={cur} onChange={e => setCur(e.target.value)} className="bg-background" />
            <Input type="password" autoComplete="new-password" placeholder="Nova senha (mínimo 6)" value={pass} onChange={e => setPass(e.target.value)} className="bg-background" />
            <Input type="password" autoComplete="new-password" placeholder="Repita a nova senha" value={pass2} onChange={e => setPass2(e.target.value)} className="bg-background" />
            {pass2 && pass !== pass2 && <p className="text-xs text-danger">As senhas não conferem.</p>}
            <Button type="submit" disabled={busy === 'pass' || !cur || pass.length < 6 || pass !== pass2}>Alterar senha</Button>
          </form>
        </Section>

        <Section icon={ShieldCheck} title="Turmas, notas e presenças">
          <p className="mb-2 text-sm font-semibold">Turmas ({data.classes.length})</p>
          <ul className="mb-3 space-y-1 text-sm">
            {data.classes.map(k => <li key={k.id}>{k.name}{k.subject ? ` · ${k.subject}` : ''} <span className="text-muted-foreground">— {k.institution}, desde {fmtDateTime(k.joined_at)}</span></li>)}
            {data.classes.length === 0 && <li className="text-muted-foreground">Nenhuma.</li>}
          </ul>
          <p className="text-sm">{data.submissions.length} entrega(s) de atividade/quiz · {data.attendance.length} registro(s) de chamada
            {data.attendance.length > 0 && <> ({data.attendance.filter(a => a.status === 'present').length} presenças)</>}.</p>
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer text-primary">Ver detalhes</summary>
            <ul className="mt-2 space-y-0.5">
              {data.submissions.map((s, i) => <li key={i}>{s.class_name} · {s.title}: {Number(s.score)}/{Number(s.max_score)} ({fmtDateTime(s.submitted_at)})</li>)}
              {data.attendance.map((a, i) => <li key={`a${i}`}>{a.class_name} · {a.date}: {STATUS[a.status] ?? a.status}</li>)}
            </ul>
          </details>
          <Button variant="outline" className="mt-4 gap-2 bg-transparent" onClick={() => downloadJson(`classone-meus-dados-${u.ra}.json`, data)}>
            <Download className="h-4 w-4" /> Baixar meus dados
          </Button>
        </Section>

        <Section icon={History} title="Histórico da conta">
          <p className="mb-2 text-xs text-muted-foreground">Quem acessou ou alterou seus dados e quando.</p>
          <ul className="max-h-72 space-y-1.5 overflow-y-auto text-sm">
            {data.history.map((h, i) => (
              <li key={i} className="rounded-lg bg-secondary/50 px-3 py-1.5">
                <span className="block">{auditLabel(h.action)} {auditDetail(h.details) && <span className="text-muted-foreground">({auditDetail(h.details)})</span>}</span>
                <span className="text-[11px] text-muted-foreground">{fmtDateTime(h.at)} · por {h.actor_name ?? '—'}</span>
              </li>
            ))}
            {data.history.length === 0 && <li className="text-muted-foreground">Sem registros.</li>}
          </ul>
        </Section>
      </div>

      <section className="mt-4 rounded-2xl border border-danger/40 p-5">
        <h2 className="mb-2 flex items-center gap-2 font-display font-bold text-danger"><Trash2 className="h-5 w-5" /> Excluir minha conta</h2>
        <p className="mb-3 text-sm text-muted-foreground">Apaga sua conta, matrículas, respostas, notas e presenças. Não dá para desfazer.</p>
        {!confirmDelete ? (
          <Button variant="outline" className="border-danger text-danger" onClick={() => setConfirmDelete(true)}>Quero excluir</Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Input type="password" placeholder="Digite sua senha para confirmar" value={delPass} onChange={e => setDelPass(e.target.value)} className="max-w-xs bg-background" />
            <Button variant="destructive" disabled={!delPass || busy === 'del'} onClick={remove}>Excluir definitivamente</Button>
            <Button variant="ghost" onClick={() => { setConfirmDelete(false); setDelPass(''); }}>Cancelar</Button>
          </div>
        )}
      </section>
    </StudentShell>
  );
};

export default StudentAccountPage;
