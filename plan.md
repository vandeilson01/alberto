# Plano do sistema Alberto

## Escopo e arquitetura

Aplicação web de gestão para vendas de bebidas, estoque e financeiro, usando React, Express, tRPC, Drizzle e PostgreSQL hospedado no Supabase. A UI terá navegação para Visão geral, Vendas, Estoque/Produtos, Entradas, Clientes, Vendedores, Fornecedores e Financeiro. O backend tRPC fará validação e persistência; operações de compra e venda atualizarão estoque, movimentos e contas a receber de forma consistente. Valores monetários serão armazenados em centavos inteiros; movimentos e vendas guardarão snapshots de preço/custo para preservar histórico.

O banco permanece a fonte persistente compartilhada pelo Preview e publicação. Preparar migrações aditivas e seed idempotente dos cadastros entregues. Não sobrescrever alterações posteriores em inicializações. Quantidades recebidas como `cx 170 und` serão tratadas como 170 unidades iniciais; valores `8,00`, `7,00` e `12,00` como preços de venda unitários. O custo de estoque inicial não foi informado e permanecerá ausente até cadastro pelo usuário; por isso o lucro só será computado para itens com custo conhecido. Entradas posteriores de fornecedor registrarão o custo real em um novo lote; o estoque será consumido pelo lote mais antigo (FIFO), sem atribuir custo às unidades iniciais desconhecidas. Cadastros iniciais: produtos Skol (170; R$ 8,00), Brahma (170; R$ 8,00), Amstel (165; R$ 8,00), Antarctica (180; R$ 8,00), Brahma Duplo Malte (180; R$ 8,00), Devassa (136; R$ 7,00), Heineken (240; R$ 12,00) e Stella (240; R$ 12,00); clientes Zélia, Maria da Torre, Selma e Cândido; vendedores Alberto, Andressa e Silvana. Unidades de estoque e preço serão explícitas e editáveis.

Vendas relacionam cliente e vendedor, incluem uma ou mais linhas, forma (Pix, boleto ou crédito), condição (à vista/a prazo), vencimento e situação financeira. Pix à vista será quitado no registro; boleto/crédito poderão ficar pendentes, com baixa parcial ou total e histórico de recebimentos. Entradas relacionam fornecedor, data e linhas com quantidade/custo. Ajustes manuais serão registrados como movimentos, sem apagar histórico. O resumo mostra valor vendido/recebido, recebíveis em aberto, saldo de estoque pelo custo conhecido e lucro bruto calculável (venda menos custo capturado); custos/despesas gerais não fornecidos não serão inventados.

Autenticação: manter o fluxo de login e sessão do template Manus OAuth fornecido, sem criar autenticação paralela ou dados fictícios. O usuário poderá adaptar o acesso mais tarde; rotas de negócio usarão procedures protegidas.

Estrutura principal: `drizzle/schema.ts` e novas migrações para cadastros, compras, vendas, pagamentos e movimentos; `server/db.ts` para consultas de persistência; routers tRPC separados por área; `client/src/pages/Home.tsx` como shell/dashboard e componentes React reutilizáveis para tabelas, formulários e navegação. `public/manus-routes.json` documentará as rotas usadas.

## Design

Estilos possíveis (probabilidades de cauda): (1) painel mercantil contemporâneo, contraste grafite/creme com verde-lima de ação — 0,04; (2) caderno de armazém vintage, papel quente e tipografia editorial — 0,07; (3) glassmorphism azul elétrico, cartões translúcidos e brilho — 0,09. Escolha: painel mercantil contemporâneo.

- **Movimento de design:** painel operacional contemporâneo inspirado em sinalização de pequenos distribuidores e sistemas de caixa bem desenhados.
- **Princípios:** informação escaneável; ações frequentes em primeiro plano; números com hierarquia; estado e risco visíveis sem ruído.
- **Filosofia de cor:** base creme clara e grafite para leitura confiável; verde-lima como assinatura para ação, margem e confirmação; âmbar/vermelho apenas para vencimentos e estoque baixo.
- **Paradigma de layout:** navegação lateral compacta e área de trabalho ampla; dashboard com resumo horizontal e listas de atividade, sem centralizar tudo num grid genérico.
- **Elementos de assinatura:** marcador verde em valores positivos; etiquetas de estado em formato cápsula; linhas divisórias e títulos que lembram etiquetas de estoque.
- **Interação:** registro rápido por diálogos/formulários; validação junto ao campo; confirmação clara antes de gravar; filtros de busca por nome, data e situação.
- **Animação:** transições curtas de 150–220 ms em abertura de painéis, foco e confirmação; sem animação contínua em números ou gráficos.
- **Tipografia:** sistema sans-serif de alta legibilidade; títulos 24–30 px, métricas 26–32 px semibold e texto de tabela 13–15 px; valores monetários alinhados e com formato pt-BR.
- **Essência da marca:** gestão prática para uma operação local de bebidas, com estoque e dinheiro conectados; personalidade direta, confiável e ágil.
- **Voz da marca:** títulos curtos e concretos. Exemplos: “Seu estoque, sem surpresa.” e “Lance a venda. O saldo se atualiza.”
- **Wordmark/logo:** “alberto” em minúsculas, com um pequeno monograma geométrico formado por duas caixas empilhadas, evocando produto e registro sem usar ícone genérico de gráfico.
- **Cor de marca:** verde-lima profundo `#4C7A32`, equilibrado com grafite `#202820` e fundo creme `#F7F8F3`.

## Entrega

Implementar persistência e fluxo principal de cadastros, entradas, vendas, recebimentos, estoque e visão financeira. Validar tipos, migrações/seed, compilação, inicialização do serviço e resposta HTTP; salvar o trabalho no checkpoint canônico do projeto. Não publicar sem pedido explícito.


Regras adicionais solicitadas: cada produto terá preço de venda por unidade e por caixa; a caixa tem 24 unidades, e o saldo do estoque continua sendo contado em unidades. Como não foram informados preços de caixa separados, a carga inicial calcula o preço da caixa como preço unitário × 24, sem desconto presumido; os dois valores ficam editáveis. As formas aceitas são Dinheiro, Pix, Boleto e Crédito. Uma venda pode dividir o total em vários pagamentos com valores próprios; venda à vista precisa estar totalmente quitada, enquanto a prazo guarda número de parcelas e primeiro vencimento, permite pagamento inicial e controla o saldo recebido/pendente. A edição de venda recalcula itens e preço, estorna o estoque anterior e consome FIFO novamente na mesma transação, mantém os recebimentos existentes e não permite que o total fique abaixo do valor recebido.
