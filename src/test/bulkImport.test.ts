import { describe, expect, it } from 'vitest';
import { parseQuestions, parseStatements } from '@/lib/bulkImport';

describe('parseStatements', () => {
  it('lê o formato padrão numerado', () => {
    const r = parseStatements(`1. O SQL é uma linguagem declarativa.
Resposta: Verdadeiro
Justificativa: Descreve o que buscar, não como.

2. DELETE remove a tabela inteira.
Resposta: Falso
Justificativa: Quem remove a tabela é o DROP.`);
    expect(r.errors).toEqual([]);
    expect(r.items).toEqual([
      { text: 'O SQL é uma linguagem declarativa.', isTrue: true, justification: 'Descreve o que buscar, não como.' },
      { text: 'DELETE remove a tabela inteira.', isTrue: false, justification: 'Quem remove a tabela é o DROP.' },
    ]);
  });

  it('aceita V/F, markdown, justificativa em várias linhas e sem numeração', () => {
    const r = parseStatements(`**Afirmação:** Chave primária aceita nulos.
**Resposta:** F
**Justificativa:** A chave primária
não aceita NULL.

Índices aceleram consultas. (V)`);
    expect(r.errors).toEqual([]);
    expect(r.items[0]).toEqual({ text: 'Afirmação: Chave primária aceita nulos.', isTrue: false, justification: 'A chave primária não aceita NULL.' });
    expect(r.items[1]).toMatchObject({ text: 'Índices aceleram consultas.', isTrue: true });
  });

  it('resposta e justificativa na mesma linha', () => {
    const r = parseStatements('1) JOIN combina tabelas.\nResposta: Verdadeiro - une linhas relacionadas.');
    expect(r.items[0]).toEqual({ text: 'JOIN combina tabelas.', isTrue: true, justification: 'une linhas relacionadas.' });
  });

  it('aponta item sem resposta', () => {
    const r = parseStatements('1. Sem gabarito\n\n2. Com gabarito\nResposta: Falso');
    expect(r.items).toHaveLength(1);
    expect(r.errors[0]).toMatch(/Item 1/);
  });
});

describe('parseQuestions', () => {
  it('lê múltipla escolha com letra e pontos', () => {
    const r = parseQuestions(`1. Qual comando remove linhas?
A) DROP
B) DELETE
C) ALTER
Resposta: B
Pontos: 2

2. Qual é a cláusula de filtro?
a) ORDER BY
b) WHERE *
c) GROUP BY`);
    expect(r.errors).toEqual([]);
    expect(r.items[0]).toMatchObject({ prompt: 'Qual comando remove linhas?', options: ['DROP', 'DELETE', 'ALTER'], correct_index: 1, points: 2 });
    expect(r.items[1]).toMatchObject({ options: ['ORDER BY', 'WHERE', 'GROUP BY'], correct_index: 1, points: 1 });
  });

  it('sem alternativas vira verdadeiro ou falso', () => {
    const r = parseQuestions('1. NULL é igual a zero.\nResposta: Falso');
    expect(r.items[0]).toMatchObject({ options: ['Verdadeiro', 'Falso'], correct_index: 1 });
  });

  it('aponta resposta faltando', () => {
    const r = parseQuestions('1. Pergunta\nA) x\nB) y');
    expect(r.items).toHaveLength(0);
    expect(r.errors[0]).toMatch(/Pergunta 1/);
  });
});
