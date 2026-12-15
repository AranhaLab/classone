import { useEffect, useMemo, useState } from 'react';
import { Download, GraduationCap, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import EmptyState from '@/components/EmptyState';
import {
  Activity, ClassRoom, ClassStudent, Submission,
  fetchActivities, fetchClassStudents, fetchSubmissions, friendlyError,
} from '@/lib/classService';
import {
  DIVISION_LABEL, Division, formatGrade, gradeTone, periodCount, periodLabel, periodOf, studentPeriodAverage, toTen,
} from '@/lib/grades';
import { hasPeriods, periodList, periodName, periodSummary } from '@/lib/periods';

interface Props {
  classRoom: ClassRoom;
}

const GradesReport = ({ classRoom }: Props) => {
  const [division, setDivision] = useState<Division>('trimestre');
  const [period, setPeriod] = useState<string>('all');
  const [missingAsZero, setMissingAsZero] = useState(true);
  const [students, setStudents] = useState<ClassStudent[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    Promise.all([fetchClassStudents(classRoom.id), fetchActivities({ classId: classRoom.id })])
      .then(async ([st, acts]) => {
        const published = acts.filter(a => a.status !== 'draft').sort((a, b) => a.applied_on.localeCompare(b.applied_on));
        setStudents(st);
        setActivities(published);
        setSubmissions(await fetchSubmissions(published.map(a => a.id)));
      })
      .catch(err => setError(friendlyError(err, 'Não foi possível carregar as notas.')))
      .finally(() => setLoading(false));
  }, [classRoom.id]);

  useEffect(() => setPeriod('all'), [division]);

  // Turma dividida (trimestres, bimestres...): agrupa pelo período escolhido em cada atividade/quiz.
  // Sem divisão: agrupa pela data de aplicação. 0 = "Sem período".
  const divided = hasPeriods(classRoom);
  const periods = useMemo(() => {
    if (!divided) return Array.from({ length: periodCount(division) }, (_, i) => i + 1);
    const list = periodList(classRoom);
    return activities.some(a => !a.period || !list.includes(a.period)) ? [...list, 0] : list;
  }, [division, divided, classRoom, activities]);
  const label = (p: number) => (divided ? (p === 0 ? 'Sem período' : periodName(classRoom, p)) : periodLabel(p, division));
  const activitiesByPeriod = useMemo(() => {
    const map = new Map<number, Activity[]>();
    const list = periodList(classRoom);
    periods.forEach(p => map.set(p, activities.filter(a => divided
      ? (p === 0 ? !a.period || !list.includes(a.period) : a.period === p)
      : periodOf(a.applied_on, division) === p)));
    return map;
  }, [activities, periods, division, divided, classRoom]);

  const selectedActivities = period === 'all' ? [] : activitiesByPeriod.get(Number(period)) || [];

  const rows = useMemo(() => students.map(st => {
    const perPeriod = periods.map(p => studentPeriodAverage(st.user_id, activitiesByPeriod.get(p) || [], submissions, missingAsZero));
    const valid = perPeriod.filter((v): v is number => v !== null);
    const final = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
    return { student: st, perPeriod, final };
  }), [students, periods, activitiesByPeriod, submissions, missingAsZero]);

  const exportCsv = () => {
    const sep = ';';
    const fmt = (v: number | null) => (v === null ? '' : v.toFixed(1).replace('.', ','));
    let header: string[];
    let lines: string[][];
    if (period === 'all') {
      header = ['Aluno', ...periods.map(label), 'Média final'];
      lines = rows.map(r => [r.student.display_name, ...r.perPeriod.map(fmt), fmt(r.final)]);
    } else {
      header = ['Aluno', ...selectedActivities.map(a => a.title), 'Média do período'];
      lines = rows.map(r => {
        const per = r.perPeriod[periods.indexOf(Number(period))];
        return [
          r.student.display_name,
          ...selectedActivities.map(a => {
            const s = submissions.find(x => x.activity_id === a.id && x.user_id === r.student.user_id);
            return s ? fmt(toTen(s)) : '';
          }),
          fmt(per),
        ];
      });
    }
    const csv = [header, ...lines].map(l => l.map(c => `"${String(c).replace(/"/g, '""')}"`).join(sep)).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `notas-${classRoom.name.replace(/\s+/g, '-').toLowerCase()}-${divided ? classRoom.period_kind : division}${period === 'all' ? '' : '-' + period}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>;
  if (error) return <EmptyState icon={GraduationCap} title="Notas indisponíveis" description={error} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-border bg-card p-4">
        <div className="space-y-1.5">
          <Label className="text-xs">Divisão</Label>
          {divided ? (
            <p className="h-10 flex items-center text-sm font-semibold">{periodSummary(classRoom)}</p>
          ) : (
          <Select value={division} onValueChange={v => setDivision(v as Division)}>
            <SelectTrigger className="w-40 bg-background"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(DIVISION_LABEL) as Division[]).map(d => <SelectItem key={d} value={d}>{DIVISION_LABEL[d]}</SelectItem>)}
            </SelectContent>
          </Select>
          )}
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Período</Label>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-44 bg-background"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Ano todo ({classRoom.school_year})</SelectItem>
              {periods.map(p => <SelectItem key={p} value={String(p)}>{label(p)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <Switch checked={missingAsZero} onCheckedChange={setMissingAsZero} />
          Sem entrega em atividade encerrada vale 0
        </label>
        <Button variant="outline" className="ml-auto gap-2 bg-transparent hover:bg-secondary" onClick={exportCsv} disabled={students.length === 0}>
          <Download className="w-4 h-4" /> Exportar CSV
        </Button>
      </div>

      {students.length === 0 ? (
        <EmptyState icon={GraduationCap} title="Nenhum aluno na turma" description="Mostre o QR Code da turma para os alunos entrarem." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">Aluno</th>
                {period === 'all'
                  ? periods.map(p => (
                    <th key={p} className="px-4 py-3 text-center font-medium">
                      {label(p)}
                      <span className="block text-[10px] font-normal">{(activitiesByPeriod.get(p) || []).length} ativ.</span>
                    </th>
                  ))
                  : selectedActivities.map(a => (
                    <th key={a.id} className="px-3 py-3 text-center font-medium max-w-[9rem]">
                      <span className="line-clamp-2">{a.title}</span>
                      <span className="block text-[10px] font-normal">{new Date(a.applied_on + 'T12:00:00').toLocaleDateString('pt-BR')}</span>
                    </th>
                  ))}
                <th className="px-4 py-3 text-center font-medium text-primary">{period === 'all' ? 'Média final' : 'Média'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ student, perPeriod, final }) => {
                const value = period === 'all' ? final : perPeriod[periods.indexOf(Number(period))];
                return (
                  <tr key={student.user_id} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-3 font-medium">{student.display_name}</td>
                    {period === 'all'
                      ? perPeriod.map((v, i) => <td key={i} className={`px-4 py-3 text-center font-display ${gradeTone(v)}`}>{formatGrade(v)}</td>)
                      : selectedActivities.map(a => {
                        const s = submissions.find(x => x.activity_id === a.id && x.user_id === student.user_id);
                        const v = s ? toTen(s) : null;
                        return <td key={a.id} className={`px-3 py-3 text-center font-display ${gradeTone(v)}`}>{formatGrade(v)}</td>;
                      })}
                    <td className={`px-4 py-3 text-center font-display font-bold ${gradeTone(value)}`}>{formatGrade(value)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {period !== 'all' && selectedActivities.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nenhuma atividade publicada neste período.</p>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {divided
          ? 'Notas na escala de 0 a 10. Cada atividade e quiz conta no período escolhido nele; a média final é a média dos períodos.'
          : 'Notas na escala de 0 a 10. Trimestres: jan–abr, mai–ago, set–dez · Semestres: jan–jun, jul–dez (pela data de aplicação da atividade).'}
      </p>
    </div>
  );
};

export default GradesReport;
