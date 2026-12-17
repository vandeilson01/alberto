# Alberto

Sistema de vendas, estoque e financeiro para o Alberto, com React, Express, tRPC, Drizzle ORM e PostgreSQL no Supabase. O acesso é feito com usuário e senha locais; o cancelamento de vendas fica restrito ao administrador.

- `pnpm dev`: inicia o servidor local na porta padrão 3000.
- `pnpm build` / `pnpm start`: compila e inicia o servidor Node local.
- `pnpm build:vercel`: compila a versão para o Vercel.
- `pnpm db:migrate`: aplica as migrações PostgreSQL em `drizzle/postgres`.
- `pnpm db:seed`: insere os cadastros iniciais informados.
- `pnpm check` / `pnpm test`: verifica tipos e executa os testes.

Para configurar o Supabase e publicar no Vercel, siga [VERCEL.md](./VERCEL.md). Não inclua credenciais em arquivos versionados ou no ZIP.
