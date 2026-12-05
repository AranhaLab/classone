import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardPaste, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  ParsedQuestion, ParsedStatement, QUESTIONS_PROMPT, STATEMENTS_PROMPT, parseQuestions, parseStatements,
} from '@/lib/bulkImport';

type Props =
  | { kind: 'statements'; open: boolean; onOpenChange: (o: boolean) => void; hasItems: boolean; onImport: (items: ParsedStatement[], replace: boolean) => void }
  | { kind: 'questions'; open: boolean; onOpenChange: (o: boolean) => void; hasItems: boolean; onImport: (items: ParsedQuestion[], replace: boolean) => void };

const EXAMPLE = {
  statements: `1. O SQL é uma linguagem declarativa.
Resposta: Verdadeiro
Justificativa: Descreve o que buscar, não como buscar.

2. O comando DELETE apaga a tabela inteira.
Resposta: Falso
Justificativa: DELETE remove linhas; quem apaga a tabela é o DROP.`,
  questions: `1. Qual comando remove linhas de uma tabela?
A) DROP
B) DELETE
C) ALTER
D) TRUNCATE
Resposta: B

2. NULL é igual a zero.
Resposta: Falso`,
};

/** "Colar texto": cria várias afirmações/perguntas de uma vez a partir de uma lista. */
const BulkImportDialog = (props: Props) => {
  const { kind, open, onOpenChange, hasItems } = props;
  const [text, setText] = useState('');
  const { toast } = useToast();

  const result = useMemo(
    () => (text.trim() ? (kind === 'statements' ? parseStatements(text) : parseQuestions(text)) : { items: [], errors: [] }),
    [text, kind],
  );
  const count = result.items.length;
  const noun = kind === 'statements' ? (count === 1 ? 'afirmação' : 'afirmações') : (count === 1 ? 'pergunta' : 'perguntas');

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(kind === 'statements' ? STATEMENTS_PROMPT : QUESTIONS_PROMPT);
      toast({ title: 'Prompt copiado', description: 'Cole numa IA, troque os [colchetes] e traga a resposta para cá.' });
    } catch {
      toast({ title: 'Não foi possível copiar', variant: 'destructive' });
    }
  };

  const apply = (replace: boolean) => {
    if (kind === 'statements') props.onImport(result.items as ParsedStatement[], replace);
    else props.onImport(result.items as ParsedQuestion[], replace);
    toast({ title: `${count} ${noun} ${replace || !hasItems ? 'criadas' : 'adicionadas'}` });
    setText('');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Colar texto</DialogTitle>
          <DialogDescription>
            {kind === 'statements'
              ? 'Cole a lista com a afirmação, a resposta (Verdadeiro ou Falso) e a justificativa. Tudo é cadastrado de uma vez.'
              : 'Cole a lista com o enunciado, as alternativas (A, B, C...) e a resposta. Sem alternativas, vira verdadeiro ou falso.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" className="gap-1" onClick={copyPrompt}>
            <Copy className="w-3 h-3" /> Copiar prompt para IA
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setText(EXAMPLE[kind])}>
            Ver exemplo
          </Button>
        </div>

        <Textarea
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={EXAMPLE[kind]}
          className="min-h-[260px] font-mono text-xs bg-background"
          autoFocus
        />

        {text.trim() && (
          <div className="space-y-2 text-sm">
            <p className={`flex items-center gap-2 ${count ? 'text-success' : 'text-muted-foreground'}`}>
              <CheckCircle2 className="w-4 h-4" /> {count} {noun} reconhecida{count === 1 ? '' : 's'}
            </p>
            {result.errors.length > 0 && (
              <ul className="space-y-1 text-xs text-danger">
                {result.errors.slice(0, 8).map(e => (
                  <li key={e} className="flex gap-2"><AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" /> {e}</li>
                ))}
                {result.errors.length > 8 && <li>… e mais {result.errors.length - 8}.</li>}
              </ul>
            )}
            {count > 0 && (
              <ol className="max-h-48 overflow-y-auto rounded-lg border border-border p-3 space-y-1 text-xs list-decimal list-inside">
                {kind === 'statements'
                  ? (result.items as ParsedStatement[]).map((s, i) => (
                    <li key={i}>
                      <span className={s.isTrue ? 'text-success font-semibold' : 'text-danger font-semibold'}>{s.isTrue ? 'V' : 'F'}</span>{' '}
                      {s.text}
                    </li>
                  ))
                  : (result.items as ParsedQuestion[]).map((q, i) => (
                    <li key={i}>
                      {q.prompt} <span className="text-muted-foreground">→ {q.options[q.correct_index]}</span>
                    </li>
                  ))}
              </ol>
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          {hasItems && (
            <Button type="button" variant="outline" disabled={!count} onClick={() => apply(true)}>
              Substituir as atuais
            </Button>
          )}
          <Button type="button" disabled={!count} onClick={() => apply(false)} className="gap-1">
            <ClipboardPaste className="w-4 h-4" /> {hasItems ? 'Adicionar' : 'Criar'} {count || ''} {noun}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default BulkImportDialog;
