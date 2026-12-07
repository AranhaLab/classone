/**
 * Lê uma lista colada (geralmente gerada por IA) e transforma em afirmações
 * do quiz ou perguntas da atividade. O formato é tolerante:
 *
 *   1. O SQL é uma linguagem declarativa.
 *   Resposta: Verdadeiro
 *   Justificativa: Descreve o que buscar, não como.
 *
 *   2. Qual comando remove linhas?
 *   A) DROP
 *   B) DELETE
 *   Resposta: B
 */

export interface ParsedStatement {
  text: string;
  isTrue: boolean;
  justification: string;
}

export interface ParsedQuestion {
  prompt: string;
  options: string[];
  correct_index: number;
  points: number;
  justification: string;
}

export interface ParseResult<T> {
  items: T[];
  /** Problemas por bloco (número do item na lista colada). */
  errors: string[];
}

const ANSWER_RE = /^\s*(?:\*\*)?(resposta(?:\s+correta)?|gabarito|answer|r)(?:\*\*)?\s*[:=\-–]\s*(.*)$/i;
const JUSTIFY_RE = /^\s*(?:\*\*)?(justificativa|justificação|explicação|explicacao|porque|motivo|comentário|comentario)(?:\*\*)?\s*[:=\-–]\s*(.*)$/i;
const POINTS_RE = /^\s*(?:\*\*)?(pontos|pontuação|pontuacao|valor|peso)(?:\*\*)?\s*[:=\-–]\s*(\d+(?:[.,]\d+)?)/i;
const OPTION_RE = /^\s*\(?([A-Ha-h])[).:\-–]\s+(.*)$/;
const NUMBER_RE = /^\s*(?:#{1,6}\s*)?(?:\*\*)?(?:quest[aã]o|afirma[cç][aã]o|pergunta|item)?\s*(\d{1,3})\s*[.)\-–:](?:\s+|\*\*\s*)(?:\*\*)?\s*/i;
const TF_MARK_RE = /\s*[([]\s*(V|F|verdadeiro|falso)\s*[)\]]\s*$/i;
const TF_MARK_START_RE = /^\s*[([]\s*(V|F|verdadeiro|falso)\s*[)\]]\s*/i;

/** "Verdadeiro", "V", "certo", "true"... → true; "Falso", "F"... → false. */
export function parseTruth(value: string): boolean | null {
  const v = value.trim().toLowerCase().replace(/[*_.!]/g, '').trim();
  if (/^(v|verdadeiro|verdadeira|true|certo|correto|correta|sim)\b/.test(v)) return true;
  if (/^(f|falso|falsa|false|errado|errada|incorreto|incorreta|não|nao)\b/.test(v)) return false;
  return null;
}

const clean = (s: string) => s.replace(/\*\*/g, '').replace(/\s+$/g, '');

/** Separa o texto em blocos: por numeração ("1.", "2)") ou, sem numeração, por linha em branco. */
function splitBlocks(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const numbered = lines.filter(l => NUMBER_RE.test(l) && !OPTION_RE.test(l)).length >= 1;
  const blocks: string[][] = [];
  let current: string[] = [];
  const push = () => {
    if (current.some(l => l.trim())) blocks.push(current);
    current = [];
  };
  for (const raw of lines) {
    const line = raw.replace(/\t/g, '    ');
    if (numbered) {
      if (NUMBER_RE.test(line) && !OPTION_RE.test(line) && !ANSWER_RE.test(line)) {
        push();
        current.push(line.replace(NUMBER_RE, ''));
        continue;
      }
      current.push(line);
    } else if (!line.trim()) {
      push();
    } else {
      current.push(line);
    }
  }
  push();
  return blocks;
}

/** Lê os campos comuns de um bloco: enunciado, alternativas, resposta, justificativa e pontos. */
function readBlock(block: string[]) {
  const body: string[] = [];
  const options: string[] = [];
  let answer: string | null = null;
  let justification: string[] = [];
  let points: number | null = null;
  let section: 'body' | 'options' | 'justification' = 'body';
  let markedOption = -1;

  for (const raw of block) {
    const line = clean(raw);
    if (!line.trim()) {
      if (section === 'body' && body.length) body.push('');
      continue;
    }
    const a = line.match(ANSWER_RE);
    if (a) {
      // "Resposta: Falso. Justificativa curta" na mesma linha
      const rest = a[2].trim();
      const truth = rest.match(/^(verdadeir[oa]|fals[oa]|[vf])\b\s*[.,;:\-–—]?\s*(.*)$/i);
      if (truth) {
        answer = truth[1];
        if (truth[2]) justification.push(truth[2]);
      } else {
        answer = rest;
      }
      section = 'justification';
      continue;
    }
    const j = line.match(JUSTIFY_RE);
    if (j) {
      justification = j[2] ? [j[2]] : [];
      section = 'justification';
      continue;
    }
    const p = line.match(POINTS_RE);
    if (p) {
      points = Number(p[2].replace(',', '.'));
      continue;
    }
    const o = section !== 'justification' ? line.match(OPTION_RE) : null;
    if (o) {
      let opt = o[2].trim();
      if (/\s*[*✓✔]\s*$/.test(opt) || /^[*✓✔]\s*/.test(opt) || /\(correta\)\s*$/i.test(opt)) {
        markedOption = options.length;
        opt = opt.replace(/\s*[*✓✔]\s*$/, '').replace(/^[*✓✔]\s*/, '').replace(/\s*\(correta\)\s*$/i, '');
      }
      options.push(opt);
      section = 'options';
      continue;
    }
    if (section === 'justification') justification.push(line.trim());
    else if (section === 'body') body.push(line);
    else if (options.length) options[options.length - 1] += ` ${line.trim()}`;
  }

  while (body.length && !body[body.length - 1].trim()) body.pop();
  return {
    body: body.join('\n').trim(),
    options,
    answer,
    markedOption,
    justification: justification.join(' ').trim(),
    points,
  };
}

/** Afirmações do quiz (verdadeiro ou falso). */
export function parseStatements(text: string): ParseResult<ParsedStatement> {
  const items: ParsedStatement[] = [];
  const errors: string[] = [];
  splitBlocks(text).forEach((block, i) => {
    const b = readBlock(block);
    let body = b.body;
    let truth = b.answer !== null ? parseTruth(b.answer) : null;
    // Marcação "(V)" / "(F)" no começo ou no fim do enunciado
    const end = body.match(TF_MARK_RE) || body.match(TF_MARK_START_RE);
    if (end) {
      if (truth === null) truth = parseTruth(end[1]);
      body = body.replace(TF_MARK_RE, '').replace(TF_MARK_START_RE, '').trim();
    }
    if (!body) {
      errors.push(`Item ${i + 1}: sem afirmação.`);
      return;
    }
    if (truth === null) {
      errors.push(`Item ${i + 1}: resposta não encontrada (use "Resposta: Verdadeiro" ou "Falso").`);
      return;
    }
    items.push({ text: body, isTrue: truth, justification: b.justification });
  });
  return { items, errors };
}

/** Perguntas da atividade: múltipla escolha (A, B, C...) ou verdadeiro/falso. */
export function parseQuestions(text: string): ParseResult<ParsedQuestion> {
  const items: ParsedQuestion[] = [];
  const errors: string[] = [];
  splitBlocks(text).forEach((block, i) => {
    const b = readBlock(block);
    const label = `Pergunta ${i + 1}`;
    if (!b.body) {
      errors.push(`${label}: sem enunciado.`);
      return;
    }
    const points = b.points && b.points > 0 ? b.points : 1;

    if (b.options.length >= 2) {
      let correct = b.markedOption;
      if (b.answer !== null) {
        const letter = b.answer.trim().match(/^\(?([A-Ha-h])\b/);
        if (letter) correct = letter[1].toUpperCase().charCodeAt(0) - 65;
        else {
          const byText = b.options.findIndex(o => o.toLowerCase() === b.answer!.trim().toLowerCase());
          if (byText >= 0) correct = byText;
        }
      }
      if (correct < 0 || correct >= b.options.length) {
        errors.push(`${label}: resposta não encontrada (use "Resposta: B").`);
        return;
      }
      if (b.options.length > 6) {
        errors.push(`${label}: no máximo 6 alternativas.`);
        return;
      }
      items.push({ prompt: b.body, options: b.options, correct_index: correct, points, justification: b.justification });
      return;
    }

    // Sem alternativas: verdadeiro ou falso
    let body = b.body;
    let truth = b.answer !== null ? parseTruth(b.answer) : null;
    const mark = body.match(TF_MARK_RE) || body.match(TF_MARK_START_RE);
    if (mark) {
      if (truth === null) truth = parseTruth(mark[1]);
      body = body.replace(TF_MARK_RE, '').replace(TF_MARK_START_RE, '').trim();
    }
    if (truth === null) {
      errors.push(`${label}: sem alternativas (A, B, C...) e sem resposta Verdadeiro/Falso.`);
      return;
    }
    items.push({ prompt: body, options: ['Verdadeiro', 'Falso'], correct_index: truth ? 0 : 1, points, justification: b.justification });
  });
  return { items, errors };
}

/** Prompt pronto para pedir a lista a uma IA já no formato que o leitor entende. */
export const STATEMENTS_PROMPT = `Crie [QUANTIDADE] afirmações de verdadeiro ou falso sobre [TEMA] para alunos de [NÍVEL].
Misture afirmações verdadeiras e falsas. Você pode usar afirmações diretas ou pequenos casos práticos, como achar melhor para o assunto.

Regras de clareza (obrigatórias):
- O aluno precisa saber exatamente o que está julgando. Cada item tem UMA única afirmação para avaliar como verdadeira ou falsa.
- Se usar um caso ou contexto, escreva primeiro o contexto e depois a afirmação explícita, ligada por "Sendo assim,", "Portanto," ou "Nesse caso,".
  Ruim: "Uma empresa de delivery coleta nome, endereço e telefone dos clientes para realizar as entregas. Esses dados são considerados dados pessoais."
  Bom: "Uma empresa de delivery coleta nome, endereço e telefone dos clientes para realizar as entregas. Sendo assim, podemos afirmar que esses dados são considerados dados pessoais."
- Não misture duas ideias com "e"/"mas" quando uma for verdadeira e a outra falsa. Evite dupla negação e termos vagos ("às vezes", "geralmente") que deixem a resposta discutível.
- A afirmação falsa deve ser falsa por um motivo claro, que a justificativa explica.
- Escreva cada afirmação em um único parágrafo (sem quebrar linha).

Responda somente com a lista, exatamente neste formato, sem texto antes ou depois:

1. Contexto, se houver. Sendo assim, afirmação clara a ser julgada.
Resposta: Verdadeiro
Justificativa: explicação curta de por que é verdadeira ou falsa.

2. Afirmação clara a ser julgada.
Resposta: Falso
Justificativa: explicação curta.`;

export const QUESTIONS_PROMPT = `Crie [QUANTIDADE] questões sobre [TEMA] para alunos de [NÍVEL].
Use múltipla escolha (4 alternativas, só uma correta), verdadeiro ou falso, ou misture os dois tipos, como achar melhor para o assunto.

Regras de clareza (obrigatórias):
- O aluno precisa saber exatamente o que está sendo perguntado. Se houver contexto ou caso, escreva o contexto primeiro e termine o enunciado com a pergunta explícita (ex.: "Nesse caso, qual base legal da LGPD justifica esse tratamento?") ou, no verdadeiro ou falso, com a afirmação explícita ("Sendo assim, podemos afirmar que...").
- Múltipla escolha: o enunciado termina em pergunta ou em comando claro ("Assinale a alternativa correta sobre..."). As alternativas respondem diretamente a essa pergunta, têm tamanho parecido, e só uma é correta sem margem para discussão. Evite "todas as anteriores" e "nenhuma das anteriores".
- Verdadeiro ou falso: uma única afirmação por questão; não junte uma parte verdadeira com outra falsa; evite dupla negação.
- Escreva o enunciado em um único parágrafo (sem quebrar linha).

Responda somente com a lista, exatamente neste formato, sem texto antes ou depois:

1. Contexto, se houver. Pergunta clara?
A) alternativa
B) alternativa
C) alternativa
D) alternativa
Resposta: B
Justificativa: explicação curta.

2. Contexto, se houver. Sendo assim, podemos afirmar que [afirmação clara].
Resposta: Verdadeiro
Justificativa: explicação curta.

Na questão de verdadeiro ou falso, não coloque alternativas; use "Resposta: Verdadeiro" ou "Resposta: Falso".`;
