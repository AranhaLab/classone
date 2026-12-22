import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart3, Building2, CalendarClock, Copy, KeyRound, Loader2, Pencil, Plus, Trash2, Users, Search } from 'lucide-react';
import TeacherLayout from '@/components/TeacherLayout';
import EmptyState from '@/components/EmptyState';
import AnimatedNumber from '@/components/AnimatedNumber';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { ClassRoom, fetchClasses } from '@/lib/classService';
import { formatGrade, gradeTone } from '@/lib/grades';
import {
  KIND_LABEL, Overview, ROLE_HELP, ROLE_LABEL, SHIFT_LABEL, ScheduleSlot, StaffMember, StaffRole, WEEKDAYS, WEEKDAY_SHORT,
  addStaff, canManageStaff, canViewOverview, deleteSlot, fetchOverview, fetchPlatformTenants, fetchSchedule, fetchStaff,
  formatHours, institutionError, removeStaff, resetStaffPassword, rolesFor, saveSlot, updateStaff, SentInvite, cancelInvite, fetchInvites } from '@/lib/institution';
import TeacherSearchDialog from '@/components/TeacherSearchDialog';

const pct = (v: number | null | undefined) => (v === null || v === undefined ? null : Math.round(v * 100));
const attTone = (v: number | null) => (v === null ? '' : v >= 75 ? 'text-success' : v >= 60 ? 'text-primary' : 'text-destructive');
const hhmm = (t: string) => String(t).slice(0, 5);

// ================= Painel =================

const OverviewPanel = ({ tenantId }: { tenantId: string }) => {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { fetchOverview(tenantId).then(setData).catch(err => setError(institutionError(err, 'Painel indisponível.'))); }, [tenantId]);
  if (error) return <EmptyState icon={BarChart3} title="Painel indisponível" description={error} />;
  if (!data) return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  const t = data.totals;
  const att = pct(t.attendance);
  const stats = [
    { label: 'Professores', node: <AnimatedNumber value={t.teachers} /> },
    { label: 'Turmas ativas', node: <AnimatedNumber value={t.classes} /> },
    { label: 'Alunos', node: <AnimatedNumber value={t.students} /> },
    { label: 'Atividades lançadas', node: <AnimatedNumber value={t.activities} /> },
    { label: 'Média geral', node: <AnimatedNumber value={t.grade_avg} format={formatGrade} />, tone: gradeTone(t.grade_avg) },
    { label: 'Frequência', node: <AnimatedNumber value={att} format={n => `${Math.round(n)}%`} />, tone: attTone(att) },
    { label: 'Aulas no quadro / semana', node: <AnimatedNumber value={t.scheduled_hours} format={formatHours} /> },
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {stats.map(s => (
          <div key={s.label} className="rounded-xl bg-card p-4">
            <p className={`font-display text-2xl font-bold ${s.tone || ''}`}>{s.node}</p>
            <p className="text-[11px] text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-border">
              <th className="p-3">Turma</th><th className="p-3">Professor</th><th className="p-3 text-center">Alunos</th>
              <th className="p-3 text-center">Atividades</th><th className="p-3 text-center">Média</th><th className="p-3 text-center">Frequência</th>
              <th className="p-3 text-center">Chamadas</th><th className="p-3 text-center">Aulas/semana</th>
            </tr>
          </thead>
          <tbody>
            {data.classes.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-muted-foreground">Nenhuma turma ativa ainda.</td></tr>}
            {data.classes.map(c => {
              const a = pct(c.attendance);
              return (
                <tr key={c.id} className="border-b border-border/60 last:border-0">
                  <td className="p-3">
                    <a href={`/turmas/${c.id}`} className="font-semibold hover:text-primary">{c.name}</a>
                    <p className="text-[11px] text-muted-foreground">{[c.subject, c.segment, c.shift && SHIFT_LABEL[c.shift]].filter(Boolean).join(' · ') || '—'}</p>
                  </td>
                  <td className="p-3">{c.teacher_name || <span className="text-muted-foreground">Sem professor</span>}</td>
                  <td className="p-3 text-center">{c.students}</td>
                  <td className="p-3 text-center">{c.activities}</td>
                  <td className={`p-3 text-center font-semibold ${gradeTone(c.grade_avg)}`}>{formatGrade(c.grade_avg)}</td>
                  <td className={`p-3 text-center font-semibold ${attTone(a)}`}>{a === null ? '—' : `${a}%`}</td>
                  <td className="p-3 text-center">{c.lessons}</td>
                  <td className="p-3 text-center">{formatHours(c.weekly_hours)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Média em escala 0–10 das entregas; frequência = presenças ÷ chamadas (faltas justificadas não contam).</p>
    </div>
  );
};

// ================= Equipe =================

const StaffPanel = ({ tenantId, kind, myRole, myId }: { tenantId: string; kind?: string; myRole: string; myId?: string }) => {
  const { toast } = useToast();
  const [list, setList] = useState<StaffMember[] | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [form, setForm] = useState({ full_name: '', email: '', role: 'member' as StaffRole, weekly_hours: '', teaches: true });
  const [busy, setBusy] = useState(false);
  const [temp, setTemp] = useState<{ name: string; email: string | null; password: string } | null>(null);
  const manage = canManageStaff(myRole);
  const roles = rolesFor(kind).filter(r => r !== 'admin' || myRole === 'owner' || myRole === 'admin');

  const load = useCallback(() => fetchStaff(tenantId).then(setList).catch(() => setList([])), [tenantId]);
  useEffect(() => { load(); }, [load]);
  const [invites, setInvites] = useState<SentInvite[]>([]);
  const [searching, setSearching] = useState(false);
  const loadInvites = useCallback(() => { if (manage) fetchInvites(tenantId).then(setInvites).catch(() => {}); }, [tenantId, manage]);
  useEffect(() => { loadInvites(); }, [loadInvites]);

  const startNew = () => { setEditing(null); setForm({ full_name: '', email: '', role: 'member', weekly_hours: '', teaches: true }); setOpen(true); };
  const startEdit = (m: StaffMember) => {
    setEditing(m);
    setForm({ full_name: m.full_name, email: m.email || '', role: m.role, weekly_hours: m.weekly_hours ? String(Number(m.weekly_hours)) : '', teaches: m.teaches });
    setOpen(true);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (editing) {
        await updateStaff(tenantId, editing.id, { ...(editing.role !== 'owner' && editing.id !== myId && { role: form.role }), weekly_hours: form.weekly_hours || null, teaches: form.teaches });
        toast({ title: 'Cadastro atualizado' });
      } else {
        const r = await addStaff(tenantId, form);
        if (r.temp_password) setTemp({ name: form.full_name, email: form.email, password: r.temp_password });
        else toast({ title: 'Convite enviado', description: 'Essa pessoa já tem conta. Ela entra na equipe quando aceitar.' });
        loadInvites();
      }
      setOpen(false);
      load();
    } catch (err) {
      toast({ title: institutionError(err, 'Não foi possível salvar.'), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (m: StaffMember) => {
    if (!window.confirm(`Tirar ${m.full_name} da instituição? A pessoa perde o acesso às turmas, notas e horários daqui na hora. As turmas ficam com a instituição, sem professor. A conta dela continua existindo como professor avulso.`)) return;
    try { await removeStaff(tenantId, m.id); load(); } catch (err) { toast({ title: institutionError(err, 'Não foi possível remover.'), variant: 'destructive' }); }
  };
  const reset = async (m: StaffMember) => {
    if (!window.confirm(`Gerar nova senha provisória para ${m.full_name}?`)) return;
    try { const r = await resetStaffPassword(tenantId, m.id); setTemp({ name: m.full_name, email: m.email, password: r.temp_password }); }
    catch (err) { toast({ title: institutionError(err, 'Não foi possível gerar a senha.'), variant: 'destructive' }); }
  };

  if (!list) return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-4">
      {manage && <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={() => setSearching(true)} className="gap-2"><Search className="h-4 w-4" /> Buscar professor</Button><Button onClick={startNew} className="gap-2"><Plus className="h-4 w-4" /> Cadastrar pessoa</Button></div>}
      {invites.length > 0 && (
        <div className="space-y-2 rounded-xl border border-dashed border-border p-4">
          <p className="text-sm font-semibold">Convites aguardando resposta</p>
          {invites.map(i => (
            <div key={i.id} className="flex items-center gap-3 text-sm">
              <span className="min-w-0 flex-1 truncate">{i.full_name} · <span className="text-muted-foreground">{ROLE_LABEL[i.role]}</span></span>
              <Button size="sm" variant="ghost" onClick={() => cancelInvite(tenantId, i.id).then(loadInvites)}>Cancelar convite</Button>
            </div>
          ))}
        </div>
      )}
      <TeacherSearchDialog open={searching} onOpenChange={setSearching} tenantId={tenantId} roles={roles} onInvited={loadInvites} />
      <div className="space-y-2">
        {list.map(m => {
          const contracted = m.weekly_hours ? Number(m.weekly_hours) : null;
          const over = contracted !== null && m.scheduled_hours > contracted + 0.01;
          return (
            <div key={m.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-card p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary font-bold text-[#313841]">{m.full_name.charAt(0)}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{m.full_name} <span className="ml-1 rounded bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">{ROLE_LABEL[m.role] || m.role}</span></p>
                <p className="truncate text-xs text-muted-foreground">{m.email}</p>
              </div>
              <div className="text-right text-xs">
                <p><span className={`font-display text-base font-bold ${over ? 'text-destructive' : ''}`}>{formatHours(m.scheduled_hours)}</span> <span className="text-muted-foreground">no quadro</span></p>
                <p className="text-muted-foreground">Carga: {contracted === null ? 'não definida' : `${formatHours(contracted)}/semana`} · {m.classes} turma{m.classes === 1 ? '' : 's'}</p>
              </div>
              {manage && (
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" title="Editar" onClick={() => startEdit(m)}><Pencil className="h-4 w-4" /></Button>
                  {m.role !== 'owner' && m.id !== myId && (
                    <>
                      {m.can_reset_password && <Button size="icon" variant="ghost" title="Nova senha provisória" onClick={() => reset(m)}><KeyRound className="h-4 w-4" /></Button>}
                      <Button size="icon" variant="ghost" title="Remover" aria-label={`Tirar ${m.full_name}`} onClick={() => remove(m)}><Trash2 className="h-4 w-4" /></Button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{editing ? `Editar ${editing.full_name}` : 'Cadastrar pessoa'}</DialogTitle>
              <DialogDescription>{editing ? 'Cargo, carga horária e se dá aula.' : 'Criamos a conta com senha provisória, e ela pertence só a esta instituição. Se o e-mail já tiver conta, a pessoa recebe um convite.'}</DialogDescription>
            </DialogHeader>
            {!editing && (
              <>
                <div className="space-y-2"><Label htmlFor="st-name">Nome completo</Label><Input id="st-name" value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} /></div>
                <div className="space-y-2"><Label htmlFor="st-email">E-mail</Label><Input id="st-email" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} /></div>
              </>
            )}
            {editing?.role !== 'owner' && editing?.id !== myId && (
              <div className="space-y-2">
                <Label>Cargo</Label>
                <Select value={form.role} onValueChange={v => setForm(f => ({ ...f, role: v as StaffRole, teaches: v === 'member' ? true : f.teaches }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{roles.map(r => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}</SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">{ROLE_HELP[form.role]}</p>
              </div>
            )}
            <div className="grid grid-cols-2 items-end gap-3">
              <div className="space-y-2"><Label htmlFor="st-hours">Carga horária (h/semana)</Label><Input id="st-hours" type="number" min={0} step={0.5} value={form.weekly_hours} onChange={e => setForm(f => ({ ...f, weekly_hours: e.target.value }))} placeholder="Ex.: 20" /></div>
              <label className="flex h-10 items-center gap-2 text-sm"><Switch checked={form.teaches} onCheckedChange={v => setForm(f => ({ ...f, teaches: v }))} /> Também dá aula</label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={busy || (!editing && (!form.full_name.trim() || !form.email.includes('@')))}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!temp} onOpenChange={o => !o && setTemp(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Senha provisória de {temp?.name}</DialogTitle>
            <DialogDescription>Passe para a pessoa entrar em /login com o e-mail {temp?.email}. Ela troca a senha em Configurações. Esta senha não aparece de novo.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-secondary px-4 py-3">
            <span className="font-mono text-lg tracking-wider">{temp?.password}</span>
            <Button size="sm" variant="outline" className="gap-1" onClick={() => { navigator.clipboard?.writeText(temp?.password || ''); toast({ title: 'Senha copiada' }); }}><Copy className="h-4 w-4" /> Copiar</Button>
          </div>
          <DialogFooter><Button onClick={() => setTemp(null)}>Pronto</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// ================= Quadro de horários =================

const emptySlot = (weekday = 1): Partial<ScheduleSlot> => ({ weekday, starts_at: '07:30', ends_at: '08:20', class_id: null, teacher_id: null, room: '', label: '' });

/** Grade semanal (segunda a sábado; domingo só se houver aula). */
export const WeekGrid = ({ slots, onEdit, onAdd }: { slots: ScheduleSlot[]; onEdit?: (s: ScheduleSlot) => void; onAdd?: (weekday: number) => void }) => {
  const days = [1, 2, 3, 4, 5, 6, ...(slots.some(s => s.weekday === 7) ? [7] : [])];
  return (
    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {days.map(d => {
        const list = slots.filter(s => s.weekday === d);
        const total = list.reduce((sum, s) => sum + (toMin(s.ends_at) - toMin(s.starts_at)) / 60, 0);
        return (
          <div key={d} className="rounded-xl border border-border p-2">
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="font-display text-sm font-bold">{WEEKDAYS[d]}</p>
              <span className="text-[11px] text-muted-foreground">{total ? formatHours(total) : ''}</span>
            </div>
            <div className="space-y-2">
              {list.map(s => (
                <button key={s.id} type="button" disabled={!onEdit} onClick={() => onEdit?.(s)}
                  className="w-full rounded-lg bg-card p-2 text-left text-xs transition-colors enabled:hover:ring-2 enabled:hover:ring-primary">
                  <p className="font-display font-bold text-primary">{hhmm(s.starts_at)}–{hhmm(s.ends_at)}</p>
                  <p className="font-semibold">{s.class_name || s.label || 'Horário'}</p>
                  {s.subject && <p className="text-muted-foreground">{s.subject}</p>}
                  <p className="text-muted-foreground">{[s.teacher_name, s.room].filter(Boolean).join(' · ')}</p>
                </button>
              ))}
              {onAdd && (
                <button type="button" onClick={() => onAdd(d)} className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-border py-2 text-xs text-muted-foreground hover:border-primary hover:text-primary">
                  <Plus className="h-3.5 w-3.5" /> Aula
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
const toMin = (t: string) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };

const SchedulePanel = ({ tenantId, myRole }: { tenantId: string; myRole: string }) => {
  const { toast } = useToast();
  const [slots, setSlots] = useState<ScheduleSlot[] | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [filter, setFilter] = useState<{ teacher: string; cls: string }>({ teacher: 'all', cls: 'all' });
  const [edit, setEdit] = useState<Partial<ScheduleSlot> | null>(null);
  const [busy, setBusy] = useState(false);
  const manage = canManageStaff(myRole);

  const load = useCallback(() => fetchSchedule(tenantId).then(setSlots).catch(() => setSlots([])), [tenantId]);
  useEffect(() => {
    load();
    fetchStaff(tenantId).then(setStaff).catch(() => {});
    fetchClasses(tenantId).then(list => setClasses(list.filter(c => !c.archived))).catch(() => {});
  }, [tenantId, load]);

  const shown = useMemo(() => (slots || []).filter(s =>
    (filter.teacher === 'all' || s.teacher_id === filter.teacher) && (filter.cls === 'all' || s.class_id === filter.cls)), [slots, filter]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setBusy(true);
    try {
      await saveSlot(tenantId, { ...edit, starts_at: hhmm(edit.starts_at!), ends_at: hhmm(edit.ends_at!) });
      setEdit(null);
      load();
    } catch (err) {
      toast({ title: institutionError(err, 'Não foi possível salvar o horário.'), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!edit?.id) return;
    await deleteSlot(tenantId, edit.id).catch(() => {});
    setEdit(null);
    load();
  };

  if (!slots) return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  const teachers = staff.filter(s => s.teaches);
  const NONE = 'none';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Professor</Label>
          <Select value={filter.teacher} onValueChange={v => setFilter(f => ({ ...f, teacher: v }))}>
            <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos</SelectItem>{teachers.map(t => <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Turma</Label>
          <Select value={filter.cls} onValueChange={v => setFilter(f => ({ ...f, cls: v }))}>
            <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todas</SelectItem>{classes.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {manage && <Button className="ml-auto gap-2" onClick={() => setEdit(emptySlot())}><Plus className="h-4 w-4" /> Nova aula</Button>}
      </div>
      <WeekGrid slots={shown} onEdit={manage ? s => setEdit({ ...s }) : undefined} onAdd={manage ? d => setEdit({ ...emptySlot(d), teacher_id: filter.teacher !== 'all' ? filter.teacher : null, class_id: filter.cls !== 'all' ? filter.cls : null }) : undefined} />

      <Dialog open={!!edit} onOpenChange={o => !o && setEdit(null)}>
        <DialogContent>
          {edit && (
            <form onSubmit={save} className="space-y-4">
              <DialogHeader>
                <DialogTitle>{edit.id ? 'Editar aula' : 'Nova aula no quadro'}</DialogTitle>
                <DialogDescription>O sistema avisa se o professor, a turma ou a sala já estiverem ocupados no horário.</DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-2">
                  <Label>Dia</Label>
                  <Select value={String(edit.weekday)} onValueChange={v => setEdit(s => ({ ...s!, weekday: Number(v) }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{[1, 2, 3, 4, 5, 6, 7].map(d => <SelectItem key={d} value={String(d)}>{WEEKDAY_SHORT[d]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2"><Label htmlFor="sl-start">Início</Label><Input id="sl-start" type="time" value={hhmm(edit.starts_at!)} onChange={e => setEdit(s => ({ ...s!, starts_at: e.target.value }))} /></div>
                <div className="space-y-2"><Label htmlFor="sl-end">Fim</Label><Input id="sl-end" type="time" value={hhmm(edit.ends_at!)} onChange={e => setEdit(s => ({ ...s!, ends_at: e.target.value }))} /></div>
              </div>
              <div className="space-y-2">
                <Label>Turma</Label>
                <Select value={edit.class_id || NONE} onValueChange={v => {
                  const cls = classes.find(c => c.id === v);
                  setEdit(s => ({ ...s!, class_id: v === NONE ? null : v, teacher_id: s!.teacher_id || (cls as any)?.teacher_id || null }));
                }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value={NONE}>Sem turma (reunião, plantão...)</SelectItem>{classes.map(c => <SelectItem key={c.id} value={c.id}>{c.name}{c.subject ? ` · ${c.subject}` : ''}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Professor</Label>
                <Select value={edit.teacher_id || NONE} onValueChange={v => setEdit(s => ({ ...s!, teacher_id: v === NONE ? null : v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value={NONE}>Sem professor</SelectItem>{teachers.map(t => <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2"><Label htmlFor="sl-room">Sala</Label><Input id="sl-room" value={edit.room || ''} onChange={e => setEdit(s => ({ ...s!, room: e.target.value }))} placeholder="Ex.: Sala 3, Lab 2" /></div>
                <div className="space-y-2"><Label htmlFor="sl-label">Observação</Label><Input id="sl-label" value={edit.label || ''} onChange={e => setEdit(s => ({ ...s!, label: e.target.value }))} placeholder="Ex.: Hora-atividade" /></div>
              </div>
              <DialogFooter className="gap-2 sm:justify-between">
                {edit.id ? <Button type="button" variant="ghost" className="gap-1 text-destructive" onClick={remove}><Trash2 className="h-4 w-4" /> Excluir</Button> : <span />}
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setEdit(null)}>Cancelar</Button>
                  <Button type="submit" disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar</Button>
                </div>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

// ================= Página da instituição =================

const TABS = [
  { value: 'painel', label: 'Painel geral', icon: BarChart3 },
  { value: 'equipe', label: 'Equipe', icon: Users },
  { value: 'horarios', label: 'Quadro de horários', icon: CalendarClock },
];

const InstitutionPage = () => {
  const { tenant, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(t => t.value === params.get('aba')) ? params.get('aba')! : 'painel';
  if (!tenant) return null;
  if (!canViewOverview(tenant.role)) {
    return <TeacherLayout title="Instituição"><EmptyState icon={Building2} title="Acesso da gestão" description="O painel da instituição é para a direção, coordenação e gestão. Suas aulas ficam em Meu quadro." /></TeacherLayout>;
  }
  return (
    <TeacherLayout title={tenant.name} subtitle={<span>{KIND_LABEL[tenant.kind as keyof typeof KIND_LABEL] || 'Instituição'} · você é {ROLE_LABEL[tenant.role as StaffRole] || tenant.role}</span>}>
      <Tabs value={tab} onValueChange={v => setParams({ aba: v }, { replace: true })}>
        <TabsList className="mb-6 h-auto flex-wrap justify-start gap-1 p-1">
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className="gap-2 px-4 py-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Icon className="h-4 w-4" /> {label}</TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="painel"><OverviewPanel tenantId={tenant.id} /></TabsContent>
        <TabsContent value="equipe"><StaffPanel tenantId={tenant.id} kind={tenant.kind} myRole={tenant.role} myId={user?.id} /></TabsContent>
        <TabsContent value="horarios"><SchedulePanel tenantId={tenant.id} myRole={tenant.role} /></TabsContent>
      </Tabs>
    </TeacherLayout>
  );
};

export default InstitutionPage;

/** Quadro semanal do professor logado (aulas do quadro de horários). */
export const AgendaPage = () => {
  const { tenant, user } = useAuth();
  const [slots, setSlots] = useState<ScheduleSlot[] | null>(null);
  useEffect(() => { if (tenant && user) fetchSchedule(tenant.id, { teacherId: user.id }).then(setSlots).catch(() => setSlots([])); }, [tenant?.id, user?.id]);
  const total = (slots || []).reduce((s, x) => s + (toMin(x.ends_at) - toMin(x.starts_at)) / 60, 0);
  const contracted = tenant?.weekly_hours ? Number(tenant.weekly_hours) : null;
  return (
    <TeacherLayout title="Meu quadro de horários" subtitle={`${formatHours(total)} de aula por semana${contracted ? ` · carga contratada ${formatHours(contracted)}` : ''}`}>
      {!slots ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        : slots.length === 0 ? <EmptyState icon={CalendarClock} title="Nenhuma aula no quadro" description="Quando a coordenação montar o quadro de horários, suas aulas aparecem aqui." />
        : <WeekGrid slots={slots} />}
    </TeacherLayout>
  );
};

/** Gestor da plataforma: todas as instituições. */
export const PlatformPage = () => {
  const { user } = useAuth();
  const [list, setList] = useState<any[] | null>(null);
  useEffect(() => { fetchPlatformTenants().then(setList).catch(() => setList([])); }, []);
  if (!user?.platform_admin) return <TeacherLayout title="Plataforma"><EmptyState icon={Building2} title="Acesso restrito" description="Só o gestor da plataforma vê esta página." /></TeacherLayout>;
  return (
    <TeacherLayout title="Plataforma" subtitle="Instituições e professores independentes cadastrados">
      {!list ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /> : (
        <div className="space-y-2">
          {list.map(t => (
            <div key={t.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-card p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t.name} <span className="ml-1 rounded bg-secondary px-1.5 py-0.5 text-[11px] text-muted-foreground">{KIND_LABEL[t.kind as keyof typeof KIND_LABEL] || t.kind}</span></p>
                <p className="text-xs text-muted-foreground">{t.owner_name} · {t.owner_email} · desde {new Date(t.created_at).toLocaleDateString('pt-BR')}</p>
              </div>
              <p className="text-xs text-muted-foreground">{t.staff} na equipe · {t.classes} turmas · {t.students} alunos</p>
            </div>
          ))}
        </div>
      )}
    </TeacherLayout>
  );
};
