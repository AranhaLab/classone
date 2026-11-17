# Mestre do Quiz

Desenvolva uma plataforma web interativa que possibilite a criação de uma gamificação para aulas de Banco de Dados. A plataforma deve permitir:

Divisão da turma em 4 equipes. Cada equipe deve começar com 100 pontos.

Inserção de 30 notícias (ou afirmações). Cada notícia deve ser classificada como verdadeira ou falsa, com base nos três últimos tópicos das aulas teóricas.

Cada equipe deve apostar uma quantidade de pontos antes de cada rodada (ou seja, antes de responder se a notícia é verdadeira ou falsa). A aposta deve ser um valor entre 1 e a pontuação atual da equipe.

Após a aposta, a equipe indica se a afirmação é verdadeira ou falsa. Se acertar, a equipe recebe os pontos apostados; se errar, perde os pontos apostados.

A plataforma deve calcular a pontuação atual de cada equipe após cada rodada.

Ao final das 30 afirmações, a equipe com a maior pontuação é declarada vencedora.

A interface deve ser amigável, permitindo a visualização da pontuação de cada equipe, o histórico de apostas e respostas, e o ranking geral.

A plataforma deve permitir a inserção e edição das 30 afirmações pelo professor, com as respostas verdadeiras ou falsas já pré-definidas.

A plataforma deve ser responsiva, funcionando em diferentes dispositivos (desktop e mobile).

Desenvolva o sistema utilizando [inserir as tecnologias desejadas, como HTML, CSS, JavaScript, ou frameworks como React ou Vue.js].

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://mestredoquizz.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/af1df217-b729-4261-962b-aed027da782f).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
