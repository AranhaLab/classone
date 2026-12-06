import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import ClassOneLogo from '@/components/ClassOneLogo';
import { PrivacyContent, TermsContent } from '@/components/LegalContent';

/** Páginas públicas de Termos de Uso e Política de Privacidade. */
const LegalPage = ({ kind }: { kind: 'terms' | 'privacy' }) => {
  const terms = kind === 'terms';
  return (
    <div className="min-h-screen bg-background">
      <header className="surface-dark border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link to="/"><ClassOneLogo size="sm" inverted /></Link>
          <button type="button" onClick={() => history.length > 1 ? history.back() : (location.href = '/')} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> Voltar
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="mb-1 flex items-center gap-2 text-2xl font-bold">
          {terms ? <FileText className="h-6 w-6 text-primary" /> : <ShieldCheck className="h-6 w-6 text-primary" />}
          {terms ? 'Termos de Uso' : 'Política de Privacidade'}
        </h1>
        <nav className="mb-6 flex gap-4 text-sm">
          <Link to="/termos" className={terms ? 'font-semibold text-primary' : 'text-muted-foreground hover:text-primary'}>Termos de Uso</Link>
          <Link to="/privacidade" className={!terms ? 'font-semibold text-primary' : 'text-muted-foreground hover:text-primary'}>Política de Privacidade</Link>
        </nav>
        {terms ? <TermsContent /> : <PrivacyContent />}
      </main>
    </div>
  );
};

export default LegalPage;
