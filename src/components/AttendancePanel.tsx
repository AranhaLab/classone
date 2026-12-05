import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, Check, Download, Loader2, Pencil, QrCode, Trash2, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import EmptyState from '@/components/EmptyState';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { ClassRoom, ClassStudent, fetchClassStudents, friendlyError } from '@/lib/classService';
import {
  ATTENDANCE_LABEL, AttendanceRecord, AttendanceSession, AttendanceStatus,
  deleteAttendance, fetchAttendance, frequencyOf, frequencyTone, saveAttendance, updateClassStudent,
} from '@/lib/attendanceService';

interface Props {
  classRoom: ClassRoom;
  onShowQr: () => void;
}

interface Draft {
  id: string | null;
  held_on: string;
  topic: string;
  statuses: Record<string, AttendanceStatus>;
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmtDate = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });

const STATUS_STYLE: Record<AttendanceStatus, string> = {
  present: 'bg-green-600 text-white',
  absent: 'bg-red-600 text-white',
  excused: 'bg-[#eeeeee] text-[#313841]',
};

const AttendancePanel = ({ classRoom, onShowQr }: Props) => {
  const { toast } = useToast();
  const [students, setStudents] = useState<ClassStudent[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingStudent, setEditingStudent] = useState<ClassStudent | null>(null);
  const [studentForm, setStudentForm] = useState({ display_name: '', ra: '' });
  const [deleting, setDeleting] = useState<AttendanceSession | null>(null);

  const load = async () => {
    const [st, att] = await Promise.all([fetchClassStudents(classRoom.id), fetchAttendance(classRoom.id)]);
    setStudents(st);
    setSessions(att.sessions);
    setRecords(att.records);
  };

  useEffect(() => {
    setLoading(true);
    load()
      .catch(err => setError(friendlyError(err, 'Não foi possível carregar a lista de chamada.')))
      .finally(() => setLoading(false));
  }, [classRoom.id]);

  // Ordem alfabética = número de chamada
  const roll = useMemo(
    () => [...students].sort((a, b) => a.display_name.localeCompare(b.display_name, 'pt-BR', { sensitivity: 'base' })),
    [students],
  );

  const startNew = () =>
    setDraft({ id: null, held_on: today(), topic: '', statuses: Object.fromEntries(roll.map(s => [s.user_id, 'present' as AttendanceStatus])) });

  const startEdit = (s: AttendanceSession) => {
    const own = new Map(records.filter(r => r.session_id === s.id).map(r => [r.user_id, r.status]));
    setDraft({
      id: s.id,
      held_on: s.held_on,
      topic: s.topic || '',
      statuses: Object.fromEntries(roll.map(st => [st.user_id, own.get(st.user_id) || 'present'])),
    });
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      await saveAttendance(
        draft.id,
        { class_id: classRoom.id, tenant_id: classRoom.tenant_id, held_on: draft.held_on, topic: draft.topic.trim() || null },
        draft.statuses,
      );
      await load();
      setDraft(null);
      toast({ title: 'Chamada salva' });
    } catch (err) {
      toast({ title: friendlyError(err, 'Erro ao salvar a chamada'), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteAttendance(deleting.id);
      setSessions(prev => prev.filter(s => s.id !== deleting.id));
      setRecords(prev => prev.filter(r => r.session_id !== deleting.id));
      toast({ title: 'Chamada excluída' });
    } catch {
      toast({ title: 'Erro ao excluir a chamada', variant: 'destructive' });
    } finally {
      setDeleting(null);
    }
  };

  const openStudent = (s: ClassStudent) => {
    setEditingStudent(s);
    setStudentForm({ display_name: s.display_name, ra: s.ra || '' });
  };

  const saveStudent = async () => {
    if (!editingStudent) return;
    const patch = { display_name: studentForm.display_name.trim(), ra: studentForm.ra.trim().toUpperCase() || null };
    try {
      await updateClassStudent(classRoom.id, editingStudent.user_id, patch);
      setStudents(prev => prev.map(s => (s.user_id === editingStudent.user_id ? { ...s, ...patch } : s)));
      setEditingStudent(null);
      toast({ title: 'Aluno atualizado' });
    } catch (err) {
      toast({ title: friendlyError(err, 'Erro ao atualizar aluno'), variant: 'destructive' });
    }
  };

  const exportCsv = () => {
    const ordered = [...sessions].reverse();
    const header = ['Nº', 'Nome', 'RA', ...ordered.map(s => s.held_on), 'Frequência %'];
    const lines = roll.map((st, i) => {
      const own = new Map(records.filter(r => r.user_id === st.user_id).map(r => [r.session_id, r.status]));
      const freq = frequencyOf(st.user_id, sessions, records);
      return [
        String(i + 1), st.display_name, st.ra || '',
        ...ordered.map(s => ({ present: 'P', absent: 'F', excused: 'J' } as const)[own.get(s.id) as AttendanceStatus] || ''),
        freq === null ? '' : String(freq),
      ];
    });
    const csv = [header, ...lines].map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `chamada-${classRoom.name.replace(/\s+/g, '-').toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>;
  if (error) return <EmptyState icon={Users} title="Lista de chamada indisponível" description={error} />;
  if (roll.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Lista de chamada vazia"
        description="Os alunos entram na lista sozinhos: escaneiam o QR Code, informam nome completo e RA e já aparecem aqui."
        action={<Button onClick={onShowQr} className="gap-2"><QrCode className="w-4 h-4" /> Mostrar QR Code</Button>}
      />
    );
  }

  // ---------- Fazendo a chamada ----------
  if (draft) {
    const counts = Object.values(draft.statuses).reduce(
      (acc, s) => ({ ...acc, [s]: acc[s] + 1 }),
      { present: 0, absent: 0, excused: 0 } as Record<AttendanceStatus, number>,
    );
    const setAll = (status: AttendanceStatus) =>
      setDraft({ ...draft, statuses: Object.fromEntries(roll.map(s => [s.user_id, status])) });

    return (
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="att-date">Data da aula</Label>
            <Input id="att-date" type="date" value={draft.held_on} onChange={e => setDraft({ ...draft, held_on: e.target.value })} className="w-44 bg-background" />
          </div>
          <div className="flex-1 min-w-[14rem] space-y-1.5">
            <Label htmlFor="att-topic">Conteúdo (opcional)</Label>
            <Input id="att-topic" value={draft.topic} onChange={e => setDraft({ ...draft, topic: e.target.value })} placeholder="Ex.: Normalização — 2FN e 3FN" className="bg-background" />
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-muted-foreground">
            <span className="font-semibold text-success">{counts.present} presentes</span> ·{' '}
            <span className="font-semibold text-danger">{counts.absent} faltas</span> ·{' '}
            {counts.excused} justificadas
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setAll('present')}>Todos presentes</Button>
            <Button size="sm" variant="outline" onClick={() => setAll('absent')}>Todos com falta</Button>
          </div>
        </div>

        <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
          {roll.map((s, i) => {
            const status = draft.statuses[s.user_id] || 'present';
            return (
              <li key={s.user_id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <span className="w-7 text-center font-display text-xs text-muted-foreground">{i + 1}</span>
                <div className="flex-1 min-w-[10rem]">
                  <p className="font-medium leading-tight">{s.display_name}</p>
                  <p className="font-mono text-xs text-muted-foreground">{s.ra || 'sem RA'}</p>
                </div>
                <div className="flex gap-1" role="radiogroup" aria-label={`Presença de ${s.display_name}`}>
                  {(['present', 'absent', 'excused'] as AttendanceStatus[]).map(opt => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={status === opt}
                      onClick={() => setDraft({ ...draft, statuses: { ...draft.statuses, [s.user_id]: opt } })}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                        status === opt ? STATUS_STYLE[opt] : 'bg-white/10 text-muted-foreground hover:bg-white/20'
                      }`}
                    >
                      {ATTENDANCE_LABEL[opt]}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDraft(null)} disabled={saving}>Cancelar</Button>
          <Button onClick={save} disabled={saving || !draft.held_on} className="gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Salvar chamada
          </Button>
        </div>
      </div>
    );
  }

  // ---------- Lista + histórico ----------
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {roll.length} aluno{roll.length === 1 ? '' : 's'} na lista · {sessions.length} chamada{sessions.length === 1 ? '' : 's'} registrada{sessions.length === 1 ? '' : 's'}
          <span className="block text-xs">Fazer chamada é opcional; a frequência só considera as aulas registradas.</span>
        </p>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2" onClick={exportCsv}><Download className="w-4 h-4" /> Exportar</Button>
          <Button className="gap-2" onClick={startNew}><CalendarCheck className="w-4 h-4" /> Fazer chamada</Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="px-4 py-3 font-medium w-12">Nº</th>
              <th className="px-4 py-3 font-medium">Nome completo</th>
              <th className="px-4 py-3 font-medium">RA</th>
              <th className="px-4 py-3 text-center font-medium">Faltas</th>
              <th className="px-4 py-3 text-center font-medium">Frequência</th>
              <th className="px-2 py-3" />
            </tr>
          </thead>
          <tbody>
            {roll.map((s, i) => {
              const freq = frequencyOf(s.user_id, sessions, records);
              const absences = records.filter(r => r.user_id === s.user_id && r.status === 'absent').length;
              return (
                <tr key={s.user_id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3 font-display text-muted-foreground">{i + 1}</td>
                  <td className="px-4 py-3 font-medium">{s.display_name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{s.ra || <span className="text-muted-foreground">—</span>}</td>
                  <td className="px-4 py-3 text-center">{sessions.length ? absences : '—'}</td>
                  <td className={`px-4 py-3 text-center font-display font-semibold ${frequencyTone(freq)}`}>{freq === null ? '—' : `${freq}%`}</td>
                  <td className="px-2 py-3 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-primary hover:bg-white/10"
                      onClick={() => openStudent(s)}
                      aria-label={`Editar ${s.display_name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {sessions.length > 0 && (
        <section>
          <h3 className="mb-3 font-display font-bold">Chamadas registradas</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sessions.map(s => {
              const own = records.filter(r => r.session_id === s.id);
              const present = own.filter(r => r.status === 'present').length;
              const absent = own.filter(r => r.status === 'absent').length;
              return (
                <div key={s.id} className="rounded-xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display font-semibold capitalize">{fmtDate(s.held_on)}</p>
                      {s.topic && <p className="truncate text-xs text-muted-foreground">{s.topic}</p>}
                    </div>
                    <div className="flex shrink-0">
                      <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-muted-foreground hover:text-primary hover:bg-white/10" onClick={() => startEdit(s)} aria-label="Editar chamada">
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-white/10" onClick={() => setDeleting(s)} aria-label="Excluir chamada">
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full bg-green-600 px-2.5 py-1 font-semibold text-white"><Check className="w-3 h-3" /> {present}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 font-semibold text-white"><X className="w-3 h-3" /> {absent}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <Dialog open={Boolean(editingStudent)} onOpenChange={o => !o && setEditingStudent(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar aluno</DialogTitle>
            <DialogDescription>Corrija o nome ou o RA como devem aparecer na lista de chamada.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="st-name">Nome completo</Label>
              <Input id="st-name" value={studentForm.display_name} onChange={e => setStudentForm({ ...studentForm, display_name: e.target.value })} className="bg-background" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-ra">RA</Label>
              <Input id="st-ra" value={studentForm.ra} onChange={e => setStudentForm({ ...studentForm, ra: e.target.value.toUpperCase() })} className="bg-background font-mono" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingStudent(null)}>Cancelar</Button>
            <Button onClick={saveStudent} disabled={!studentForm.display_name.trim()}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleting)} onOpenChange={o => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir a chamada de {deleting && fmtDate(deleting.held_on)}?</AlertDialogTitle>
            <AlertDialogDescription>As presenças e faltas desse dia são apagadas e a frequência é recalculada.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AttendancePanel;
