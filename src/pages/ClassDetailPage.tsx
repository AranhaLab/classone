import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Pencil, CalendarCheck, ClipboardList, GraduationCap, Loader2, QrCode, Trophy, Users } from 'lucide-react';
import TeacherLayout from '@/components/TeacherLayout';
import ClassEditDialog from '@/components/ClassEditDialog';
import ActivitiesList from '@/components/ActivitiesList';
import QuizList from '@/components/QuizList';
import GradesReport from '@/components/GradesReport';
import StudentsPanel from '@/components/StudentsPanel';
import AttendancePanel from '@/components/AttendancePanel';
import ClassQrDialog from '@/components/ClassQrDialog';
import EmptyState from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { isInstitutionView, termsFor } from '@/lib/institution';
import { hasPeriods, periodList, periodName } from '@/lib/periods';
import { ClassRoom, fetchClass, fetchClassStudents, friendlyError } from '@/lib/classService';

const TABS = [
  { value: 'atividades', label: 'Atividades', icon: ClipboardList },
  { value: 'gamificacao', label: 'Gamificação', icon: Trophy },
  { value: 'notas', label: 'Notas', icon: GraduationCap },
  { value: 'chamada', label: 'Chamada', icon: CalendarCheck },
  { value: 'alunos', label: 'Alunos', icon: Users },
];

const ClassDetailPage = () => {
  const { classId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const { toast } = useToast();
  const [classRoom, setClassRoom] = useState<ClassRoom | null>(null);
  const [studentCount, setStudentCount] = useState<number | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const navigate = useNavigate();
  const { tenant } = useAuth();

  const periodParam = Number(params.get('periodo')) || null;
  const tab = TABS.some(t => t.value === params.get('aba')) ? params.get('aba')! : 'atividades';

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchClass(classId), fetchClassStudents(classId)])
      .then(([c, st]) => { setClassRoom(c); setStudentCount(st.length); })
      .catch(err => setError(friendlyError(err, 'Turma não encontrada.')))
      .finally(() => setLoading(false));
  }, [classId]);

  if (loading) {
    return <TeacherLayout><div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div></TeacherLayout>;
  }
  if (error || !classRoom) {
    return <TeacherLayout><EmptyState icon={Users} title="Turma indisponível" description={error || undefined} /></TeacherLayout>;
  }
  const period = hasPeriods(classRoom) && periodParam && periodParam <= classRoom.period_count! ? periodParam : null;

  const back = isInstitutionView(tenant)
    ? { to: `/cursos/${classRoom.course_id ?? 'sem-curso'}`, label: classRoom.segment || termsFor(tenant?.kind).noSegment }
    : { to: '/turmas', label: 'Turmas' };

  return (
    <TeacherLayout
      title={classRoom.name}
      subtitle={
        <span className="flex flex-wrap items-center gap-x-2">
          <Link to={back.to} className="inline-flex items-center gap-1 hover:text-primary"><ArrowLeft className="w-3.5 h-3.5" /> {back.label}</Link>
          <span>·</span>
          <span>{classRoom.subject || 'Sem disciplina'} · {classRoom.school_year}</span>
          {studentCount !== undefined && <><span>·</span><span>{studentCount} aluno{studentCount === 1 ? '' : 's'}</span></>}
          {classRoom.archived && <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">Arquivada</span>}
        </span>
      }
      actions={
        <>
          <Button variant="outline" className="gap-2" onClick={() => setEditOpen(true)}>
            <Pencil className="w-4 h-4" /> Editar turma
          </Button>
          <Button className="gap-2" onClick={() => setQrOpen(true)} disabled={classRoom.archived}>
            <QrCode className="w-4 h-4" /> QR Code · <span className="font-mono tracking-widest">{classRoom.join_code}</span>
          </Button>
        </>
      }
    >
      {hasPeriods(classRoom) && ['atividades', 'gamificacao'].includes(tab) && (
        <div className="mb-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Período da disciplina">
          {[null, ...periodList(classRoom)].map(n => {
            const active = (period ?? null) === n;
            return (
              <button key={String(n)} type="button" role="radio" aria-checked={active}
                onClick={() => setParams(p => { const q = new URLSearchParams(p); if (n) q.set('periodo', String(n)); else q.delete('periodo'); return q; }, { replace: true })}
                className={`rounded-full border px-3 py-1 text-sm transition-colors ${active ? 'border-primary bg-primary text-[#313841] font-semibold' : 'border-border hover:border-primary/60'}`}>
                {n ? periodName(classRoom, n) : 'Todos'}
              </button>
            );
          })}
        </div>
      )}
      <Tabs value={tab} onValueChange={v => setParams(p => { const q = new URLSearchParams(p); q.set('aba', v); return q; }, { replace: true })}>
        <TabsList className="mb-6 h-auto flex-wrap justify-start gap-1 p-1">
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className="gap-2 px-4 py-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Icon className="w-4 h-4" /> {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="atividades"><ActivitiesList classId={classRoom.id} studentCount={studentCount} period={period} /></TabsContent>
        <TabsContent value="gamificacao"><QuizList classId={classRoom.id} period={period} /></TabsContent>
        <TabsContent value="notas"><GradesReport classRoom={classRoom} /></TabsContent>
        <TabsContent value="chamada"><AttendancePanel classRoom={classRoom} onShowQr={() => setQrOpen(true)} /></TabsContent>
        <TabsContent value="alunos">
          <StudentsPanel classId={classRoom.id} onShowQr={() => setQrOpen(true)} onCountChange={setStudentCount} />
        </TabsContent>
      </Tabs>

      <ClassQrDialog classRoom={classRoom} open={qrOpen} onOpenChange={setQrOpen} />
      {editOpen && (
        <ClassEditDialog
          classRoom={classRoom}
          onClose={() => setEditOpen(false)}
          onSaved={c => { setClassRoom(c); fetchClass(classId).then(setClassRoom).catch(() => {}); }}
          onDeleted={() => navigate(back.to, { replace: true })}
        />
      )}
    </TeacherLayout>
  );
};

export default ClassDetailPage;
