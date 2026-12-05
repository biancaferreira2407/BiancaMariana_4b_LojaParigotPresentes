# Mudanças feitas após o prazo

Projeto: **Parigot Presentes** (loja virtual com área do cliente e painel administrativo).

Este documento lista o que foi criado ou alterado depois da data de entrega. As mudanças estão em três grupos: novos módulos, melhorias em módulos existentes e o visual.

---

## 1. Resumo

| # | Mudança | Tipo |
|---|---------|------|
| 1 | Promoções | Novo módulo |
| 2 | Histórico de movimentações | Novo módulo |
| 3 | Avaliações (comentários) | Novo módulo |
| 4 | Controle de estoque | Novo módulo |
| 5 | Imagem de categoria | Melhoria |
| 6 | Mais de uma imagem por produto | Melhoria |
| 7 | Cancelamento de pedido (com estorno) | Melhoria |
| 8 | Novo CSS em todo o projeto | Visual |

Todas as tabelas e colunas novas são criadas automaticamente quando o servidor inicia (`CREATE TABLE IF NOT EXISTS` e `ADD COLUMN IF NOT EXISTS`). Os scripts da pasta `documentacao/` são opcionais, para quem preferir aplicar as mudanças à mão.

---

## 2. Novos módulos

### 2.1 Promoções

Permite à loja criar descontos percentuais por período e aplicá-los a produtos escolhidos.

**Banco de dados**
- `promocao`: nome, descrição, `desconto_percentual` (maior que 0 e no máximo 90), `data_inicio`, `data_fim` e `ativa`. Há uma regra garantindo que a data final não seja anterior à inicial.
- `promocao_produto`: liga cada promoção aos produtos que participam (relação muitos-para-muitos).
- Novo módulo `promocoes` no menu do admin. Os cargos que já gerenciavam categorias passaram a gerenciar promoções.

**Backend**
- Rotas em `/promocao`:
  - `GET /vigentes`: pública, usada pela vitrine para mostrar o desconto.
  - `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`: restritas ao admin com permissão no módulo `promocoes`.
- Arquivos: `promocaoController.js`, `promocaoRoutes.js` e `utils/promocao.js`.

**Frontend**
- Tela de administração em `frontend/admin/promocao/`.
- Na vitrine do cliente, o produto em promoção mostra um selo com o desconto (por exemplo, `-20%`).

Script opcional: `migracao_promocoes.sql`.

### 2.2 Histórico de movimentações

Registra quem alterou o quê no sistema, para consulta e auditoria.

**Como funciona**
- O middleware `registrarMovimentacao.js` observa todas as requisições `POST`, `PUT`, `PATCH` e `DELETE` feitas por um usuário autenticado.
- Só grava quando a operação terminou com sucesso (status abaixo de 400).
- Cada registro guarda o CPF de quem fez, a descrição (por exemplo, "Atualizou uma informação em produto / 5"), o método, a rota e a data e hora.
- Senhas, tokens e o corpo das requisições **não** são armazenados.

**Banco de dados**
- Tabela `historico_movimentacao`, com índices por data e por CPF.

Script opcional: `migracao_historico_comentarios.sql`.

### 2.3 Avaliações

O cliente avalia os produtos que comprou com nota e comentário.

**Regras**
- Nota de 1 a 5.
- Texto de 1 a 1500 caracteres.
- Cada cliente avalia cada produto uma única vez (restrição `uq_comentario_cliente_produto`).
- Se o cliente ou o produto for excluído, as avaliações dele são removidas junto.

**Backend**
- Rotas em `/comentario`:
  - `GET /avaliacoes`: pública.
  - `POST /`: apenas cliente logado.
  - `GET /admin`: listagem para a equipe da loja.
- A listagem de produtos agora devolve também `media_avaliacao` e `qtd_avaliacoes`.

**Banco de dados**
- Tabela `comentarios`.

### 2.4 Controle de estoque

Dá visibilidade e histórico ao estoque, que antes era só uma quantidade no produto.

**Banco de dados**
- Nova coluna `produto.estoque_minimo_produto` (padrão 5), usada para alertar estoque baixo.
- Tabela `movimentacao_estoque`: produto, tipo, quantidade, estoque anterior e posterior, motivo, CPF, pedido relacionado e data e hora.
- Tipos de movimentação: `entrada`, `saida`, `ajuste`, `venda`, `devolucao`, `cadastro` e `cancelamento`.
- Novo módulo `estoque` no menu. Quem já acessava produtos passou a acessar estoque.

**Backend**
- Rotas em `/estoque` (admin):
  - `GET /resumo`
  - `GET /produtos`
  - `GET /movimentacoes`
  - `POST /movimentar`
  - `PUT /minimo/:id`
- As vendas, devoluções e cancelamentos de pedido passam a gerar movimentações automaticamente.

**Frontend**
- Tela em `frontend/admin/estoque/`.

Script opcional: `migracao_estoque.sql`.

---

## 3. Melhorias em módulos existentes

### 3.1 Imagem de categoria

Cada categoria agora pode ter uma foto, exibida na vitrine.

- Nova coluna `categoria.imagem_extensao`.
- Arquivo salvo em `imagens/imagensCategoria/<id_categoria>.<extensao>`.
- No envio, o servidor converte a imagem para JPEG, com fundo branco para PNG transparente, no máximo 1920 px no maior lado, e sem recortar.
- Enviar uma nova foto substitui a anterior.
- Rotas:
  - `POST /categoria/:id/imagem`
  - `DELETE /categoria/:id/imagem`
- A listagem `GET /categoria/listar` devolve o campo `imagem` com o endereço da foto, ou `null` se a categoria não tiver foto.
- Ao iniciar, o servidor procura os arquivos da pasta e preenche `imagem_extensao` das categorias que já têm foto.

### 3.2 Mais de uma imagem por produto

Antes, cada produto tinha uma única imagem. Agora pode ter até 10.

- Nova tabela `imagens` (`id_imagem`, `id_produto`, `extensao`, `ordem`).
- Arquivos em `imagens/imagensProdutos/<id_produto>/<id_imagem>.<extensao>`. O nome do arquivo é o id da linha na tabela.
- A imagem de **menor `ordem`** é a principal e aparece na vitrine.
- No envio, cada imagem é convertida para JPEG, no máximo 1000 px no maior lado, com limite de 10 por produto.
- Rotas:
  - `POST /produto/:id/imagens`: envia uma ou várias imagens.
  - `DELETE /produto/:id/imagens/:idImagem`: exclui uma imagem.
  - `PUT /produto/:id/imagens/:idImagem/principal`: define a imagem principal.
- A listagem de produtos devolve a lista `imagens` com `id_imagem` e `url` de cada uma.
- A página de detalhe do produto mostra miniaturas para trocar a imagem em destaque. Se uma imagem falhar ao carregar, aparece a silhueta padrão.
- O servidor migra as imagens do formato antigo (`imagens/<id>.jpeg`) e sincroniza os arquivos da pasta com a tabela `imagens` ao iniciar.

Script opcional: `migracao_imagens.sql` (também há `migracao_imagens_cores_tamanhos.sql` e `remover_cores_tamanhos.sql`).

### 3.3 Cancelamento de pedido

Fluxo completo de cancelamento, com devolução ao estoque e estorno do valor.

**Cancelamento pelo cliente**
- O cliente cancela sozinho enquanto o pagamento ainda **não foi confirmado** pela loja.
- Depois da confirmação, o cancelamento por conta própria é bloqueado, e o cliente é orientado a falar com a loja.
- Os itens voltam ao estoque (movimentação do tipo `cancelamento`) e a loja é notificada.

**Cancelamento pela loja**
- A loja pode **solicitar** o cancelamento, informando o motivo (mínimo de 3 caracteres).
- O cliente precisa **aceitar ou recusar**. A loja também pode retirar a solicitação.
- Depois que o cliente aceita, a loja tem **24 horas** para fazer o estorno.
- A loja registra que o estorno foi feito, e o cliente confirma que recebeu.

**Banco de dados**
- Novas colunas na tabela de pedidos: `cancelamento_status`, `cancelamento_origem`, `cancelamento_motivo`, `cancelamento_solicitado_em`, `cancelamento_resposta_em`, `estorno_status`, `estorno_prazo`, `estorno_realizado_em` e `estorno_confirmado_em`.

**Rotas em `/pedido`**

| Quem | Rota | Ação |
|------|------|------|
| Cliente | `POST /:id/cancelar` | Cancela o pedido antes da confirmação do pagamento |
| Cliente | `POST /:id/responder-cancelamento` | Aceita ou recusa o pedido da loja |
| Cliente | `POST /:id/confirmar-estorno` | Confirma que recebeu o estorno |
| Cliente | `POST /:id/confirmar-entrega` | Confirma a entrega |
| Loja | `POST /:id/solicitar-cancelamento` | Pede o cancelamento ao cliente |
| Loja | `POST /:id/retirar-cancelamento` | Retira o pedido de cancelamento |
| Loja | `PATCH /:id/estorno-realizado` | Registra que o estorno foi feito |

Arquivo principal: `pedidoAcoesController.js`.

---

## 4. Visual: CSS reescrito

Todo o CSS do projeto foi alterado para dar uma identidade visual única às duas áreas.

- **Temas compartilhados:**
  - `frontend/tema.css`: base do site.
  - `frontend/admin/tema-crud.css`: telas de cadastro do admin.
  - `frontend/admin/tema-loja.css`: partes do admin com visual de loja.
- **Área do cliente:** `dashboard`, `login`, `cadastro`, `carrinho`, `conta`, `esqueciSenha` e `notificacoes`. O `dashboard.css` é o maior, com cerca de 1.800 linhas.
- **Painel administrativo:** `menu`, `produto`, `pessoa`, `unidade_medida`, `estoque`, `promocao`, `devolucao`, `relatorios` e `notificacoes`.
- **Aviso de cookies:** `cookies-aviso.css`.

---

## 5. Onde cada coisa está

| Mudança | Backend | Frontend |
|---------|---------|----------|
| Promoções | `controllers/promocaoController.js`, `routes/promocaoRoutes.js`, `utils/promocao.js` | `admin/promocao/` |
| Histórico | `middlewares/registrarMovimentacao.js` | (consulta pelo admin) |
| Avaliações | `controllers/comentarioController.js`, `routes/comentarioRoutes.js` | `cliente/dashboard/` |
| Estoque | `controllers/estoqueController.js`, `routes/estoqueRoutes.js`, `utils/estoque.js` | `admin/estoque/` |
| Imagens (categoria e produto) | `utils/produtoMidia.js`, `controllers/categoriaController.js`, `controllers/produtoController.js` | `admin/categoria/`, `admin/produto/`, `cliente/dashboard/` |
| Cancelamento | `controllers/pedidoAcoesController.js`, `routes/pedidoRoutes.js` | `admin/pedido/`, `cliente/dashboard/` |
| CSS | n/a | `tema.css`, `admin/tema-*.css` e os CSS de cada tela |

---

## 6. Correção das imagens no banco

As imagens de categoria e de produto não apareciam porque o `DW_proj_4bim.sql` registrava ids e extensões diferentes dos arquivos reais, e o campo `imagem_extensao` das categorias ficava vazio.

A função `sincronizarArquivosComBanco` em `utils/produtoMidia.js` foi reescrita. Ao iniciar, ela:

1. Corrige produto e extensão de cada linha da tabela `imagens`, usando os arquivos em disco como referência.
2. Remove as linhas que apontam para arquivos inexistentes.
3. Preenche `categoria.imagem_extensao` a partir dos arquivos da pasta `imagensCategoria`.
