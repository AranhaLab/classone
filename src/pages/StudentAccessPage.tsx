import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ScanLine } from 'lucide-react';
import ClassOneLogo from '@/components/ClassOneLogo';
import StudentAuthForm, { StudentAuthMode } from '@/components/StudentAuthForm';
import { FullScreenLoader } from '@/components/ProtectedRoute';
import { useAuth } from '@/context/AuthContext';

interface Props {
  mode: StudentAuthMode;
}

/**
 * Login e cadastro do aluno (RA + senha). É a tela que o QR Code de acesso abre.
 * O professor tem a própria tela em /login, sem cadastro.
 */
const StudentAccessPage = ({ mode }: Props) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, role, loading } = useAuth();
  const from = (location.state as { from?: string } | null)?.from;
  const target = from?.startsWith('/aluno') ? from : '/aluno';

  useEffect(() => {
    if (!session || loading) return;
    if (role === 'student') navigate(target, { replace: true });
    else if (role === 'teacher') navigate('/turmas', { replace: true });
  }, [session, role, loading, target, navigate]);

  if (session && loading) return <FullScreenLoader />;

  return (
    <div className="min-h-screen bg-background bg-grid-pattern flex flex-col items-center justify-center px-5 py-10">
      <ClassOneLogo size="lg" showTagline className="mb-2" />
      <p className="mb-8 font-display text-sm font-semibold text-primary">Área do aluno</p>
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-7 shadow-xl shadow-[#313841]/10">
        {/* key: trocar entre /aluno/login e /cadastro reinicia o formulário no modo certo */}
        <StudentAuthForm key={mode} initialMode={mode} onAuthenticated={() => navigate(target, { replace: true })} />
      </div>
      <Link to="/entrar" className="mt-6 flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
        <ScanLine className="w-4 h-4" /> Tenho o código da turma
      </Link>
      <Link to="/login" className="mt-3 text-xs text-muted-foreground hover:text-primary">
        Sou professor
      </Link>
    </div>
  );
};

export default StudentAccessPage;
