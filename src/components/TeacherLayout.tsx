import { ReactNode, useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, Building2, CalendarClock, Globe, ChevronRight, ChevronsLeft, ClipboardList, Ellipsis, FlaskConical, GraduationCap, Library, LogOut, QrCode, Settings, Trophy, UserCog, Users } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import QrFullscreen from '@/components/QrFullscreen';
import { studentAccessUrl } from '@/lib/studentAuth';
import { Button } from '@/components/ui/button';
import ClassOneLogo, { ClassOneMark } from '@/components/ClassOneLogo';
import { useAuth } from '@/context/AuthContext';
import InviteBanner from '@/components/InviteBanner';
import { cn } from '@/lib/utils';
import { ROLE_LABEL, StaffRole, isInstitutionView, termsFor } from '@/lib/institution';

// `mobile: false`: no celular fica no botão "Mais" da barra inferior.
type NavItem = { to: string; label: string; short?: string; icon: typeof Users; mobile: boolean };
const NAV: NavItem[] = [
  { to: '/turmas', label: 'Turmas', icon: Users, mobile: true },
  { to: '/gamificacao', label: 'Gamificação', short: 'Jogos', icon: Trophy, mobile: true },
  { to: '/atividades', label: 'Atividades', icon: ClipboardList, mobile: true },
  { to: '/notas', label: 'Notas', icon: GraduationCap, mobile: true },
  { to: '/laboratorio', label: 'Laboratório', icon: FlaskConical, mobile: false },
  { to: '/alunos', label: 'Alunos', icon: UserCog, mobile: false },
  { to: '/configuracoes', label: 'Configurações', icon: Settings, mobile: false },
];
const INSTITUTION_NAV: NavItem = { to: '/instituicao', label: 'Instituição', icon: Building2, mobile: false };
const AGENDA_NAV: NavItem = { to: '/agenda', label: 'Meu quadro', icon: CalendarClock, mobile: false };
const PLATFORM_NAV: NavItem = { to: '/plataforma', label: 'Plataforma', icon: Globe, mobile: false };

const bottomItem = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-[1.35rem] text-[11px] font-medium text-white/70 transition-colors hover:text-white';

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
  const [moreOpen, setMoreOpen] = useState(false);
  // Menu conforme o cargo: gestão vê Instituição; quem está numa instituição vê a agenda; gestor da plataforma vê Plataforma.
  // Para a gestão, "Turmas" vira "Cursos" (ou "Séries"): as turmas ficam dentro.
  const institution = isInstitutionView(tenant);
  const { pathname } = useLocation();
  const inClasses = institution && pathname.startsWith('/turmas/');
  const nav = [
    ...(institution ? [INSTITUTION_NAV, { ...NAV[0], to: '/cursos', label: termsFor(tenant?.kind).segments, icon: Library }, ...NAV.slice(1)] : NAV),
    ...(tenant && tenant.kind !== 'independente' ? [AGENDA_NAV] : []),
    ...(user?.platform_admin ? [PLATFORM_NAV] : []),
  ];
  const [mini, setMini] = useState(() => localStorage.getItem('classone.menuMini') === '1');
  useEffect(() => { localStorage.setItem('classone.menuMini', mini ? '1' : '0'); }, [mini]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex min-h-11 items-center gap-3 px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap',
      isActive ? 'aba-ativa rounded-l-2xl rounded-r-none font-semibold [&>svg]:text-primary' : 'rounded-xl text-muted-foreground hover:bg-secondary hover:text-foreground',
    );

  return (
    <div className="min-h-screen bg-background bg-grid-pattern lg:flex">
      {/* Menu lateral flutuante (desktop), recolhível */}
      <aside
        className={cn(
          'hidden lg:flex shrink-0 flex-col surface-dark sticky top-0 h-screen self-start overflow-y-auto overflow-x-hidden transition-all',
          mini ? 'w-[76px] items-center py-4 pl-3 pr-0' : 'w-64 py-4 pl-4 pr-0',
        )}
      >
        <div className={cn('mb-2', mini ? 'flex justify-center pr-3' : 'px-2 pt-1 pr-6')}>
          {mini ? <ClassOneMark className="h-10 w-10" /> : <ClassOneLogo size="sm" inverted />}
          {!mini && (
            <div className="mt-4 rounded-2xl bg-[#3a4750] p-3">
              <p className="text-sm">Olá, <span className="font-semibold text-primary">{!tenant?.role || tenant.role === 'member' ? `professor(a) ${firstName}` : firstName}</span>!</p>
              {tenant?.role && tenant.role !== 'member' && tenant.kind !== 'independente' && <p className="text-[11px] font-medium text-primary/80">{ROLE_LABEL[tenant.role as StaffRole] || tenant.role}</p>}
              {tenant?.name && <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground truncate"><Building2 className="h-3 w-3 shrink-0" /> {tenant.name}</p>}
            </div>
          )}
        </div>
        <nav className={cn('flex flex-col gap-1 py-5', mini && 'self-stretch pl-0')} aria-label="Principal">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} title={mini ? label : undefined} className={args => cn(linkClass({ isActive: args.isActive || (inClasses && to === '/cursos') }), mini && 'justify-center pl-0 pr-3')}>
              <Icon className="w-5 h-5 shrink-0" /> {!mini && label}
            </NavLink>
          ))}
        </nav>
        <div className={cn('mt-auto space-y-2', mini ? 'flex flex-col items-center pr-3' : 'pr-4')}>
          <Button variant="outline" title="QR de acesso do aluno" className={cn('gap-2 rounded-xl bg-transparent text-xs hover:bg-secondary', mini ? 'h-11 w-11 p-0' : 'w-full')} onClick={() => setAccessQr(true)}>
            <QrCode className="w-4 h-4 text-primary" /> {!mini && 'QR de acesso do aluno'}
          </Button>
          {!mini && (
            <div className="flex items-center gap-3 rounded-2xl bg-[#3a4750] p-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary font-bold text-[#313841]">{firstName.charAt(0) || 'P'}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{user?.full_name}</span>
                <span className="block truncate text-[11px] text-muted-foreground">{user?.email}</span>
              </span>
            </div>
          )}
          <div className={cn('flex gap-1', mini && 'flex-col')}>
            {tenants.length > 1 && (
              <Button variant="ghost" size="sm" title="Trocar instituição" className="flex-1 gap-1.5 rounded-xl text-xs hover:bg-secondary" onClick={() => { clearTenant(); navigate('/login'); }}>
                <ArrowLeftRight className="w-3.5 h-3.5" /> {!mini && 'Trocar'}
              </Button>
            )}
            <Button variant="ghost" size="sm" title="Sair" className="flex-1 gap-1.5 rounded-xl text-xs hover:bg-secondary" onClick={handleSignOut}>
              <LogOut className="w-3.5 h-3.5" /> {!mini && 'Sair'}
            </Button>
          </div>
          <button
            type="button"
            onClick={() => setMini(v => !v)}
            className={cn('flex min-h-9 items-center gap-2 rounded-xl text-xs text-muted-foreground hover:bg-secondary hover:text-foreground', mini ? 'w-11 justify-center' : 'w-full px-3')}
            aria-label={mini ? 'Expandir menu' : 'Recolher menu'}
          >
            <ChevronsLeft className={cn('h-4 w-4 transition-transform', mini && 'rotate-180')} /> {!mini && 'Recolher'}
          </button>
        </div>
      </aside>

      {/* Topo (mobile): logo e saudação */}
      <header className="lg:hidden px-4 pt-4">
        <div className="surface-dark flex items-center justify-between rounded-2xl border border-border px-4 py-3 shadow-md">
          <ClassOneLogo size="sm" inverted />
          <p className="text-xs">Olá, <span className="font-semibold text-primary">{firstName}</span>!</p>
        </div>
      </header>

      {/* Barra inferior flutuante (mobile) */}
      <nav aria-label="Principal" className="lg:hidden fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 rounded-[1.75rem] border border-white/10 bg-[#313841] p-1.5 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.55)]">
        <div className="mx-auto flex max-w-md gap-1">
          {nav.filter(n => n.mobile).map(({ to, label, icon: Icon, ...n }) => (
            <NavLink key={to} to={to} className={({ isActive }) => cn(bottomItem, (isActive || (inClasses && to === '/cursos')) && '!bg-primary !text-[#313841]')}>
              <Icon className="h-5 w-5" /> {n.short ?? label}
            </NavLink>
          ))}
          <button type="button" onClick={() => setMoreOpen(true)} aria-expanded={moreOpen} className={cn(bottomItem, moreOpen && '!bg-primary !text-[#313841]')}>
            <Ellipsis className="h-5 w-5" /> Mais
          </button>
        </div>
      </nav>
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl bg-background pb-[max(1.5rem,env(safe-area-inset-bottom))] text-foreground">
          <SheetHeader><SheetTitle>Mais opções</SheetTitle></SheetHeader>
          <ul className="mt-4 space-y-2">
            {nav.filter(n => !n.mobile).map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} onClick={() => setMoreOpen(false)} className="flex min-h-14 items-center gap-3 rounded-2xl border border-border px-4 font-medium hover:bg-secondary">
                  <Icon className="h-5 w-5 text-primary" /> <span className="flex-1">{label}</span> <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </NavLink>
              </li>
            ))}
            <li>
              <button type="button" onClick={() => { setMoreOpen(false); setAccessQr(true); }} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-border px-4 font-medium hover:bg-secondary">
                <QrCode className="h-5 w-5 text-primary" /> <span className="flex-1 text-left">QR de acesso do aluno</span>
              </button>
            </li>
            <li>
              <button type="button" onClick={handleSignOut} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-border px-4 font-medium hover:bg-secondary">
                <LogOut className="h-5 w-5 text-primary" /> <span className="flex-1 text-left">Sair</span>
              </button>
            </li>
          </ul>
        </SheetContent>
      </Sheet>

      {accessQr && (
        <QrFullscreen
          url={studentAccessUrl()}
          title="Acesso do aluno"
          subtitle="Escaneie para entrar ou criar sua conta com o RA"
          onClose={() => setAccessQr(false)}
        />
      )}

      <main className="flex-1 min-w-0 pb-28 lg:pb-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-10">
          {(title || actions) && (
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <div className="min-w-0">
                {title && <h1 className="text-2xl md:text-3xl font-bold tracking-tight"><span className="mr-2 inline-block h-6 w-1.5 rounded-full bg-primary align-[-2px]" />{title}</h1>}
                {subtitle && <div className="mt-1 text-sm text-muted-foreground">{subtitle}</div>}
              </div>
              {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
            </div>
          )}
          <InviteBanner />
          {children}
        </div>
      </main>
    </div>
  );
};

export default TeacherLayout;
