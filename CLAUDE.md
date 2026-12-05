# Class One

Plataforma de sala de aula para professores e alunos. Ela reúne turmas, atividades com nota automática, quadro de notas por trimestre ou semestre, lista de chamada e gamificação (quiz de verdadeiro ou falso por equipes, com apostas).

O projeto nasceu como **"Mestre do Quiz"**, um quiz de equipes para aulas de Banco de Dados gerado no Lovable. Depois foi renomeado para Class One, virou multitenant e ganhou as áreas de turmas, atividades, notas, chamada e aluno. Também se tornou um PWA, e não depende mais do Lovable.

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
- **Multitenant**: cada instituição é um tenant. Professores são membros do tenant (`tenant_members`). Alunos não são membros; eles se ligam às turmas por `class_students`.

## Stack

- Vite 5, React 18, TypeScript, React Router 6.
- Tailwind 3.4 com componentes shadcn/ui (Radix) em `src/components/ui`.
- Supabase (Auth, Postgres, RLS e RPCs) via `@supabase/supabase-js`. O cliente fica em `src/integrations/supabase/client.ts`.
- `qrcode.react` para o QR Code da turma.
- `vite-plugin-pwa` (Workbox `generateSW`) para manifest e service worker.
- Testes: vitest, com pouca cobertura até agora. Lint: eslint. O código existente usa `any` para as tabelas novas e o lint acusa isso; é aceito.

Comandos:

```sh
npm install
npm run dev        # dev server
npm run build      # gera dist/ (inclui sw.js e manifest.webmanifest)
npm run preview    # serve o dist/ (bom para testar o PWA)
npx tsc --noEmit -p tsconfig.app.json
```

Variáveis (ver `.env.example`): `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`. Elas são embutidas no build. O `.env` não é versionado.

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
supabase/migrations/         SQL em ordem cronológica (ver abaixo)
public/                      favicon.svg, ícones do PWA (pwa-*.png, maskable, apple-touch-icon)
Dockerfile, nginx.conf       deploy estático na VPS
```

## Rotas

| Rota | Quem | O quê |
|---|---|---|
| `/login` | professor | Login do professor (e-mail e senha), **sem cadastro**: professor é cadastrado pelo super admin, gestor ou coordenador da instituição. Mostra seletor de tenant se houver vários. Link "Sou aluno". |
| `/aluno/login` | público | Login do aluno (RA e senha) com opção "Ainda não tenho conta". É a tela aberta pelo **QR de acesso do aluno** (botão no menu do professor). |
| `/cadastro` | público | Mesma tela do aluno, já no modo cadastro: nome completo, RA, senha e confirmação. |
| `/entrar`, `/entrar/:code`, `/entrar?ler=1` | público | Entrada na turma por código ou QR (`?ler=1` abre o leitor de câmera). Sem login: cadastro ou login por RA e já entra na turma. Logado: entra direto. |
| `/aluno` | aluno | Perfil, pendências, notas, ranking, conquistas, frequência e banner de instalação. |
| `/aluno/atividades/:id` | aluno | Responder ou ver a correção de uma atividade. |
| `/` | professor | Redireciona para `/turmas`. |
| `/turmas` | professor | Lista de turmas. |
| `/turmas/:classId?aba=` | professor | Abas `atividades`, `gamificacao`, `notas`, `chamada` e `alunos`. |
| `/turmas/:classId/atividades/:id` | professor | Editor de atividade (`nova` = criar). |
| `/gamificacao`, `/atividades`, `/notas` | professor | Visões de todas as turmas. |
| `/setup`, `/game`, `/results` | professor | Configuração e partida do quiz de equipes. Em `/results`, se a partida for ao vivo, lança as notas na turma. |
| `/jogo/sala/:sessionId` | professor | Sala do quiz por equipe: QR por equipe, alunos por nome/RA, impostor, "Começar partida". |
| `/quiz-ao-vivo/:sessionId` | professor | Telão do quiz individual: enunciado, cronômetro, revelação, ranking e notas. |
| `/q/:code`, `/q/:code?equipe=N` | público | Celular do aluno no quiz ao vivo (cadastro/login por RA se preciso). |

`ProtectedRoute` manda o aluno para `/aluno` e o visitante para `/login`. `StudentRoute` protege a área do aluno e manda o visitante para `/aluno/login`.

## Banco de dados

Aplicar as migrações **em ordem**, todas em `supabase/migrations`:

1. `20260223132131_…sql`: tabela original `quizzes` (do Mestre do Quiz).
2. `20261205120000_multitenant.sql`:
   - tabelas `tenants` e `tenant_members`, mais `is_tenant_member()`;
   - tenant padrão "Class One" (slug `classone`);
   - `quizzes.tenant_id` obrigatório, com RLS só para membros.
3. `20261205130000_turmas_atividades.sql`:
   - tabelas `classes` (com `join_code`), `class_students`, `activities`, `activity_questions` e `activity_submissions`, mais `quizzes.class_id`;
   - funções auxiliares `is_class_student`, `is_class_teacher` e `is_activity_teacher` (security definer, evitam recursão de RLS);
   - RPCs:
     - `get_class_by_code` (anon, pré-visualização da turma);
     - `join_class`;
     - `get_student_activity` (esconde o gabarito até a entrega);
     - `submit_activity` (corrige no servidor, uma entrega por aluno);
     - `class_leaderboard`.
4. `20261205140000_chamada.sql`:
   - `class_students.ra`, único por turma (sem diferenciar maiúsculas), mais uma policy para o professor editar nome e RA;
   - `join_class(_code, _display_name, _ra)` agora exige RA (erros `ra_required` e `ra_in_use`) e, se o aluno já estiver na turma, atualiza nome e RA;
   - tabelas `attendance_sessions` (data, conteúdo) e `attendance_records` (status `present`, `absent` ou `excused`), com `is_attendance_teacher()` e RLS:
     - o professor gerencia tudo;
     - o aluno lê as sessões das suas turmas e os próprios registros.
5. `20261205150000_aluno_login_ra.sql`: `join_class` usa o RA do cadastro (`raw_user_meta_data->>'ra'`) quando não recebe `_ra`.
6. `20261205160000_quiz_ao_vivo.sql`:
   - `activities.kind` (`questions`, `quiz_team`, `quiz_individual`) e `activities.quiz_session_id`;
   - tabelas `quiz_sessions` (modo, código, afirmações, equipes, impostor, nota máxima, segundos por pergunta, status e rodada), `quiz_players` (aluno, RA, equipe, impostor) e `quiz_answers`; RLS só para o professor;
   - RPCs: `get_quiz_by_code` (anon), `join_quiz_session` (também matricula o aluno na turma), `quiz_state` (visão do aluno, sem gabarito antes da revelação), `quiz_answer`, `quiz_control` (`start`, `reveal`, `next`, `finish`) e `finish_team_quiz` (idempotente).

**Login do aluno por RA:**
- O Supabase Auth exige e-mail, então o RA vira um e-mail técnico `<ra>@aluno.classone.app` (`src/lib/studentAuth.ts`; domínio configurável em `VITE_STUDENT_EMAIL_DOMAIN`).
- São duas telas: `/login` (professor, e-mail) e `/aluno/login` (aluno, RA). Por baixo, `signIn` ainda converte RA em e-mail técnico (`loginToEmail`).
- O cadastro grava `full_name`, `ra` e `account_type: 'student'` no metadata.
- **Requisito no servidor:** confirmação de e-mail desligada no Auth (`GOTRUE_MAILER_AUTOCONFIRM=true`). Sem isso, o aluno não consegue entrar.
- O papel `student` vale para conta de aluno mesmo sem turma (`AuthContext.role`).

**Situação:** as migrações 2 a 6 ainda não foram aplicadas em nenhum banco. O projeto Supabase antigo era gerenciado pelo Lovable e não está mais em uso. Elas serão aplicadas no banco próprio (VPS).

**Dependência de Supabase:** o SQL usa `auth.users` e `auth.uid()`, e o front usa supabase-js (auth, `from`, `rpc`). Daí duas opções:
- Supabase self-hosted na VPS: funciona como está.
- PostgreSQL puro: vai precisar de uma API e de autenticação próprias. O acesso a dados está concentrado em `classService`, `attendanceService`, `quizService` e `AuthContext`; trocar essas camadas é o caminho.

Os tipos gerados (`src/integrations/supabase/types.ts`) não incluem as tabelas novas. Por isso os services usam `const db = supabase as any`. Regenere os tipos quando o banco estiver de pé.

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
- **Quiz de equipes**:
  - Cada equipe aposta e responde V ou F.
  - O botão "Exibir resposta" só habilita quando todas as equipes ativas apostaram e responderam (`revealResult`).
  - Ao revelar, abre um modal claro com fundo desfocado, mostrando VERDADEIRO ou FALSO e a justificativa.

- **Quiz ao vivo** (`src/lib/liveQuizService.ts`), só para quiz ligado a turma:
  - Atualização por polling (1,5–2 s), não realtime, para funcionar em qualquer Postgres/Supabase.
  - O resultado vira uma atividade fechada (`kind` de quiz) com uma entrega por aluno. Assim entra sozinho em notas, XP e ranking. Essas linhas não abrem editor nem correção.
  - **Por equipe**: o professor monta as equipes na sala (busca por nome/RA na lista da turma, "Distribuir alunos") ou os alunos leem o QR da equipe. O jogo roda no telão como antes. Nota da equipe = pontos ÷ pontos da vencedora × nota máxima.
  - **Impostor** (flag por partida na sala, um por equipe, escolhido pelo professor):
    - só o professor sabe quem é: o celular do aluno não recebe essa informação (`quiz_state` não devolve `is_impostor`);
    - na sala, que costuma estar projetada, as marcações ficam ocultas até o professor clicar em "Escolher impostores";
    - a equipe dele venceu → só o impostor fica sem nota (zero); o resto da equipe recebe a nota normal;
    - a equipe dele não venceu → o impostor recebe a nota máxima;
    - regra confirmada pelo usuário. O impostor é revelado no resultado final (selo "impostor").
  - No quiz por equipe, o celular do aluno serve só para entrar na equipe; as perguntas são acompanhadas no telão.
  - **Individual**: sem cores de equipe. O enunciado fica no telão; o celular mostra só VERDADEIRO/FALSO. Cerca de 60 s por pergunta (configurável); no fim revela a resposta e cada aluno vê se acertou. Nota = acertos ÷ perguntas × nota máxima.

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
- O Workbox pré-carrega o app (fallback de navegação para `index.html`) e guarda as fontes do Google em cache. Chamadas ao Supabase não são cacheadas.
- `src/lib/pwa.ts` captura o `beforeinstallprompt`, chamado no `main.tsx`. `InstallAppBanner`, na home do aluno:
  - mostra o botão "Instalar app" (Android, Chrome e Edge) ou o passo a passo do Safari (iOS);
  - pode ser fechado (`localStorage` `classone.installDismissed`).
- No dev o service worker fica desligado. Para testar, use `npm run build` e depois `npm run preview`.

## Deploy (VPS)

- `Dockerfile`: build com node 20 (com `VITE_SUPABASE_*` como build args), servido por nginx 1.27.
- `nginx.conf`:
  - fallback de SPA;
  - cache longo em `/assets/`;
  - `no-cache` no resto, inclusive `sw.js` e manifest, para o PWA atualizar.
- A integração com a hospedagem (domínio, HTTPS, banco) ainda será feita. HTTPS é obrigatório para o PWA instalar.

## Como testar sem banco

Sem banco no ar, as telas foram conferidas com um mock injetado no navegador. Ele não é versionado:
- substitui `supabase.from`, `supabase.rpc` e `supabase.auth` por dados em memória;
- dispara `SIGNED_IN` com `supabase.auth._notifyAllSubscribers`;
- muda de rota com `history.pushState` + `popstate`, sem recarregar a página.

Para recriar: arquivo temporário em `public/`, carregado por `<script>` e apagado depois.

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

## Pendências conhecidas

- Aplicar as migrações no banco próprio e regenerar `types.ts`.
- Credenciais do primeiro usuário (professor) e vínculo dele ao tenant em `tenant_members`: ainda não definidos.
- O `.env` antigo continua no histórico do Git. Trocar as chaves se ainda estiverem em uso.
- `StudentsPanel` (aba Alunos) ainda não mostra o RA; a lista com RA fica na aba Chamada.
- Recuperação de senha do aluno: sem e-mail real, precisa de um caminho pelo professor ou gestor (ex.: redefinir a senha por RPC administrativa). Ainda não existe.
- O RA é único na plataforma inteira (vira o e-mail técnico). Se houver várias instituições com RAs repetidos, prefixar com a instituição.

## Itens adiados (não implementar até o usuário retomar o assunto)

### Tipos de instituição: ensino superior × escola/colégio

Separar o produto por tipo de instituição (tenant):

- **Ensino superior**: o modelo atual, que é o que o usuário vai usar.
  - O professor cria as próprias turmas.
  - O aluno entra sozinho pelo QR Code, com nome completo e RA.
  - A chamada é opcional.
- **Escola/colégio** (ensino fundamental e médio, inclusive estadual): outra forma de adoção, com gestão centralizada pela instituição.
  - **Cadastro da instituição** com uma pessoa gestora (administrador da instituição).
  - O gestor cadastra **professores** e **alunos** (cadastro por professor e por aluno, não só autoatendimento por QR Code).
  - Os professores criam quizzes e atividades e controlam as notas dessas atividades.
  - **Lista de chamada obrigatória**, com um **painel de presenças**: frequência computada por aluno, turma e período.
  - Papel de **monitor**: nas escolas há monitores que organizam e acompanham a presença dos alunos. Eles precisam de acesso ao controle de presença, sem necessariamente gerenciar conteúdo ou notas.

Pontos de partida no código atual:
- `tenants` / `tenant_members.role` podem receber o tipo de instituição e os papéis `admin`, `teacher` e `monitor`.
- `attendance_sessions` / `attendance_records` já cobrem a chamada.
- Faltariam:
  - o painel consolidado de presenças;
  - as telas de gestão (cadastro de professores, alunos e turmas pelo gestor);
  - as regras de RLS por papel.
