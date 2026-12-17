# Publicar o Alberto no Vercel com Supabase

O Alberto usa Supabase PostgreSQL como banco e autenticação local com usuário e senha. O login não depende do Manus nem do Supabase Auth. O cancelamento de vendas é protegido no servidor e fica disponível somente para o usuário com papel de administrador.

## 1. Criar ou selecionar o projeto Supabase

No painel do Supabase, abra **Connect** e copie a URI de **Shared Pooler → Transaction mode**. Substitua apenas o marcador da senha pela senha do banco. Se ela tiver caracteres especiais, codifique-os para URL.

Use a conexão do pooler transacional no runtime serverless do Vercel. Para migrações, configure também `DIRECT_URL` com a conexão direta do banco ou Shared Pooler em Session mode. O arquivo `drizzle.config.ts` usa `DIRECT_URL` e recorre a `DATABASE_URL` quando ela não está definida.

## 2. Criar ou atualizar o banco

Para um banco novo, use o SQL Editor do Supabase e execute `supabase-base.sql`. O arquivo cria as tabelas, habilita RLS sem políticas de acesso pela Data API, insere os cadastros iniciais informados e marca as migrações incluídas como aplicadas. Não o execute sobre uma base já preenchida.

Para um banco existente que já recebeu as migrações 0000 a 0003, execute `supabase-0004-sale-discount.sql` no SQL Editor antes de publicar esta versão. Depois aplique `supabase-0005-meia-caixa-pagamento-misto.sql` e `supabase-0006-quantidade-fracionada.sql`. Se ainda estiver na migração 0002, aplique primeiro `supabase-0003-auth-password-fee.sql` e depois a 0004. Se ainda não tiver a 0002, aplique também `supabase-cancelamento.sql` antes dessas duas. Como alternativa, configure localmente `DATABASE_URL` e `DIRECT_URL` e execute `pnpm db:migrate`.

Para criar uma base nova pelo terminal, copie `.env.example` para `.env`, preencha localmente as URLs do banco e execute `pnpm install --frozen-lockfile`, `pnpm db:migrate` e `pnpm db:seed`. Não rode migrações durante cada build do Vercel.

## 3. Publicar no Vercel

O Vercel não importa um ZIP de código-fonte diretamente pelo painel. Extraia o arquivo e, na pasta que contém `package.json`, execute `npx vercel@latest` pelo terminal. Para um novo deploy de produção depois de vincular o projeto, use `npx vercel@latest --prod`. Também é possível enviar o conteúdo extraído para um repositório e importá-lo em **New Project**, usando como diretório raiz a pasta com `package.json`.

A configuração seleciona Express e o comando `pnpm build:vercel`. Não troque por um build somente estático, pois o app precisa do backend. O estoque é armazenado em unidades físicas; a venda permite caixas de 24, 12, 8, 6 ou 4 unidades e quantidades de 0,5 caixa ou maiores. O preço por caixa é cadastrado no produto e a meia caixa é calculada proporcionalmente. As vendas aceitam desconto fixo em reais, limitado ao subtotal dos itens; o total considera subtotal menos desconto mais taxa financeira. Todas as áreas oferecem exportação em Excel `.xlsx` e impressão/salvamento em PDF pelo navegador.

Em **Project Settings → Environment Variables**, configure para Production e, se necessário, Preview:

- `DATABASE_URL`: URI do Supabase Shared Pooler em Transaction mode.
- `ALBERTO_ADMIN_USERNAME`: usuário do administrador; o padrão é `alberto`.
- `ALBERTO_ADMIN_PASSWORD`: defina uma senha forte e exclusiva.
- `ALBERTO_SESSION_SECRET`: segredo aleatório com pelo menos 32 caracteres para assinar as sessões.

`DIRECT_URL` é usada apenas no ambiente que executa migrações. Ela não é necessária no runtime Vercel. Os valores de usuário, senha e segredo ficam somente nas variáveis seguras do Vercel ou em `.env` local. Não os coloque no código nem no ZIP. Depois de alterar variáveis no Vercel, faça um novo deploy.

## 4. Acesso e cancelamento de vendas

No primeiro acesso, entre com o usuário e a senha configurados nas variáveis de ambiente. A aplicação cria/atualiza o administrador no banco. Depois, use **Alterar senha** na barra superior para gravar uma senha nova com pelo menos 10 caracteres; ela é armazenada como hash e passa a valer no login sem novo deploy. A API exige papel `admin` para cancelar ou excluir uma venda.

Ao cancelar, o sistema registra motivo, horário e administrador, repõe os itens no estoque e mantém a venda no histórico como cancelada. Ela deixa de compor o total vendido e o saldo em aberto. O administrador pode usar **Excluir** para apagar permanentemente uma venda cancelada e seus pagamentos e itens. O saldo já reposto e o histórico de movimentações ficam preservados. Valores recebidos não são devolvidos automaticamente.

## Se o deploy falhar

No Vercel, abra **Deployments → deployment com falha → Build Logs** e copie a primeira mensagem de erro com algumas linhas próximas. Apague senhas, tokens e URLs de banco antes de compartilhar. O `vercel.json` inclui a entrada Express; os logs ajudam a identificar problemas de configuração, conexão do banco ou build.


### Atualização para meia caixa e pagamento misto

Em bancos já existentes, execute `supabase-0005-meia-caixa-pagamento-misto.sql` no SQL Editor do Supabase. Meia caixa consome 12 unidades e usa metade do preço cadastrado para a caixa.

Para permitir quantidades fracionadas de caixa em bancos existentes, aplique também `supabase-0006-quantidade-fracionada.sql`.
