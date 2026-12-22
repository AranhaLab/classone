---
name: laboratorio-prova
description: Regras do laboratório de código (SQL, MongoDB, Python, JavaScript, web), do modo prova e da folha impressa do Class One. Use ao mexer em public/lab, src/lib/lab.ts, src/components/lab, exam_* ou na página de impressão.
---
# Laboratório
- O código do aluno roda no navegador dele, num iframe `sandbox="allow-scripts"` (sem cookie, sem API) e num worker que é encerrado no tempo limite. **Nunca execute código de aluno na VPS nem acrescente `allow-same-origin`.** A API recusa `Origin: null`.
- O worker é clássico com `import()`: o Chrome recusa worker do tipo módulo em origem opaca.
- As bibliotecas são copiadas do `node_modules` por `scripts/copy-lab.mjs` (`npm run lab`).
- Linguagem nova: motor em `public/lab/worker.js`, entrada em `LAB_LANGS`, destaque no `CodeEditor`, teste em `e2e/laboratorio.spec.ts`. Compiladas (Java, C, C#) exigem um serviço isolado fora da VPS: decisão do usuário.
- A saída é comparada no servidor (`_grade_answers`), mas quem a informa é o navegador do aluno. Por isso o professor pode rodar o código de novo e mudar os pontos.

# Prova
- O navegador não impede a saída. O sistema cobre a tela, registra, bloqueia até o professor liberar e recolhe ao encerrar. Não prometa bloqueio total do aparelho.
- Estados em `exam_attempts`: `active`, `locked`, `finished`. Toda regra vale no servidor (`exam_start`, `exam_ping`, `exam_control`, `submit_activity`).
- `answer: 'paper'`: o aluno só testa; o professor encerra e lança os pontos.
- Perguntas só chegam depois de começar; gabarito só depois de encerrada.
- Todo gesto que abre tela cheia precisa vir de um clique.
