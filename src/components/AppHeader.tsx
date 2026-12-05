import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import ClassOneLogo from '@/components/ClassOneLogo';
import { cn } from '@/lib/utils';

interface Props {
  /** Para onde a logo leva. */
  homeTo?: string;
  /** Conteúdo à esquerda da logo (ex.: botão Voltar). */
  leading?: ReactNode;
  /** Ações à direita. */
  children?: ReactNode;
  /** Largura máxima do conteúdo, igual à da página. */
  maxWidth?: string;
}

/** Barra superior chumbo com a logo invertida (texto claro). */
const AppHeader = ({ homeTo = '/turmas', leading, children, maxWidth = 'max-w-3xl' }: Props) => (
  <header className="surface-dark sticky top-0 z-30 border-b border-border shadow-md">
    <div className={cn('mx-auto flex items-center justify-between gap-3 px-4 py-3', maxWidth)}>
      <div className="flex min-w-0 items-center gap-2">
        {leading}
        <Link to={homeTo} aria-label="Início">
          <ClassOneLogo size="sm" inverted />
        </Link>
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  </header>
);

export default AppHeader;
