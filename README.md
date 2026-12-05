# Class One

Plataforma de sala de aula com turmas, atividades com nota automática, quadro de notas por período e gamificação (quiz por equipes com apostas).

## Desenvolvimento

Requisitos: Node.js 20+ e npm.

```sh
cp .env.example .env   # preencha a URL e a chave do Supabase
npm install
npm run dev
```

## Banco de dados

As migrações SQL ficam em `supabase/migrations` e devem ser aplicadas em ordem no banco do Supabase usado pela aplicação.

## Build e deploy

Build estático:

```sh
npm run build   # gera ./dist
```

Com Docker (nginx servindo o build):

```sh
docker build \
  --build-arg VITE_SUPABASE_URL=https://seu-supabase.exemplo.com \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY=sua-chave-anon \
  -t classone .
docker run -d -p 8080:80 --name classone classone
```
