import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, History, KeyRound, Loader2, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { canManageStaff } from '@/lib/institution';
import TeacherLayout from '@/components/TeacherLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/AuthContext';
import { ClassRoom, fetchClasses } from '@/lib/classService';
import { auditDetail, auditLabel } from '@/lib/legal';
import {
  AdminStudent, AuditEntry, PersonalData, accountErrorMessage, enrollStudent, fetchAudit, fetchStudent, fetchStudents, fmtDateTime,
  resetStudentPassword, unenrollStudent, updateStudent,
} from '@/lib/accountService';

const AuditList = ({ items, showTarget }: { items: AuditEntry[]; showTarget?: boolean }) => (
  <ul className="space-y-1.5 text-sm">
    {items.map((h, i) => (
      <li key={h.id ?? i} className="rounded-lg bg-secondary/50 px-3 py-1.5">
        <span className="block">
          {showTarget && h.target_name && <strong>{h.target_name}: </strong>}
          {auditLabel(h.action)} {auditDetail(h.details) && <span className="text-muted-foreground">({auditDetail(h.details)})</span>}
        </span>
        <span className="text-[11px] text-muted-foreground">{fmtDateTime(h.at)} · por {h.actor_name ?? '—'}</span>
      </li>
    ))}
    {items.length === 0 && <li className="text-muted-foreground">Sem registros.</li>}
  </ul>
);

/** Painel do aluno: dados, correção de nome/RA, senha, turmas e histórico. */
const StudentPanel = ({ tenantId, studentId, classes, onChanged }: { tenantId: string; studentId: string; classes: ClassRoom[]; onChanged: () => void }) => {
  const { toast } = useToast();
  const [data, setData] = useState<PersonalData | null>(null);
  const [name, setName] = useState('');
  const [ra, setRa] = useState('');
  const [pass, setPass] = useState('');
  const [addId, setAddId] = useState('');
  const [moveFrom, setMoveFrom] = useState<string | null>(null);
  const [moveTo, setMoveTo] = useState('');

  const load = useCallback(() => fetchStudent(tenantId, studentId).then(d => { setData(d); setName(d.user.full_name); setRa(d.user.ra ?? ''); }), [tenantId, studentId]);
  useEffect(() => { setData(null); load().catch(() => {}); }, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast({ title: ok }); await load(); onChanged(); return true; } catch (err) { toast({ title: accountErrorMessage(err), variant: 'destructive' }); return false; }
  };

  if (!data) return <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin text-primary" />;
  const enrolled = new Set(data.classes.map(k => k.id));
  const available = classes.filter(k => !enrolled.has(k.id) && !k.archived);

  return (
    <div className="space-y-6 pb-8">
      {data.can_edit_account ? (
        <>
      <form className="space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); run(() => updateStudent(tenantId, studentId, { full_name: name, ra }), 'Dados corrigidos.'); }}>
        <div className="space-y-1.5"><Label>Nome completo</Label><Input value={name} onChange={e => setName(e.target.value)} /></div>
        <div className="space-y-1.5"><Label>RA</Label><Input value={ra} onChange={e => setRa(e.target.value.toUpperCase())} className="font-mono" /></div>
        <p className="text-[11px] text-muted-foreground">
          Conta criada em {fmtDateTime(data.user.created_at)} · termos aceitos em {fmtDateTime(data.user.terms_accepted_at)}
        </p>
        <Button type="submit" size="sm" disabled={name === data.user.full_name && ra === data.user.ra}>Salvar correção</Button>
      </form>

      <div>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-bold"><KeyRound className="h-4 w-4 text-primary" /> Redefinir senha</h3>
        <div className="flex gap-2">
          <Input type="text" placeholder="Nova senha (mínimo 6)" value={pass} onChange={e => setPass(e.target.value)} autoComplete="off" />
          <Button size="sm" disabled={pass.length < 6} onClick={async () => { if (await run(() => resetStudentPassword(tenantId, studentId, pass), 'Senha redefinida. Passe a nova senha ao aluno.')) setPass(''); }}>Redefinir</Button>
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">Oriente o aluno a trocar a senha em "Minha conta" depois de entrar.</p>
      </div>
        </>
      ) : (
        <p className="rounded-lg bg-secondary/50 px-3 py-2 text-sm">
          RA <span className="font-mono">{data.user.ra}</span>. Nome, RA e senha só podem ser alterados depois que o próprio aluno entrar numa turma sua pelo código ou QR Code.
        </p>
      )}

      <div>
        <h3 className="mb-2 text-sm font-bold">Turmas</h3>
        <ul className="space-y-1.5">
          {data.classes.map(k => (
            <li key={k.id} className="rounded-lg bg-secondary/50 px-3 py-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{k.name}{k.subject ? ` · ${k.subject}` : ''}</span>
                <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={() => { setMoveFrom(moveFrom === k.id ? null : k.id); setMoveTo(''); }}>
                  <ArrowRightLeft className="h-3.5 w-3.5" /> Trocar
                </Button>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-danger" aria-label="Tirar da turma"
                  onClick={() => confirm(`Tirar ${data.user.full_name} da turma ${k.name}?`) && run(() => unenrollStudent(tenantId, studentId, k.id), 'Aluno retirado da turma.')}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
              {moveFrom === k.id && (
                <div className="mt-2 flex gap-2">
                  <select value={moveTo} onChange={e => setMoveTo(e.target.value)} className="h-9 flex-1 rounded-md border border-input bg-background px-2 text-sm text-foreground">
                    <option value="">Mover para…</option>
                    {available.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <Button size="sm" disabled={!moveTo} onClick={async () => { if (await run(() => enrollStudent(tenantId, studentId, moveTo, k.id), 'Aluno trocado de turma.')) setMoveFrom(null); }}>Mover</Button>
                </div>
              )}
            </li>
          ))}
          {data.classes.length === 0 && <li className="text-sm text-muted-foreground">Não está em nenhuma turma desta instituição.</li>}
        </ul>
        <div className="mt-2 flex gap-2">
          <select value={addId} onChange={e => setAddId(e.target.value)} className="h-9 flex-1 rounded-md border border-input bg-background px-2 text-sm text-foreground">
            <option value="">Adicionar a outra turma…</option>
            {available.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <Button size="sm" className="gap-1" disabled={!addId} onClick={async () => { if (await run(() => enrollStudent(tenantId, studentId, addId), 'Aluno adicionado à turma.')) setAddId(''); }}>
            <Plus className="h-3.5 w-3.5" /> Adicionar
          </Button>
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-bold">Desempenho</h3>
        <p className="text-sm text-muted-foreground">{data.submissions.length} entrega(s) · {data.attendance.length} registro(s) de chamada</p>
      </div>

      <div>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-bold"><History className="h-4 w-4 text-primary" /> Histórico (auditoria)</h3>
        <AuditList items={data.history} />
      </div>
    </div>
  );
};

/** Alunos da instituição: busca, ficha do aluno e auditoria geral. */
const TeacherStudentsPage = () => {
  const { tenant } = useAuth();
  const [q, setQ] = useState('');
  const [list, setList] = useState<AdminStudent[] | null>(null);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [classFilter, setClassFilter] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<'alunos' | 'auditoria'>('alunos');
  const [audit, setAudit] = useState<AuditEntry[]>([]);

  const load = useCallback(() => {
    if (!tenant) return;
    fetchStudents(tenant.id, q.trim()).then(setList).catch(() => setList([]));
  }, [tenant, q]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  useEffect(() => { if (tenant) fetchClasses(tenant.id).then(setClasses).catch(() => {}); }, [tenant]);
  useEffect(() => { if (tenant && tab === 'auditoria') fetchAudit(tenant.id).then(setAudit).catch(() => {}); }, [tenant, tab]);

  const shown = useMemo(() => (list ?? []).filter(s => !classFilter || s.classes.some(k => k.id === classFilter)), [list, classFilter]);
  const current = list?.find(s => s.id === selected);

  return (
    <TeacherLayout title="Alunos" subtitle="Dados dos alunos das suas turmas: corrigir, redefinir senha, trocar de turma e ver o histórico">
      <div className="mb-4 flex gap-1 rounded-lg surface-dark p-1 w-fit">
        {(['alunos', 'auditoria'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-md px-4 py-1.5 text-sm ${tab === t ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
            {t === 'alunos' ? 'Alunos' : 'Auditoria'}
          </button>
        ))}
      </div>

      {tab === 'alunos' ? (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            <div className="relative min-w-[240px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por nome ou RA (RA exato acha quem ainda não está em turma)" className="pl-9" />
            </div>
            <select value={classFilter} onChange={e => setClassFilter(e.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Todas as turmas</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          {!list ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /> : (
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr><th className="px-4 py-2">Nome</th><th className="px-4 py-2">RA</th><th className="hidden px-4 py-2 md:table-cell">Turmas</th><th className="hidden px-4 py-2 sm:table-cell">Termos</th></tr>
                </thead>
                <tbody>
                  {shown.map(s => (
                    <tr key={s.id} onClick={() => setSelected(s.id)} className="cursor-pointer border-t border-border hover:bg-secondary/50">
                      <td className="px-4 py-2.5 font-medium">{s.full_name}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">{s.ra}</td>
                      <td className="hidden px-4 py-2.5 text-xs md:table-cell">{s.classes.map(k => k.name).join(', ') || <span className="text-muted-foreground">sem turma</span>}</td>
                      <td className="hidden px-4 py-2.5 sm:table-cell">{s.terms_accepted_at ? <ShieldCheck className="h-4 w-4 text-green-500" /> : <span className="text-xs text-muted-foreground">pendente</span>}</td>
                    </tr>
                  ))}
                  {shown.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">Nenhum aluno encontrado.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="mb-3 text-xs text-muted-foreground">{canManageStaff(tenant?.role) ? 'Últimas 500 ações sobre dados de alunos e da instituição.' : 'Suas últimas ações sobre dados de alunos.'}</p>
          <AuditList items={audit} showTarget />
        </div>
      )}

      <Sheet open={!!selected} onOpenChange={o => !o && setSelected(null)}>
        <SheetContent className="w-full overflow-y-auto bg-background text-foreground sm:max-w-md">
          <SheetHeader><SheetTitle>{current?.full_name ?? 'Aluno'}</SheetTitle></SheetHeader>
          {selected && tenant && <div className="mt-4"><StudentPanel tenantId={tenant.id} studentId={selected} classes={classes} onChanged={load} /></div>}
        </SheetContent>
      </Sheet>
    </TeacherLayout>
  );
};

export default TeacherStudentsPage;
