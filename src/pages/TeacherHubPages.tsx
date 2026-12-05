import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, Loader2, Users } from 'lucide-react';
import TeacherLayout from '@/components/TeacherLayout';
import QuizList from '@/components/QuizList';
import ActivitiesList from '@/components/ActivitiesList';
import GradesReport from '@/components/GradesReport';
import EmptyState from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useClasses } from '@/hooks/use-classes';
import type { ClassRoom } from '@/lib/classService';

const ALL = 'all';

const ClassFilter = ({ classes, value, onChange, allowAll = true }: {
  classes: ClassRoom[];
  value: string;
  onChange: (v: string) => void;
  allowAll?: boolean;
}) => (
  <Select value={value} onValueChange={onChange}>
    <SelectTrigger className="w-56"><SelectValue placeholder="Escolha a turma" /></SelectTrigger>
    <SelectContent>
      {allowAll && <SelectItem value={ALL}>Todas as turmas</SelectItem>}
      {classes.map(c => (
        <SelectItem key={c.id} value={c.id}>{c.name}{c.archived ? ' (arquivada)' : ''}</SelectItem>
      ))}
    </SelectContent>
  </Select>
);

const Loading = () => <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>;

export const GamificationPage = () => {
  const { classes, loading } = useClasses();
  const [classId, setClassId] = useState(ALL);
  return (
    <TeacherLayout
      title="Gamificação"
      subtitle="Quiz de verdadeiro ou falso com equipes, apostas e ranking ao vivo."
      actions={!loading && classes.length > 0 && <ClassFilter classes={classes} value={classId} onChange={setClassId} />}
    >
      {loading ? <Loading /> : <QuizList key={classId} classId={classId === ALL ? undefined : classId} classes={classes} />}
    </TeacherLayout>
  );
};

export const ActivitiesPage = () => {
  const { classes, loading } = useClasses();
  const [classId, setClassId] = useState(ALL);
  return (
    <TeacherLayout
      title="Atividades"
      subtitle="Perguntas e respostas com correção automática que viram nota."
      actions={!loading && classes.length > 0 && <ClassFilter classes={classes} value={classId} onChange={setClassId} />}
    >
      {loading ? <Loading /> : (
        <ActivitiesList
          key={classId}
          classId={classId === ALL ? undefined : classId}
          classes={classes}
        />
      )}
    </TeacherLayout>
  );
};

export const GradesPage = () => {
  const { classes, loading } = useClasses();
  const [classId, setClassId] = useState('');

  useEffect(() => {
    if (!classId && classes.length > 0) setClassId((classes.find(c => !c.archived) || classes[0]).id);
  }, [classes, classId]);

  const selected = classes.find(c => c.id === classId);

  return (
    <TeacherLayout
      title="Notas"
      subtitle="Boletim da turma por trimestre ou semestre."
      actions={classes.length > 0 && <ClassFilter classes={classes} value={classId} onChange={setClassId} allowAll={false} />}
    >
      {loading ? <Loading /> : classes.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Nenhuma turma"
          description="Crie uma turma e publique atividades para ver as notas aqui."
          action={<Button asChild className="gap-2"><Link to="/turmas"><Users className="w-4 h-4" /> Ir para turmas</Link></Button>}
        />
      ) : selected ? <GradesReport key={selected.id} classRoom={selected} /> : null}
    </TeacherLayout>
  );
};
