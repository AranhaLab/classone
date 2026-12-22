import { useEffect, useRef } from 'react';
import { basicSetup } from 'codemirror';
import { Compartment, EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap, placeholder as cmPlaceholder } from '@codemirror/view';
import { oneDark } from '@codemirror/theme-one-dark';
import { PostgreSQL, sql } from '@codemirror/lang-sql';
import { python } from '@codemirror/lang-python';
import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import type { LabLang } from '@/lib/lab';

export interface CodeEditorProps {
  value: string;
  onChange?: (v: string) => void;
  lang: LabLang | 'json';
  readOnly?: boolean;
  /** Ctrl/Cmd + Enter. */
  onRun?: () => void;
  minHeight?: string;
  placeholder?: string;
  label?: string;
}

const language = (lang: CodeEditorProps['lang']) =>
  lang === 'sql' ? sql({ dialect: PostgreSQL, upperCaseKeywords: true }) : lang === 'python' ? python() : lang === 'web' ? html() : javascript();

/** Editor de código (CodeMirror): cores, numeração, autocompletar e Ctrl/Cmd+Enter para rodar. */
const CodeEditor = ({ value, onChange, lang, readOnly, onRun, minHeight = '9rem', placeholder, label }: CodeEditorProps) => {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const cb = useRef({ onChange, onRun });
  cb.current = { onChange, onRun };
  const conf = useRef({ lang: new Compartment(), ro: new Compartment() });

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          Prec.highest(keymap.of([{ key: 'Mod-Enter', run: () => { cb.current.onRun?.(); return true; } }])),
          basicSetup,
          oneDark,
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({ 'aria-label': label ?? 'Código', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
          EditorView.theme({ '&': { fontSize: '14px', borderRadius: '0.6rem', overflow: 'hidden' }, '.cm-content, .cm-gutter': { minHeight }, '.cm-scroller': { maxHeight: '60vh', overflow: 'auto' } }),
          conf.current.lang.of(language(lang)),
          conf.current.ro.of([EditorState.readOnly.of(!!readOnly), EditorView.editable.of(!readOnly)]),
          ...(placeholder ? [cmPlaceholder(placeholder)] : []),
          EditorView.updateListener.of(u => { if (u.docChanged) cb.current.onChange?.(u.state.doc.toString()); }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
    // O editor nasce uma vez; as mudanças entram pelos efeitos abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);
  useEffect(() => { view.current?.dispatch({ effects: conf.current.lang.reconfigure(language(lang)) }); }, [lang]);
  useEffect(() => { view.current?.dispatch({ effects: conf.current.ro.reconfigure([EditorState.readOnly.of(!!readOnly), EditorView.editable.of(!readOnly)]) }); }, [readOnly]);

  return <div ref={host} className="min-w-0 overflow-hidden rounded-[0.6rem] border border-border" />;
};

export default CodeEditor;
