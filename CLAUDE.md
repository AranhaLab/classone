# Class One

Plataforma de sala de aula para professores e alunos. Ela reúne turmas, atividades com nota automática, quadro de notas por trimestre ou semestre, lista de chamada e gamificação (quiz de verdadeiro ou falso por equipes, com apostas).

O projeto nasceu como **"Mestre do Quiz"**, um quiz de equipes para aulas de Banco de Dados gerado no Lovable. Depois foi renomeado para Class One, virou multitenant e ganhou as áreas de turmas, atividades, notas, chamada e aluno. Também se tornou um PWA. Não depende do Lovable nem do Supabase: tem API e autenticação próprias sobre PostgreSQL, hospedadas na VPS.

## Como trabalhar neste repositório

- Toda mudança segue a skill `desenvolver` (`.claude/skills`). As outras: `context7`, `banco-migracao`, `testes-playwright`, `laboratorio-prova`, `publicar`.
- Agentes em `.claude/agents`: `developer`, `qa-engineer`, `code-reviewer`, `security-reviewer`.
- Antes de usar API de biblioteca, consulte o Context7 (`.mcp.json`; ids na skill), na versão instalada.
- Nada está pronto sem `npm run check` verde (tipos, Vitest e Playwright).
- Fale com o usuário em português do Brasil.

## Objetivo do produto

- **Professor**
  - Cria turmas.
  - Dentro de cada turma, cria:
    - atividades de perguntas e respostas, corrigidas no servidor e convertidas em nota;
    - quizzes de gamificação.
  - Acompanha as notas por período e, se quiser, faz a chamada.
- **Aluno**
  - Cria conta com **nome completo, RA, senha e confirmação de senha**, sem e-mail. Pode fazer isso pelo QR Code/código da turma ou em `/cadastro`.
  - Depois entra direto na aplicação com **RA + senha** (login convencional, sem QR Code).
  - Entra em turmas lendo o QR Code (leitor no próprio app) ou digitando o código. Já logado, entra na hora, sem digitar o RA de novo: vai direto para a turma e para a lista de chamada.
  - Pode estar em várias turmas.
  - Tem uma área própria com:
    - perfil: nível, XP, média, conquistas e frequência;
    - "Minhas turmas", com cada turma mostrando disciplina, turma, média, frequência e pendências (clicar filtra a página por aquela turma);
    - atividades pendentes, notas e ranking da turma.
  - O app pode ser instalado no celular (PWA).
- **Camadas** (plataforma → instituição → equipe → professor → aluno):
  - **Gestor da plataforma** (`app.users.platform_admin`, ligado por `server/scripts/set-platform-admin.ts`): vê `/plataforma` com todas as instituições.
  - **Instituição** (`tenants.kind`): ensino superior (`faculdade`, `universidade`), básico (`escola`, `colegio`), `curso`, `outro`, ou `independente` (espaço do professor avulso). Os rótulos mudam pelo tipo (`termsFor` em `src/lib/institution.ts`: Curso × Série/ano, Disciplina × Componente).
  - **Cargos** (`tenant_members.role`): `owner` = super admin (quem cadastrou a instituição), `admin` = gestor geral, `diretor`, `vice_diretor`, `pedagogo` (escola), `coordenador`, `secretaria`, `monitor`, `member` = professor. Cargos oferecidos por tipo: `rolesFor`.
  - **Permissões** (API, `MANAGE_STAFF` / `VIEW_OVERVIEW` em `routes.ts`, espelhadas em `canManageStaff` / `canViewOverview`): owner, admin, diretor, vice, coordenador e secretaria cadastram equipe, turmas de qualquer professor e o quadro de horários; pedagogo só vê o painel; só owner/admin mexem em gestor geral e nos dados da instituição. Professor (`member`) não vê nada da instituição: só as turmas dele (`teacher_id` ou aula no quadro), com as atividades, notas, chamada, quizzes e alunos delas, e o próprio quadro de horários. Pedagogo lê turmas, notas e presença de todas; monitor lê turmas e faz chamada. A regra está no RLS (`0018`); rotas com `asOwner` usam `user_manages_class(turma, usuário)`.
  - **Contas alheias**: a equipe só corrige nome/RA/senha de aluno que entrou por conta própria numa turma dela (`class_students.self_joined`); incluir o aluno pelo RA não dá esse direito. Senha provisória da equipe só para conta criada pela própria instituição (`tenant_members.account_created`) e que não está em outra. Não afrouxe: qualquer um pode criar instituição em `/cadastro`.
- **Cadastro** (`/cadastro`): escolha entre **Instituição** (cria instituição + conta do super admin), **Professor** (avulso, ganha um tenant `independente`) e **Aluno** (RA). A gestão cadastra a equipe pelo e-mail: conta existente recebe um convite; conta nova recebe senha provisória mostrada uma vez.
- **Vínculo de professor** (`staff_invites`): conta criada pela instituição (`account_created`) pertence só a ela. Professor avulso é achado em Equipe → "Buscar professor" (por nome só se `app.users.discoverable`; por e-mail completo sempre), recebe convite e entra se aceitar (`InviteBanner`). Ao sair ou ser removido (`unlinkMember`), perde na hora turmas, notas, quadro e dados da instituição; as turmas ficam com ela, sem professor. Quem fica sem espaço nenhum vira avulso.
- **Multitenant**: cada instituição é um tenant. Professores são membros do tenant (`tenant_members`). Alunos não são membros; eles se ligam às turmas por `class_students`.

## Stack

- Vite 5, React 18, TypeScript, React Router 6.
- Tailwind 3.4 com componentes shadcn/ui (Radix) em `src/components/ui`.
- **API própria** em `server/` (Node 22.18+ rodando TypeScript nativo, sem build): Hono + `pg`. Serve `/api` e também o front compilado (`dist/`), então é um único container.
- **Autenticação própria**: tabela `app.users` (professor com e-mail, aluno com RA), senha com bcrypt, sessão em JWT num cookie HttpOnly `classone_session` (30 dias).
- **PostgreSQL puro** com RLS e funções (RPCs). A cada requisição a API abre uma transação, assume o papel `app_user` (logado) ou `app_anon` (visitante) e grava o id do usuário em `app.user_id`; as políticas usam `app.uid()`. Assim as regras de acesso continuam no banco.
- Front fala com a API por `src/lib/api.ts` (`api.get/post/patch/put/del` e `api.rpc(nome, args)`).
- `qrcode.react` para o QR Code da turma.
- `vite-plugin-pwa` (Workbox `generateSW`) para manifest e service worker.
- **Laboratório** no navegador do aluno: PGlite (PostgreSQL), mingo (MongoDB), Pyodide (Python), JavaScript e HTML/CSS; editor CodeMirror 6.
- Testes: Vitest (`src/test`) e Playwright (`e2e/`, por perfil). Lint: eslint. O código existente usa `any` para as tabelas novas e o lint acusa isso; é aceito.

Comandos:

```sh
npm install
npm run dev:api    # API na porta 3000 (lê .env, aplica migrações ao subir)
npm run dev        # front na 8080; o Vite encaminha /api para a 3000
npm run build      # gera dist/ (inclui sw.js e manifest.webmanifest)
npm start          # API + dist/ (produção)
npm run check      # tipos + Vitest + Playwright
npm run seed:demo  # massa de testes no banco do .env (-- --remove apaga)
npx tsc --noEmit -p tsconfig.app.json
node --env-file=.env server/scripts/create-teacher.ts <email> "<Nome>" [slug] [owner|admin|member]
```

Variáveis (ver `.env.example`), todas do servidor: `DATABASE_URL`, `JWT_SECRET` (32+ caracteres) e `PORT`. O front não tem variáveis. O `.env` não é versionado.

O código do servidor usa só sintaxe de TypeScript que o Node consegue remover (nada de `enum`, parameter properties ou namespaces) e importa com extensão `.ts`.

## Estrutura

```
src/
  App.tsx                    rotas
  main.tsx                   bootstrap; chama captureInstallPrompt() do PWA
  context/
    AuthContext.tsx          sessão, tenants, papel (teacher/student/none), signIn/signUp/signOut
    GameContext.tsx          estado do quiz de equipes (fases, apostas, respostas, histórico)
  lib/
    classService.ts          turmas, alunos, atividades, entregas, RPCs do aluno, friendlyError
    attendanceService.ts     chamada: sessões, registros, frequência, edição de aluno (nome/RA)
    quizService.ts           CRUD dos quizzes (por tenant e turma)
    grades.ts                períodos (trimestre/semestre), nota 0–10, XP, nível, conquistas
    teamStyles.ts            cores sólidas das equipes (getTeamStyle)
    pwa.ts                   beforeinstallprompt e useInstallPrompt (Android/Chrome e iOS)
  components/
    TeacherLayout, StudentShell, ProtectedRoute (ProtectedRoute/StudentRoute)
    ClassOneLogo (ClassOneMark + ClassOneLogo), ClassQrDialog, EmptyState, InstallAppBanner
    ActivitiesList, QuizList, GradesReport, StudentsPanel (ranking), AttendancePanel (chamada)
    jogo: BettingPhase, AnsweringPhase, ResultPhase, AnswerRevealModal, Scoreboard,
          CountdownTimer, GameHistory, StatementFullscreenModal, QuizPreviewDialog
  pages/
    LoginPage, JoinClassPage (/entrar/:code), StudentHomePage, StudentActivityPage
    ClassesPage, ClassDetailPage (abas via ?aba=), ActivityEditorPage, TeacherHubPages
    SetupPage, GamePage, ResultsPage, NotFound
  lib/api.ts                 cliente HTTP da API (erros viram ApiError com message = código do servidor)
server/
  src/index.ts               sobe migrações, API em /api, /health e o front (dist/) com fallback de SPA
  src/routes.ts              rotas da API (auth, turmas, atividades, chamada, quizzes, quiz ao vivo, /rpc/:nome)
  src/auth.ts                login (e-mail ou RA), cadastro de aluno, cookie JWT
  src/db.ts                  pool do pg e withUser() (papel + app.user_id por transação)
  src/migrate.ts             aplica server/db/migrations em ordem (schema_migrations, advisory lock)
  db/migrations/             SQL em ordem (ver abaixo)
  scripts/create-teacher.ts  cria/atualiza professor e vincula à instituição
public/                      favicon.svg, ícones do PWA (pwa-*.png, maskable, apple-touch-icon)
Dockerfile                   build do front + imagem Node com API e front
```

## Rotas

| Rota | Quem | O quê |
|---|---|---|
| `/login` | professor e gestão | Login por e-mail e senha. Mostra seletor de instituição se houver várias. Links "Criar conta" (`/cadastro`) e "Sou aluno". |
| `/cadastro`, `/cadastro/instituicao`, `/cadastro/professor`, `/cadastro/aluno` | público | Escolha do tipo de conta e os três cadastros. |
| `/instituicao?aba=painel\|equipe\|horarios` | gestão | Painel geral (totais e curso ou série → disciplinas, com média, frequência e aulas), equipe (cargo, carga horária × horas no quadro, senha provisória) e quadro de horários semanal (conflito de professor, turma e sala). |
| `/cursos`, `/cursos/:id` | gestão | Cursos por modalidade, ou séries por etapa (o menu diz "Séries"); dentro, as turmas por categoria. `sem-curso` lista as turmas soltas. |
| `/agenda` ("Meu quadro") | professor em instituição | Aulas da semana dele no quadro e carga contratada. |
| `/laboratorio`, `/aluno/laboratorio` | professor, aluno | Laboratório livre, sem nota. |
| `/aluno/prova/:id` | aluno | Modo prova em tela cheia. |
| `/turmas/:classId/atividades/:id/imprimir` | professor | Folha com a logo, linhas para código, folha de gabarito e respostas. |
| `/plataforma` | gestor da plataforma | Todas as instituições com responsável e números. |
| `/aluno/login` | público | Login do aluno (RA e senha) com opção "Ainda não tenho conta". É a tela aberta pelo **QR de acesso do aluno** (botão no menu do professor). |
| `/entrar`, `/entrar/:code`, `/entrar?ler=1` | público | Entrada na turma por código ou QR (`?ler=1` abre o leitor de câmera). Sem login: cadastro ou login por RA e já entra na turma. Logado: entra direto. |
| `/aluno` | aluno | Perfil, pendências, notas, ranking, conquistas, frequência e banner de instalação. |
| `/aluno/atividades/:id` | aluno | Responder ou ver a correção de uma atividade. |
| `/` | professor | Redireciona para `/turmas`. |
| `/turmas` | professor | Lista de turmas. A gestão vai para `/cursos`. |
| `/turmas/:classId?aba=` | professor | Abas `atividades`, `gamificacao`, `notas`, `chamada` e `alunos`. |
| `/turmas/:classId/atividades/:id` | professor | Editor de atividade (`nova` = criar). |
| `/gamificacao`, `/atividades`, `/notas` | professor | Visões de todas as turmas. |
| `/setup`, `/game`, `/results` | professor | Configuração e partida do quiz de equipes. Em `/results`, se a partida for ao vivo, lança as notas na turma. |
| `/jogo/sala/:sessionId` | professor | Sala do quiz por equipe: QR por equipe, alunos por nome/RA, impostor, "Começar partida". |
| `/quiz-ao-vivo/:sessionId` | professor | Telão do quiz individual: enunciado, cronômetro, revelação, ranking e notas. |
| `/q/:code`, `/q/:code?equipe=N` | público | Celular do aluno no quiz ao vivo (cadastro/login por RA se preciso). |

`ProtectedRoute` manda o aluno para `/aluno` e o visitante para `/login`. `StudentRoute` protege a área do aluno e manda o visitante para `/aluno/login`.

## Banco de dados

As migrações ficam em `server/db/migrations` e a API aplica as pendentes ao subir:

0. `0000_base.sql`: extensão `pgcrypto`, papéis `app_anon` e `app_user`, schema `app` com `app.users` e `app.uid()`.
1. `0001_quizzes.sql`: tabela original `quizzes` (do Mestre do Quiz).
2. `0002_multitenant.sql`:
   - tabelas `tenants` e `tenant_members`, mais `is_tenant_member()`;
   - tenant padrão "Class One" (slug `classone`);
   - `quizzes.tenant_id` obrigatório, com RLS só para membros.
3. `0003_turmas_atividades.sql`:
   - tabelas `classes` (com `join_code`), `class_students`, `activities`, `activity_questions` e `activity_submissions`, mais `quizzes.class_id`;
   - funções auxiliares `is_class_student`, `is_class_teacher` e `is_activity_teacher` (security definer, evitam recursão de RLS);
   - RPCs `get_class_by_code` (visitante), `join_class`, `get_student_activity` (esconde o gabarito até a entrega), `submit_activity` (corrige no servidor, uma entrega por aluno) e `class_leaderboard`.
4. `0004_chamada.sql`:
   - `class_students.ra`, único por turma (sem diferenciar maiúsculas), mais uma policy para o professor editar nome e RA;
   - `join_class(_code, _display_name, _ra)` exige RA (erros `ra_required` e `ra_in_use`);
   - tabelas `attendance_sessions` e `attendance_records` (status `present`, `absent` ou `excused`), com `is_attendance_teacher()` e RLS.
5. `0005_aluno_login_ra.sql`: `join_class` usa o RA do cadastro (`app.users.ra`) quando não recebe `_ra`.
6. `0006_quiz_ao_vivo.sql`: `activities.kind` e `quiz_session_id`; tabelas `quiz_sessions`, `quiz_players` e `quiz_answers`; RPCs `get_quiz_by_code` (visitante), `join_quiz_session`, `quiz_state`, `quiz_answer`, `quiz_control` e `finish_team_quiz`.
7. `0007_permissoes.sql`: grants das tabelas para `app_user`; funções sem `EXECUTE` para `PUBLIC`, liberadas para `app_user` (menos `_quiz_create_activity`) e só as de pré-visualização para `app_anon`; `app_user` lê `app.users` sem a coluna de senha.
8. `0008_regrade_quiz_equipe.sql`: `finish_team_quiz` chamado de novo recalcula as notas (correção de rodadas depois de terminar).
9. `0009_quiz_velocidade.sql`: `quiz_answers.response_ms`, primeira resposta é final, `quiz_leaderboard` (10/7/4/2/1 para os 5 mais rápidos que acertam, 0,5 para os demais acertos).
10. `0010_lgpd_auditoria.sql`: `app.users.terms_version/terms_accepted_at/updated_at`, `tenants.kind` (faculdade, escola...) e tabela `audit_log` (só a API grava; RLS: o próprio usuário e membros da instituição leem).
11. `0011_quiz_atrasados.sql`: `quiz_players.pending`. Quem entra com o quiz em andamento fica pendente até o professor aceitar (não responde nem entra no ranking); ao finalizar, pendentes saem sem nota.
12. `0012_quiz_nota_opcional.sql`: `quizzes.graded/max_score` e `quiz_sessions.graded`. Quiz sem nota: um trigger apaga a atividade gerada ao finalizar.
13. `0013_quiz_so_vencedora.sql`: `finish_team_quiz` dá a nota só à equipe vencedora (impostor mantém a regra).
14. `0014_individual_so_vencedor.sql`: trigger após finalizar o quiz individual deixa a nota só para o 1º do `quiz_leaderboard`.
15. `0015_cores_equipes.sql`: `quizzes.team_colors` (índice da paleta por equipe). Na sala, a cor vai em `quiz_sessions.teams[].color`.
16. `0016_periodos_disciplina.sql`: `classes.period_kind/period_count` (bimestre, trimestre, semestre, módulo ou etapa, 1–12) e `period` em `activities`, `quizzes` e `quiz_sessions`; trigger copia o período da sessão para a atividade gerada pelo quiz.
17. `0017_instituicao_camadas.sql`: `tenants.kind` aceita `independente` e ganha `created_by`; cargos novos em `tenant_members.role` mais `weekly_hours` (carga contratada) e `teaches`; `app.users.platform_admin`; `classes.teacher_id/segment/shift`; tabela `schedule_slots` (quadro de horários; leitura por membros, escrita só pela API).
18. `0018_acesso_por_cargo.sql`: acesso por cargo no RLS (`is_tenant_manager`, `teaches_class`, `user_manages_class`, `class_role_in`; `is_class_teacher` e derivadas passam a exigir vínculo com a turma), `quizzes.created_by`, `class_students.self_joined`, `tenant_members.account_created`; auditoria da instituição só para a gestão.

19. `0019_vinculos_lab_prova.sql`: `staff_invites`, `app.users.discoverable`; `classes.area`, `tenants.logo`; `activity_questions.kind/lab`, `activity_submissions.review/needs_review`; `activities.exam/exam_config`, `exam_attempts` e as funções `exam_start`, `exam_ping`, `exam_control`, `grade_submission`.
20. `0020_cursos.sql`: tabela `courses` (modalidade, nível, área; leitura por membros, escrita só pela API), `classes.course_id/category`; triggers conferem a instituição e copiam o nome do curso para `classes.segment` (não escreva em `segment`).

Migração nova: crie `NNNN_nome.sql` na pasta. Tabela nova precisa de `GRANT ... TO app_user` e RLS; função nova precisa de `GRANT EXECUTE` (o padrão de `PUBLIC` foi revogado só para as funções que já existiam, então revogue também nas novas).

**RPCs pela API:** `POST /api/rpc/:nome` com os argumentos nomeados (ex.: `{ "_code": "ABC123" }`). Só as funções listadas em `RPCS` (`server/src/routes.ts`) são aceitas. Erros `RAISE EXCEPTION 'codigo'` voltam como `{ message: 'codigo' }` (HTTP 400), e o front reconhece pelo texto (`friendlyError`, `quizErrorMessage`).

**Login:**
- Professor/gestão: `/login` com e-mail e senha. Cadastro pela tela (`/cadastro/instituicao`, `/cadastro/professor`, senha mínima 8) ou pela gestão da instituição; `server/scripts/create-teacher.ts` continua valendo.
- Aluno: `/aluno/login` com RA e senha; cadastro em `/cadastro` (`POST /api/auth/signup-student`). O RA é único na plataforma (`app.users.ra`).
- `GET /api/auth/me` devolve usuário, instituições (`tenants`) e turmas do aluno (`enrolledClassIds`). O papel `student` vale para conta de aluno mesmo sem turma (`AuthContext.role`).

## Regras de negócio

- **Nota da atividade**: soma dos pontos das questões certas ÷ total de pontos × `max_score`, calculada no servidor (`submit_activity`). O aluno só vê o gabarito depois de entregar. Os status são `draft` (invisível ao aluno), `open` (aceita entregas) e `closed`.
- **Períodos** (`grades.ts`):
  - trimestres: jan–abr, mai–ago e set–dez;
  - semestres: jan–jun e jul–dez;
  - o período vem da data `applied_on` da atividade.
- **Notas**: o quadro converte tudo para 0–10. Existe a opção de contar a falta de entrega como zero (`missingAsZero`) e exportar em CSV.
- **XP e nível**: cada entrega dá XP = nota normalizada × 100, e cada nível vale 200 XP (`XP_PER_LEVEL`). As conquistas vêm de `badgesOf`.
- **Chamada**:
  - É opcional. O aluno entra na lista sozinho, ao entrar na turma com nome completo e RA.
  - O número de chamada é a ordem alfabética.
  - Frequência = presenças ÷ aulas registradas; as faltas justificadas não contam. Cores: ≥ 75% verde, ≥ 60% laranja, abaixo disso vermelho.
  - O professor pode corrigir nome e RA e exportar CSV (P, F ou J por data).
- **Colar texto** (`src/lib/bulkImport.ts` + `BulkImportDialog`): nos editores de afirmações do quiz (`SetupPage`) e de perguntas da atividade (`ActivityEditorPage`), além de criar uma por uma dá para colar uma lista (normalmente gerada por IA; o botão "Copiar prompt para IA" traz o formato). Blocos numerados ou separados por linha em branco; `Resposta: Verdadeiro/Falso` ou letra (`Resposta: B`), `Justificativa:` e `Pontos:` opcionais; aceita `(V)/(F)`, alternativa marcada com `*` e negrito de markdown. A justificativa só é usada no quiz (pergunta de atividade não tem esse campo). Mostra prévia e os itens com problema antes de criar; "Substituir as atuais" ou adicionar. Testes em `src/test/bulkImport.test.ts`.
- **Quiz de equipes**:
  - Cada equipe aposta e responde V ou F.
  - O botão "Exibir resposta" só habilita quando todas as equipes ativas apostaram e responderam (`revealResult`).
  - Ao revelar, abre um modal claro com fundo desfocado, mostrando VERDADEIRO ou FALSO e a justificativa.

- **Cursos e séries** (`courses`): a gestão navega curso (superior) ou série (básico) → turma/disciplina. O mesmo curso pode existir presencial e EAD. Categoria da disciplina em `classes.category` (`CATEGORY_LABEL`). Só exclui curso sem turmas. Agrupamento em `groupCourses`. Professor continua vendo só "Turmas".
- **Área da turma** (`classes.area`, `AREA_LABEL`): Tecnologia libera questões de código nas atividades.
- **Questão de código** (`kind = 'code'`, `lab`): base (SQL ou JSON), código inicial, solução, `expected` (gerado por "Rodar e usar como gabarito"), consulta de conferência e linhas em qualquer ordem. Com gabarito, corrige sozinha; sem gabarito ou em `web`, fica `needs_review` até o professor lançar os pontos (`ReviewSheet`). Nota em correção não entra em média, XP nem ranking. O código roda só no navegador do aluno.
- **Modo prova** (`activities.exam`): responde na tela (entrega só com tudo respondido) ou no papel (só testa; o professor encerra e lança os pontos). Sair da tela cheia, trocar de aba ou recarregar cobre a prova, registra e, por padrão, bloqueia até o professor liberar em "Acompanhar prova". Encerrar recolhe as respostas de quem ainda faz. É dissuasão com registro: o navegador não trava o aparelho (para isso, modo quiosque ou Safe Exam Browser). iPhone não tem tela cheia em página web (evento `nofullscreen`).
- **Logo** (`tenants.logo`, data URL até 400 mil caracteres): Configurações, só `owner`/`admin`. Aparece nas atividades, provas e impressão.

- **LGPD e termos**:
  - `/termos` e `/privacidade` (`LegalContent.tsx`); controlador e e-mail do encarregado em `src/lib/legal.ts`.
  - O cadastro do aluno exige o aceite (`accept_terms`, erro `terms_required`). `TERMS_VERSION` fica em `src/lib/legal.ts` e `server/src/auth.ts` (mudar os dois juntos); quem não aceitou a versão atual vê o `TermsGate` ao entrar.
  - Aluno: `/aluno/conta` mostra todos os dados, troca nome e senha, baixa os dados (JSON), mostra o histórico e exclui a conta (com senha).
  - Professor: `/alunos` lista os alunos das turmas dele, ou de toda a instituição para a gestão (RA exato acha quem não tem turma), ficha com correção de nome/RA, redefinição de senha, adicionar/trocar/tirar de turma e histórico; aba Auditoria (professor vê só as próprias ações). `/configuracoes`: perfil, senha, nome e tipo da instituição (só `owner`/`admin`).
  - Toda alteração de dados de aluno, login, cadastro e troca de senha vai para `audit_log` (função `audit` em `routes.ts`).
- **Partida por equipes salva no navegador** (`localStorage` `classone.game`): recarregar ou sair e voltar continua; só zera em "Novo jogo". A aba Gamificação mostra "em andamento" (local e quizzes ao vivo abertos, `GET /api/quiz-sessions`).
- **Turmas**: editar (nome, disciplina, ano), arquivar/reativar e excluir pelo lápis no card da lista ou em "Editar turma" dentro dela (`ClassEditDialog`). Excluir pede o nome da turma, apaga tudo dela em cascata (as contas dos alunos ficam) e vai para a auditoria.
- **Vale nota?** Na configuração do quiz (só com turma): sim/não e o valor. Por equipe, só a vencedora pontua: cada integrante recebe o valor (empate no topo: todas as empatadas); as outras ficam com 0 (`0013`). Individual: só o 1º do ranking recebe o valor (empate em pontos: menor tempo médio; empate nos dois: todos), os demais 0 (`0014`).
- **Períodos da disciplina** (`src/lib/periods.ts`): cada turma pode ser dividida (ex.: 2 trimestres) na criação ou em "Editar turma". Atividades e quizzes recebem o período (`PeriodSelect`); na turma, chips filtram Atividades e Gamificação (`?periodo=N`, também padrão do item novo). Em Notas, turma dividida agrupa por esse período ("Sem período" se faltar) e a média final é a média dos períodos; sem divisão, vale a regra por data.
- **Cor das equipes**: escolhida na configuração e na sala (`TeamColorPicker`, 8 cores da paleta). `getTeamStyle(idx, color)`; nome padrão ("Equipe Azul") acompanha a cor.
- **Aluno atrasado**: aviso para o professor (`LateJoinRequests`); ao aceitar, o sistema escolhe a equipe com menos alunos, depois a com menos pontos, depois sorteio (`pickTeamForLateJoiner`).
- **Quiz ao vivo** (`src/lib/liveQuizService.ts`), só para quiz ligado a turma:
  - Atualização por polling (1,5–2 s), não realtime.
  - O resultado vira uma atividade fechada (`kind` de quiz) com uma entrega por aluno. Assim entra sozinho em notas, XP e ranking. Essas linhas não abrem editor nem correção.
  - **Por equipe**: o professor monta as equipes na sala (busca por nome/RA na lista da turma, "Distribuir alunos") ou os alunos leem o QR da equipe. O jogo roda no telão como antes. Nota: cada integrante da equipe vencedora recebe a nota máxima; as outras, 0.
  - **Impostor** (flag por partida na sala, um por equipe, escolhido pelo professor):
    - só o professor sabe quem é: o celular do aluno não recebe essa informação (`quiz_state` não devolve `is_impostor`);
    - na sala, que costuma estar projetada, as marcações ficam ocultas até o professor clicar em "Escolher impostores";
    - a equipe dele venceu → só o impostor fica sem nota (zero); o resto da equipe recebe a nota normal;
    - a equipe dele não venceu → o impostor recebe a nota máxima;
    - regra confirmada pelo usuário. O impostor é revelado no resultado final (selo "impostor").
  - No quiz por equipe, o celular do aluno serve só para entrar na equipe; as perguntas são acompanhadas no telão.
  - **Individual**: sem cores de equipe. O enunciado fica no telão; o celular mostra só VERDADEIRO/FALSO. Cerca de 60 s por pergunta (configurável); no fim revela a resposta e cada aluno vê se acertou. Nota: só o 1º colocado do ranking recebe a nota máxima; os demais, 0.

## Identidade visual

- Paleta:

  | Cor | Uso |
  |---|---|
  | `#eeeeee` | claro |
  | `#ea9216` | laranja, `primary` |
  | `#3a4750` | cinza |
  | `#313841` | chumbo |

- Fundo da plataforma claro (branco) com detalhes cinza e laranja.
- **Todo card (`bg-card`) é chumbo com texto claro.** O escopo CSS em `src/index.css` (`[class~="bg-card"]`) redefine os tokens dentro do card. Não use `bg-card` onde o conteúdo precisa ficar claro.
- **Cores de equipe sempre sólidas, sem transparência.** Use `getTeamStyle(i).card` (`bg-team-solid-N text-team-on-N`). O texto é claro ou escuro conforme o fundo (equipes 3 e 8 usam texto escuro).
- O mesmo vale para os cards do jogo:
  - afirmação: `bg-primary`;
  - resposta: `bg-green-600` ou `bg-red-600` com texto branco;
  - cronômetro: chumbo, depois a cor sólida da equipe 4 quando falta pouco tempo, e `bg-red-700` quando o tempo acaba.
- **Headers e menus em chumbo**:
  - Use a classe `surface-dark` (em `src/index.css`), que aplica o fundo chumbo e os mesmos tokens claros dos cards.
  - Aplicada no menu lateral e na barra do professor, no header do aluno, no `AppHeader` (configuração do quiz, partida e resultado), nas abas (`TabsList`) e nas listas suspensas (`select`, `dropdown-menu`, `context-menu`, `menubar`, `navigation-menu`).
  - Sobre chumbo, a logo vai com `inverted`: texto claro, sombra neutra e tagline clara.
- Fontes: Poppins (títulos, `font-display`) e Inter.
- Logo: `ClassOneMark`, um quadrado laranja com "C" e "1" em chumbo e um ponto claro. Também existe como `public/favicon.svg`, e os ícones PNG do PWA são gerados a partir dele.

## PWA

- `vite.config.ts` configura `VitePWA`:
  - `registerType: autoUpdate`;
  - manifest com nome "Class One", `display: standalone`, theme `#313841` e fundo branco;
  - ícones de 192 e 512, mais um maskable;
  - atalhos para `/aluno` e `/entrar`.
- O Workbox pré-carrega o app (fallback de navegação para `index.html`) e guarda as fontes do Google em cache. Chamadas à API (`/api`) não são cacheadas nem caem no fallback de navegação.
- `src/lib/pwa.ts` captura o `beforeinstallprompt`, chamado no `main.tsx`. `InstallAppBanner`, na home do aluno:
  - mostra o botão "Instalar app" (Android, Chrome e Edge) ou o passo a passo do Safari (iOS);
  - pode ser fechado (`localStorage` `classone.installDismissed`).
- No dev o service worker fica desligado. Para testar, use `npm run build` e depois `npm run preview`.

## Deploy (VPS)

- `Dockerfile`: build do front com node 24 e imagem final Node 24 rodando `server/src/index.ts` na porta 3000 (API + front). `HEALTHCHECK` em `/health`.
- Na VPS (Coolify): um app com Build Pack Dockerfile, porta 3000, e um PostgreSQL próprio. Variáveis `DATABASE_URL` e `JWT_SECRET`.
- Cabeçalhos: `/assets/*` com cache longo; o resto (inclusive `sw.js` e manifest) com `no-cache`, para o PWA atualizar.
- O cookie só sai com `Secure` quando a requisição chega por HTTPS (`x-forwarded-proto`). HTTPS também é obrigatório para o PWA instalar.

## Como testar localmente

- Postgres descartável: `docker run -d --name classone-pg -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=classone -p 55433:5432 postgres:17-alpine`.
- `.env` com `DATABASE_URL=postgres://postgres:dev@localhost:55433/classone` e um `JWT_SECRET` qualquer de 32+ caracteres.
- `npm run dev:api` e `npm run dev`; crie um professor com o script e um aluno pela tela `/cadastro`.

- Massa de testes: `npm run seed:demo` cria Faculdade Demo, Colégio Demo, professores avulsos e alunos `DEMO01` a `DEMO08`. A senha vem de `DEMO_PASSWORD` ou é sorteada e mostrada no fim. Rodar de novo refaz do zero, só pelos ids `de300000-…`.

## Histórico de mudanças

1. Rebrand de Mestre do Quiz para Class One: logo, favicon e paleta. Tela de login. Multitenant (tenants e membros).
2. Tema claro com cards chumbo.
3. Turmas com QR Code, atividades com correção automática, quadro de notas por período, área do aluno (perfil, XP, nível, conquistas, ranking) e quizzes ligados à turma.
4. Quiz: botão "Exibir resposta", que libera quando todas as equipes estão prontas, e modal claro com fundo desfocado.
5. Cores sólidas nas equipes e em todos os cards do jogo.
6. Remoção do Lovable:
   - removidos `lovable-tagger`, as metas `og:image`, o `supabase/config.toml` (project id antigo) e o `bun.lockb`;
   - `.env` fora do Git e `.env.example` criado;
   - criados `Dockerfile`, `nginx.conf` e `.dockerignore`.
7. Lista de chamada com RA, chamada opcional com frequência, frequência na área do aluno, e PWA (manifest, service worker, ícones, banner de instalação).
8. Headers, menus, abas e listas suspensas em chumbo (`surface-dark`), com a logo invertida.
9. Conta de aluno com RA + senha (sem e-mail), login por RA, cadastro em `/cadastro`, leitor de QR Code no app (`qr-scanner`), entrada automática na turma já logado e "Minhas turmas" por disciplina e turma na área do aluno.
10. Quiz ao vivo ligado à turma, por equipe (QR por equipe, alunos por RA, impostor) e individual (enunciado no telão, resposta no celular), com notas lançadas na turma.
11. Login separado: professor em `/login` (sem cadastro) e aluno em `/aluno/login` (login e cadastro), com QR de acesso do aluno no menu do professor.
12. Saída do Supabase: API própria (Node + Hono) e autenticação própria (bcrypt + cookie JWT) sobre PostgreSQL puro, mantendo RLS e RPCs no banco. Removidos `@supabase/supabase-js`, `src/integrations/supabase`, `supabase/` e `nginx.conf`. O aluno não usa mais e-mail técnico: entra direto com o RA.
13. Vínculo de professor por convite, área da turma, laboratório de código, modo prova, impressão com logo, massa de testes, Playwright, Context7, skills e agentes.
14. Visão da instituição por curso ou série, com modalidade e categoria da disciplina.

## Pendências conhecidas

- A Política de Privacidade promete HTTPS: o deploy precisa estar em HTTPS.

- O `.env` antigo (chaves do Supabase do Lovable) continua no histórico do Git. O projeto não usa mais essas chaves; revogá-las no painel antigo se ainda existir.
- `StudentsPanel` (aba Alunos) ainda não mostra o RA; a lista com RA fica na aba Chamada.
- O RA é único na plataforma inteira. Se houver várias instituições com RAs repetidos, prefixar com a instituição.
- Sem limite de tentativas no login (rate limit). Vale colocar antes de abrir para muitas instituições.

## Próximos passos possíveis da gestão

- Gestão cadastrar alunos em lote (hoje o aluno se cadastra pelo QR/RA, e a gestão vincula em `/alunos`).
- Chamada obrigatória e painel de presença por aluno/período para escolas; calendário letivo e reposições no quadro.
- Troca obrigatória da senha provisória no primeiro acesso.
