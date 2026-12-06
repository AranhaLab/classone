import { ReactNode, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, Building2, ClipboardList, GraduationCap, LogOut, QrCode, Settings, Trophy, UserCog, Users } from 'lucide-react';
import QrFullscreen from '@/components/QrFullscreen';
import { studentAccessUrl } from '@/lib/studentAuth';
import { Button } from '@/components/ui/button';
import ClassOneLogo from '@/components/ClassOneLogo';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

const NAV = [
  { to: '/turmas', label: 'Turmas', icon: Users },
  { to: '/gamificacao', label: 'Gamificação', icon: Trophy },
  { to: '/atividades', label: 'Atividades', icon: ClipboardList },
  { to: '/notas', label: 'Notas', icon: GraduationCap },
  { to: '/alunos', label: 'Alunos', icon: UserCog },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
];

interface Props {
  title?: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}

const TeacherLayout = ({ title, subtitle, actions, children }: Props) => {
  const navigate = useNavigate();
  const { user, tenant, tenants, signOut, clearTenant } = useAuth();
  const [accessQr, setAccessQr] = useState(false);
  const firstName = (user?.full_name || '').split(' ')[0];

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap',
      isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
    );

  return (
    <div className="min-h-screen bg-background bg-grid-pattern lg:flex">
      {/* Menu lateral (desktop) */}
      <aside className="hidden lg:flex lg:w-64 shrink-0 flex-col surface-dark border-r border-border sticky top-0 h-screen p-4">
        <div className="px-2 py-3 mb-6">
          <ClassOneLogo size="sm" inverted />
          <p className="mt-4 text-sm">
            Olá, <span className="font-semibold text-primary">professor(a) {firstName}</span>!
          </p>
          {tenant?.name && <p className="text-[11px] text-muted-foreground truncate">{tenant.name}</p>}
        </div>
        <nav className="flex flex-col gap-1">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={linkClass}>
              <Icon className="w-4 h-4" /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-3">
          <Button variant="outline" className="w-full gap-2 bg-transparent text-xs hover:bg-secondary" onClick={() => setAccessQr(true)}>
            <QrCode className="w-4 h-4 text-primary" /> QR de acesso do aluno
          </Button>
          <div className="rounded-lg bg-secondary/60 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Building2 className="w-4 h-4 text-primary shrink-0" />
              <span className="truncate">{tenant?.name}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground truncate">{user?.email ?? user?.ra}</p>
          </div>
          <div className="flex gap-1">
            {tenants.length > 1 && (
              <Button variant="ghost" size="sm" className="flex-1 gap-1.5 text-xs hover:bg-secondary" onClick={() => { clearTenant(); navigate('/login'); }}>
                <ArrowLeftRight className="w-3.5 h-3.5" /> Trocar
              </Button>
            )}
            <Button variant="ghost" size="sm" className="flex-1 gap-1.5 text-xs hover:bg-secondary" onClick={handleSignOut}>
              <LogOut className="w-3.5 h-3.5" /> Sair
            </Button>
          </div>
        </div>
      </aside>

      {/* Barra superior (mobile) */}
      <header className="lg:hidden sticky top-0 z-30 surface-dark border-b border-border shadow-md">
        <div className="flex items-center justify-between px-4 py-3">
          <ClassOneLogo size="sm" inverted />
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" className="gap-1.5 text-xs hover:bg-secondary" onClick={() => setAccessQr(true)} aria-label="QR de acesso do aluno">
              <QrCode className="w-4 h-4 text-primary" /> Aluno
            </Button>
            <Button variant="ghost" size="sm" className="gap-1.5 text-xs hover:bg-secondary" onClick={handleSignOut}>
              <LogOut className="w-3.5 h-3.5" /> Sair
            </Button>
          </div>
        </div>
        <p className="px-4 pb-2 text-xs">Olá, <span className="font-semibold text-primary">professor(a) {firstName}</span>!</p>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={linkClass}>
              <Icon className="w-4 h-4" /> {label}
            </NavLink>
          ))}
        </nav>
      </header>

      {accessQr && (
        <QrFullscreen
          url={studentAccessUrl()}
          title="Acesso do aluno"
          subtitle="Escaneie para entrar ou criar sua conta com o RA"
          onClose={() => setAccessQr(false)}
        />
      )}

      <main className="flex-1 min-w-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-10">
          {(title || actions) && (
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <div className="min-w-0">
                {title && <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{title}</h1>}
                {subtitle && <div className="mt-1 text-sm text-muted-foreground">{subtitle}</div>}
              </div>
              {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
            </div>
          )}
          {children}
        </div>
      </main>
    </div>
  );
};

export default TeacherLayout;
