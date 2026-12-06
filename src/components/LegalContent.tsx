import { ReactNode } from 'react';
import { LEGAL, TERMS_UPDATED } from '@/lib/legal';

const H = ({ children }: { children: ReactNode }) => <h2 className="mt-6 mb-2 font-display text-lg font-bold">{children}</h2>;
const P = ({ children }: { children: ReactNode }) => <p className="mb-3 text-sm leading-relaxed">{children}</p>;
const L = ({ items }: { items: ReactNode[] }) => (
  <ul className="mb-3 list-disc space-y-1 pl-5 text-sm leading-relaxed">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
);

const Contact = () => (
  <a href={`mailto:${LEGAL.contactEmail}`} className="font-semibold text-primary underline">{LEGAL.contactEmail}</a>
);

/** Termos de Uso (termo de adesão) da plataforma. */
export const TermsContent = () => (
  <article>
    <p className="text-xs text-muted-foreground">Versão de {TERMS_UPDATED}</p>
    <P>
      Estes Termos de Uso regulam o uso do {LEGAL.platform}, plataforma de apoio às aulas (turmas, atividades, notas,
      lista de chamada e quizzes). Ao criar sua conta e marcar a opção de aceite, você declara que leu, entendeu e concorda
      com estes termos e com a <a href="/privacidade" className="text-primary underline">Política de Privacidade</a>.
    </P>

    <H>1. Quem oferece o serviço</H>
    <P>A plataforma é mantida por {LEGAL.controller}. Contato: <Contact />.</P>

    <H>2. O serviço</H>
    <L items={[
      'O uso pelo aluno é gratuito. Não há cobrança, assinatura nem venda de dados.',
      'O professor cria turmas, atividades e quizzes, registra notas e presenças e acompanha o desempenho.',
      'O aluno entra nas turmas, responde atividades e quizzes e consulta notas, frequência e ranking da turma.',
      'O serviço pode mudar, ganhar ou perder funções e ficar indisponível por manutenção ou falhas técnicas.',
    ]} />

    <H>3. Sua conta</H>
    <L items={[
      'O aluno se cadastra com nome completo, RA (registro acadêmico) e senha. Não pedimos CPF, e-mail, endereço nem telefone.',
      'Informe dados verdadeiros: nome e RA são usados pelo professor para lançar suas notas e presenças.',
      'A senha é pessoal. Não a compartilhe. Você responde pelo que for feito com a sua conta.',
      'Se esquecer a senha, peça ao professor para redefini-la; depois troque-a em "Minha conta".',
      'Menores de 18 anos devem usar a plataforma com o conhecimento dos pais ou responsáveis. Menores de 12 anos só podem ter conta com o consentimento de um dos pais ou responsável (LGPD, art. 14).',
    ]} />

    <H>4. Regras de uso</H>
    <L items={[
      'Use a plataforma apenas para as atividades da sua turma.',
      'Não tente acessar contas, notas ou dados de outras pessoas, nem burlar a correção, os quizzes ou a chamada.',
      'Não envie conteúdo ofensivo, discriminatório ou ilegal.',
      'O descumprimento pode levar à suspensão ou exclusão da conta, sem prejuízo das regras da sua instituição de ensino.',
    ]} />

    <H>5. Notas e registros acadêmicos</H>
    <P>
      As notas e presenças registradas aqui apoiam o trabalho do professor. Os registros oficiais continuam sendo os do
      sistema da sua instituição de ensino. Em caso de divergência, fale com o professor.
    </P>

    <H>6. Professores e instituições</H>
    <P>
      O professor só vê os alunos das turmas da sua instituição e pode corrigir nome e RA, redefinir senha e trocar o aluno de
      turma. Todas essas ações ficam registradas no histórico (auditoria), que o aluno também pode consultar.
    </P>

    <H>7. Encerramento</H>
    <P>
      Você pode excluir sua conta a qualquer momento em "Minha conta". A exclusão apaga seus dados pessoais, matrículas,
      respostas, notas e presenças da plataforma, salvo o que a lei obrigar a guardar (veja a Política de Privacidade).
    </P>

    <H>8. Responsabilidade</H>
    <P>
      Trabalhamos para manter a plataforma segura e disponível, mas ela é oferecida sem garantia de funcionamento
      ininterrupto. Não nos responsabilizamos por perdas causadas por mau uso da conta, compartilhamento de senha ou falhas
      de conexão do usuário.
    </P>

    <H>9. Alterações e lei aplicável</H>
    <P>
      Estes termos podem ser atualizados. Quando isso acontecer, você verá o novo texto e precisará aceitá-lo para continuar
      usando a plataforma. Aplica-se a lei brasileira, em especial o Marco Civil da Internet (Lei 12.965/2014), a Lei Geral
      de Proteção de Dados (Lei 13.709/2018) e o Estatuto da Criança e do Adolescente (Lei 8.069/1990).
    </P>
  </article>
);

/** Política de Privacidade (LGPD). */
export const PrivacyContent = () => (
  <article>
    <p className="text-xs text-muted-foreground">Versão de {TERMS_UPDATED}</p>
    <P>
      Esta política explica quais dados pessoais o {LEGAL.platform} trata, por quê, com quem compartilha, como protege e
      quais são os seus direitos, conforme a Lei Geral de Proteção de Dados Pessoais (LGPD, Lei 13.709/2018).
    </P>

    <H>1. Controlador e encarregado</H>
    <P>
      Controlador: {LEGAL.controller}. Encarregado pelo tratamento de dados (art. 41): {LEGAL.controller}, pelo e-mail{' '}
      <Contact />. Use esse canal para dúvidas, pedidos e reclamações sobre seus dados.
    </P>

    <H>2. Dados que tratamos</H>
    <L items={[
      <><strong>Cadastro:</strong> nome completo, RA e senha (guardada apenas como resumo criptográfico; ninguém consegue ler a senha, nem nós).</>,
      <><strong>Vida acadêmica na plataforma:</strong> turmas em que você está, respostas às atividades, notas, presenças e faltas, participação e pontos em quizzes, XP, nível e conquistas.</>,
      <><strong>Registros de acesso e auditoria:</strong> data e hora de login e de alterações na conta, quem as fez e o endereço IP.</>,
      <><strong>Professores:</strong> nome, e-mail e senha (também criptografada), e a instituição a que pertencem.</>,
    ]} />
    <P>Não coletamos CPF, endereço, telefone, fotos, localização nem dados sensíveis (art. 5º, II).</P>

    <H>3. Para que usamos e com qual base legal</H>
    <L items={[
      <>Criar e manter sua conta, colocar você nas turmas e mostrar atividades, notas, frequência e ranking: <em>execução dos termos de uso que você aceitou</em> (art. 7º, V).</>,
      <>Permitir ao professor avaliar, registrar presença e acompanhar a turma: <em>legítimo interesse</em> do professor e da instituição na atividade de ensino (art. 7º, IX), sempre restrito ao necessário.</>,
      <>Guardar registros de acesso: <em>cumprimento de obrigação legal</em> (art. 7º, II; Marco Civil da Internet, art. 15).</>,
      <>Auditoria e segurança (prevenir fraude e acesso indevido): <em>legítimo interesse</em> e proteção do titular (art. 7º, IX).</>,
      <>Dados de crianças e adolescentes são tratados no seu melhor interesse (art. 14). Para menores de 12 anos é necessário o consentimento de um dos pais ou responsável.</>,
    ]} />
    <P>Não usamos seus dados para publicidade, não vendemos e não fazemos perfil comercial.</P>

    <H>4. Com quem compartilhamos</H>
    <L items={[
      'Professores das turmas em que você está e a instituição de ensino a que elas pertencem.',
      'Colegas da turma veem apenas seu nome e sua posição no ranking ou no quiz.',
      'Provedor de hospedagem (servidor onde a plataforma roda), apenas para guardar os dados, sob dever de sigilo.',
      'Autoridades, somente quando a lei ou uma ordem judicial exigir.',
    ]} />

    <H>5. Como protegemos</H>
    <L items={[
      'Senhas guardadas com bcrypt (resumo criptográfico com "sal"), nunca em texto legível.',
      'Sessão em cookie protegido (HttpOnly), que scripts da página não conseguem ler, válido por até 30 dias.',
      'Conexão criptografada (HTTPS) entre o seu aparelho e o servidor.',
      'Banco de dados com regras de acesso por usuário: cada pessoa só lê o que lhe cabe (aluno vê os próprios dados; professor, as turmas da sua instituição).',
      'Histórico (auditoria) de quem alterou dados de cada aluno, visível ao próprio aluno.',
      'Em caso de incidente de segurança relevante, avisaremos os afetados e a ANPD (art. 48).',
    ]} />

    <H>6. Por quanto tempo guardamos</H>
    <L items={[
      'Dados da conta e da vida acadêmica: enquanto a conta existir. Ao excluir a conta, eles são apagados.',
      'Registros de acesso: pelo menos 6 meses (Marco Civil, art. 15).',
      'O histórico de auditoria guarda o nome de quem fez cada ação, para prestação de contas, mesmo após a exclusão da conta.',
    ]} />

    <H>7. Seus direitos (art. 18)</H>
    <L items={[
      'Confirmar que tratamos seus dados e acessá-los: veja tudo em "Minha conta" e baixe uma cópia (portabilidade).',
      'Corrigir dados incompletos ou errados: altere seu nome em "Minha conta" ou peça ao professor (RA).',
      'Pedir anonimização, bloqueio ou eliminação de dados desnecessários, e excluir a conta.',
      'Saber com quem seus dados são compartilhados (item 4).',
      'Revogar o consentimento, quando ele for a base legal, e reclamar à Autoridade Nacional de Proteção de Dados (ANPD).',
    ]} />
    <P>Para qualquer pedido, escreva para <Contact />. Respondemos em até 15 dias.</P>

    <H>8. Cookies</H>
    <P>Usamos apenas o cookie de sessão, necessário para manter você conectado. Não usamos cookies de rastreamento ou de publicidade.</P>

    <H>9. Alterações</H>
    <P>Se esta política mudar, você verá a nova versão e precisará aceitá-la no próximo acesso.</P>
  </article>
);
