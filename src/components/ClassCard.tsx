import { Link } from 'react-router-dom';
import { ChevronRight, Pencil, QrCode } from 'lucide-react';
import type { ClassRoom } from '@/lib/classService';
import { AREA_LABEL, CATEGORY_LABEL } from '@/lib/institution';
import { periodSummary } from '@/lib/periods';

/** Card de uma turma, com atalho para editar. */
const ClassCard = ({ classRoom: c, showTeacher, onEdit }: { classRoom: ClassRoom; showTeacher?: boolean; onEdit?: () => void }) => (
    <Link
      to={`/turmas/${c.id}`}
      className="group rounded-xl border border-border bg-card p-5 transition-transform hover:-translate-y-0.5 hover:shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display font-semibold text-lg truncate">{c.name}</p>
          <p className="text-sm text-muted-foreground truncate">{c.subject || 'Sem disciplina'} · {c.school_year} · {periodSummary(c)}</p>
          {(c.area || c.category) && <p className="mt-0.5 truncate text-xs text-muted-foreground">{[c.category && CATEGORY_LABEL[c.category], c.area && AREA_LABEL[c.area]].filter(Boolean).join(' · ')}</p>}
          {showTeacher && <p className="mt-0.5 truncate text-xs font-medium text-primary">{c.teacher_name ? `Prof. ${c.teacher_name}` : 'Sem professor'}</p>}
        </div>
        {onEdit && (<button
          type="button"
          aria-label={`Editar ${c.name}`}
          title="Editar, arquivar ou excluir"
          onClick={e => { e.preventDefault(); e.stopPropagation(); onEdit(); }}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-primary"
        >
          <Pencil className="h-4 w-4" />
        </button>)}
        <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary shrink-0 mt-1.5" />
      </div>
      <div className="mt-5 flex items-center gap-2 text-xs text-muted-foreground">
        <QrCode className="w-3.5 h-3.5 text-primary" />
        Código <span className="font-mono font-semibold tracking-widest text-foreground">{c.join_code}</span>
      </div>
    </Link>
);

export default ClassCard;
