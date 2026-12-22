import { ReactNode, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FlaskConical, LogOut, ScanLine, UserCog } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ClassOneLogo from '@/components/ClassOneLogo';
import { useAuth } from '@/context/AuthContext';
import { fetchMyExam } from '@/lib/classService';

const StudentShell = ({ children }: { children: ReactNode }) => {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  // Prova em andamento: qualquer página da área do aluno volta para ela.
  useEffect(() => {
    fetchMyExam().then(e => { if (e.activity_id) navigate(`/aluno/prova/${e.activity_id}`, { replace: true }); }).catch(() => {});
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background bg-grid-pattern">
      <header className="sticky top-0 z-30 px-3 pt-3">
        <div className="surface-dark max-w-5xl mx-auto flex items-center justify-between rounded-2xl border border-border px-4 py-3 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.45)]">
          <Link to="/aluno"><ClassOneLogo size="sm" inverted /></Link>
          <div className="flex items-center gap-1">
          <Button asChild variant="ghost" size="sm" className="gap-1.5 text-xs hover:bg-secondary">
            <Link to="/entrar?ler=1"><ScanLine className="w-3.5 h-3.5" /> Entrar em turma</Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="gap-1.5 text-xs hover:bg-secondary">
            <Link to="/aluno/laboratorio" aria-label="Laboratório"><FlaskConical className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Laboratório</span></Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="gap-1.5 text-xs hover:bg-secondary">
            <Link to="/aluno/conta"><UserCog className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Minha conta</span></Link>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs hover:bg-secondary"
            onClick={async () => { await signOut(); navigate('/aluno/login', { replace: true }); }}
          >
            <LogOut className="w-3.5 h-3.5" /> Sair
          </Button>
          </div>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 py-6 md:py-10">{children}</main>
      <footer className="pb-6 text-center text-[11px] text-muted-foreground">
        <Link to="/termos" className="hover:text-primary">Termos de Uso</Link> · <Link to="/privacidade" className="hover:text-primary">Privacidade</Link>
      </footer>
    </div>
  );
};

export default StudentShell;
