import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Archive, Loader2, Pencil, Plus, Users } from 'lucide-react';
import ClassCard from '@/components/ClassCard';
import ClassEditDialog from '@/components/ClassEditDialog';
import EmptyState from '@/components/EmptyState';
import NewClassDialog from '@/components/NewClassDialog';
import TeacherLayout from '@/components/TeacherLayout';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { ClassRoom, fetchClasses, friendlyError } from '@/lib/classService';
import { isInstitutionView } from '@/lib/institution';

const ClassesPage = () => {
  const { tenant } = useAuth();
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ClassRoom | null>(null);

  useEffect(() => {
    if (!tenant) return;
    setLoading(true);
    fetchClasses(tenant.id)
      .then(setClasses)
      .catch(err => setError(friendlyError(err, 'Não foi possível carregar as turmas.')))
      .finally(() => setLoading(false));
  }, [tenant?.id]);

  // A gestão navega por curso ou série; o professor, pelas turmas dele.
  if (isInstitutionView(tenant)) return <Navigate to="/cursos" replace />;
  const showTeacher = tenant?.role === 'monitor';

  const active = classes.filter(c => !c.archived);
  const archived = classes.filter(c => c.archived);

  return (
    <TeacherLayout
      title="Turmas"
      subtitle="Crie a turma e, dentro dela, organize atividades, gamificação e notas."
      actions={
        <Button onClick={() => setOpen(true)} className="gap-2 font-display">
          <Plus className="w-4 h-4" /> Nova turma
        </Button>
      }
    >
      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>
      ) : error ? (
        <EmptyState icon={Users} title="Turmas indisponíveis" description={error} />
      ) : active.length === 0 && archived.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Nenhuma turma ainda"
          description="Comece criando sua primeira turma. Depois é só mostrar o QR Code para os alunos entrarem."
          action={<Button onClick={() => setOpen(true)} className="gap-2"><Plus className="w-4 h-4" /> Criar turma</Button>}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {active.map(c => (
              <ClassCard key={c.id} classRoom={c} showTeacher={showTeacher} onEdit={() => setEditing(c)} />
            ))}
          </div>

          {archived.length > 0 && (
            <div className="mt-10">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground mb-3">
                <Archive className="w-4 h-4" /> Arquivadas
              </h2>
              <div className="flex flex-wrap gap-2">
                {archived.map(c => (
                  <span key={c.id} className="inline-flex items-center rounded-lg border border-border text-sm hover:border-primary">
                    <Link to={`/turmas/${c.id}`} className="px-3 py-1.5">{c.name} · {c.school_year}</Link>
                    <button type="button" aria-label={`Editar ${c.name}`} onClick={() => setEditing(c)} className="border-l border-border px-2 py-1.5 text-muted-foreground hover:text-primary">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <ClassEditDialog
        classRoom={editing}
        onClose={() => setEditing(null)}
        onSaved={c => {
          setClasses(prev => prev.map(x => (x.id === c.id ? c : x)));
          if (tenant) fetchClasses(tenant.id).then(setClasses).catch(() => {}); // traz o nome do professor novo
        }}
        onDeleted={id => setClasses(prev => prev.filter(x => x.id !== id))}
      />

      <NewClassDialog open={open} onOpenChange={setOpen} />
    </TeacherLayout>
  );
};

export default ClassesPage;
