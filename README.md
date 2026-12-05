# Class One

Plataforma de sala de aula com turmas, atividades com nota automática, quadro de notas por período, chamada e gamificação (quiz por equipes com apostas e quiz ao vivo).

Front em React (Vite) e API própria em Node (Hono) sobre PostgreSQL. Um único processo serve a API (`/api`) e o front.

## Desenvolvimento

Requisitos: Node.js 22.18+ (usa TypeScript nativo do Node) e um PostgreSQL 15+.

```sh
cp .env.example .env        # DATABASE_URL e JWT_SECRET
npm install
npm run dev:api             # API na porta 3000 (aplica as migrações ao subir)
npm run dev                 # front na porta 8080, com /api encaminhado para a API
```

Primeiro professor (pede a senha no terminal):

```sh
node --env-file=.env server/scripts/create-teacher.ts professor@escola.com.br "Nome do Professor"
```

## Banco de dados

As migrações ficam em `server/db/migrations` e são aplicadas automaticamente, em ordem, quando a API sobe (tabela `schema_migrations`).

## Deploy

```sh
docker build -t classone .
docker run -d -p 3000:3000 \
  -e DATABASE_URL=postgres://usuario:senha@host:5432/classone \
  -e JWT_SECRET=$(openssl rand -hex 32) \
  --name classone classone
```

Use HTTPS na frente (proxy reverso) para o cookie de sessão seguro e para o PWA poder ser instalado.
