import { cn } from '@/lib/utils';

interface MarkProps {
  className?: string;
}

/** Símbolo da Class One: um "C" que abraça o "1". */
export const ClassOneMark = ({ className }: MarkProps) => (
  <svg
    viewBox="0 0 64 64"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label="Class One"
    className={className}
  >
    <rect width="64" height="64" rx="16" fill="#ea9216" />
    <path
      d="M45.4 18.6 A19 19 0 1 0 45.4 45.4"
      fill="none"
      stroke="#313841"
      strokeWidth="7"
      strokeLinecap="round"
    />
    <path
      d="M27 26.5 L33.5 22 L33.5 42"
      fill="none"
      stroke="#313841"
      strokeWidth="5.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="46" cy="32" r="3.5" fill="#eeeeee" />
  </svg>
);

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  /** Texto claro, para usar sobre fundo escuro. */
  inverted?: boolean;
}

const sizes = {
  sm: { mark: 'w-8 h-8', text: 'text-lg', tagline: 'text-[10px]' },
  md: { mark: 'w-11 h-11', text: 'text-2xl', tagline: 'text-xs' },
  lg: { mark: 'w-16 h-16', text: 'text-4xl', tagline: 'text-sm' },
};

const ClassOneLogo = ({ className, size = 'md', showTagline = false, inverted = false }: LogoProps) => {
  const s = sizes[size];
  return (
    <div className={cn('inline-flex items-center gap-3', className)}>
      <ClassOneMark className={cn(s.mark, 'shrink-0', inverted ? 'drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]' : 'drop-shadow-[0_6px_14px_rgba(234,146,22,0.3)]')} />
      <div className="text-left leading-none">
        <span className={cn('font-display font-extrabold tracking-tight', inverted ? 'text-[#eeeeee]' : 'text-[#313841]', s.text)}>
          Class<span className="text-primary">One</span>
        </span>
        {showTagline && (
          <p className={cn('mt-1 tracking-wide', inverted ? 'text-[#eeeeee]/70' : 'text-muted-foreground', s.tagline)}>
            Gamificação em sala de aula
          </p>
        )}
      </div>
    </div>
  );
};

export default ClassOneLogo;
