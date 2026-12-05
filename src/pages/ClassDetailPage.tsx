import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Archive, ArchiveRestore, ArrowLeft, CalendarCheck, ClipboardList, GraduationCap, Loader2, QrCode, Trophy, Users } from 'lucide-react';
import TeacherLayout from '@/components/TeacherLayout';
import ActivitiesList from '@/components/ActivitiesList';
import QuizList from '@/components/QuizList';
import GradesReport from '@/components/GradesReport';
import StudentsPanel from '@/components/StudentsPanel';
import AttendancePanel from '@/components/AttendancePanel';
import ClassQrDialog from '@/components/ClassQrDialog';
import EmptyState from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { ClassRoom, fetchClass, fetchClassStudents, friendlyError, updateClass } from '@/lib/classService';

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

  const tab = TABS.some(t => t.value === params.get('aba')) ? params.get('aba')! : 'atividades';

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchClass(classId), fetchClassStudents(classId)])
      .then(([c, st]) => { setClassRoom(c); setStudentCount(st.length); })
      .catch(err => setError(friendlyError(err, 'Turma não encontrada.')))
      .finally(() => setLoading(false));
  }, [classId]);

  const toggleArchive = async () => {
    if (!classRoom) return;
    try {
      await updateClass(classRoom.id, { archived: !classRoom.archived });
      setClassRoom({ ...classRoom, archived: !classRoom.archived });
      toast({ title: classRoom.archived ? 'Turma reativada' : 'Turma arquivada' });
    } catch {
      toast({ title: 'Erro ao atualizar turma', variant: 'destructive' });
    }
  };

  if (loading) {
    return <TeacherLayout><div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div></TeacherLayout>;
  }
  if (error || !classRoom) {
    return <TeacherLayout><EmptyState icon={Users} title="Turma indisponível" description={error || undefined} /></TeacherLayout>;
  }

  return (
    <TeacherLayout
      title={classRoom.name}
      subtitle={
        <span className="flex flex-wrap items-center gap-x-2">
          <Link to="/turmas" className="inline-flex items-center gap-1 hover:text-primary"><ArrowLeft className="w-3.5 h-3.5" /> Turmas</Link>
          <span>·</span>
          <span>{classRoom.subject || 'Sem disciplina'} · {classRoom.school_year}</span>
          {studentCount !== undefined && <><span>·</span><span>{studentCount} aluno{studentCount === 1 ? '' : 's'}</span></>}
          {classRoom.archived && <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">Arquivada</span>}
        </span>
      }
      actions={
        <>
          <Button variant="outline" className="gap-2" onClick={toggleArchive}>
            {classRoom.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
            {classRoom.archived ? 'Reativar' : 'Arquivar'}
          </Button>
          <Button className="gap-2" onClick={() => setQrOpen(true)} disabled={classRoom.archived}>
            <QrCode className="w-4 h-4" /> QR Code · <span className="font-mono tracking-widest">{classRoom.join_code}</span>
          </Button>
        </>
      }
    >
      <Tabs value={tab} onValueChange={v => setParams({ aba: v }, { replace: true })}>
        <TabsList className="mb-6 h-auto flex-wrap justify-start gap-1 p-1">
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className="gap-2 px-4 py-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Icon className="w-4 h-4" /> {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="atividades"><ActivitiesList classId={classRoom.id} studentCount={studentCount} /></TabsContent>
        <TabsContent value="gamificacao"><QuizList classId={classRoom.id} /></TabsContent>
        <TabsContent value="notas"><GradesReport classRoom={classRoom} /></TabsContent>
        <TabsContent value="chamada"><AttendancePanel classRoom={classRoom} onShowQr={() => setQrOpen(true)} /></TabsContent>
        <TabsContent value="alunos">
          <StudentsPanel classId={classRoom.id} onShowQr={() => setQrOpen(true)} onCountChange={setStudentCount} />
        </TabsContent>
      </Tabs>

      <ClassQrDialog classRoom={classRoom} open={qrOpen} onOpenChange={setQrOpen} />
    </TeacherLayout>
  );
};

export default ClassDetailPage;
