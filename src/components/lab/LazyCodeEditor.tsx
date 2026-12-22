import { Suspense, lazy } from 'react';
import type { CodeEditorProps } from './CodeEditor';

const Editor = lazy(() => import('./CodeEditor'));

/** O editor só é baixado nas telas que têm código. */
const LazyCodeEditor = (props: CodeEditorProps) => (
  <Suspense fallback={<div className="rounded-[0.6rem] border border-border bg-[#282c34] p-3 font-mono text-xs text-white/60" style={{ minHeight: props.minHeight ?? '9rem' }}>Carregando editor…</div>}>
    <Editor {...props} />
  </Suspense>
);

export default LazyCodeEditor;
