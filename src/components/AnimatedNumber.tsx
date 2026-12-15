import { useEffect, useRef } from 'react';
import { animate, useInView, useReducedMotion } from 'framer-motion';

interface Props {
  value: number | null | undefined;
  /** Formata o número exibido (padrão: inteiro). */
  format?: (n: number) => string;
  /** Texto quando não há valor. */
  empty?: string;
  className?: string;
}

/**
 * Número que sobe até o valor quando entra na tela (uma vez) e depois anima do valor
 * antigo para o novo. Com "reduzir movimento" ligado, mostra o valor direto.
 */
const AnimatedNumber = ({ value, format = n => String(Math.round(n)), empty = '—', className }: Props) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const shown = useRef<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (value === null || value === undefined) { el.textContent = empty; shown.current = null; return; }
    if (reduce) { el.textContent = format(value); shown.current = value; return; }
    if (!inView) return;
    const from = shown.current ?? 0;
    if (from === value) { el.textContent = format(value); return; }
    const controls = animate(from, value, {
      duration: 0.8,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: v => { el.textContent = format(v); shown.current = v; },
      onComplete: () => { shown.current = value; },
    });
    return () => controls.stop();
  }, [value, inView, reduce, format, empty]);

  return <span ref={ref} className={className}>{value === null || value === undefined ? empty : reduce ? format(value) : format(0)}</span>;
};

export default AnimatedNumber;
