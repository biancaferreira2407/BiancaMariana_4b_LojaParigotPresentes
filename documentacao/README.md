# 🎁 Parigot Presentes — Sistema de Loja e Gerenciamento

Sistema web completo para a loja de presentes **Parigot Presentes** (Campo Mourão – PR). Reúne duas áreas no mesmo projeto:

- **Loja virtual (cliente):** vitrine de produtos, carrinho, compra com PIX/cartão, acompanhamento de pedidos, devoluções, avaliações e conta do cliente.
- **Painel administrativo (funcionário):** cadastros (produtos, categorias, pessoas, cargos…), pedidos, estoque, promoções, devoluções, relatórios e notificações, com **permissões por cargo**.

---

## 📑 Sumário

1. [Tecnologias](#-tecnologias)
2. [Acesso rápido (usuário coringa)](#-acesso-rápido-usuário-coringa)
3. [Pré-requisitos](#-pré-requisitos)
4. [Instalação passo a passo](#-instalação-passo-a-passo)
5. [Configuração do `.env`](#-configuração-do-env)
6. [Como usar a loja (cliente)](#-como-usar-a-loja-cliente)
7. [Como usar o painel administrativo](#-como-usar-o-painel-administrativo)
8. [Permissões por cargo](#-permissões-por-cargo)
9. [Status de pedidos e pagamentos](#-status-de-pedidos-e-pagamentos)
10. [Frete, PIX e imagens](#-frete-pix-e-imagens)
11. [Segurança, sessão e cookies](#-segurança-sessão-e-cookies)
12. [API (rotas principais)](#-api-rotas-principais)
13. [Banco de dados](#-banco-de-dados)
14. [Estrutura de pastas](#-estrutura-de-pastas)
15. [Solução de problemas](#-solução-de-problemas)
16. [Limitações conhecidas](#-limitações-conhecidas)

---

## 🛠 Tecnologias

| Camada | Tecnologia |
|---|---|
| Front-end | HTML5, CSS3, JavaScript (Fetch API) |
| Back-end | Node.js (≥ 18), Express.js |
| Banco de dados | PostgreSQL |
| Autenticação | JWT (`jsonwebtoken`) + cookie de sessão `HttpOnly` |
| E-mails | `nodemailer` (Gmail) |
| Upload/Imagens | `multer` + `sharp` |
| Outros | `cors`, `dotenv`, `pg`, `nodemon` (desenvolvimento) |

Ferramentas sugeridas: Visual Studio Code, pgAdmin 4, Git/GitHub.

Serviço externo usado: **ViaCEP** (consulta automática de endereço pelo CEP).

---

## ⚡ Acesso rápido (usuário coringa)

Existe um usuário com **acesso total** ao sistema, usado para testes e avaliação:

| Campo | Valor |
|---|---|
| **E-mail** | `biancamariana2009@gmail.com` |
| **Senha** | `300606` |

Esse usuário:

- é **funcionário com cargo de Gerente**, que possui **todos os 12 módulos** do painel liberados (pedidos, cargos, pessoas, clientes, funcionários, formas de pagamento, categorias, unidades de medida, produtos, devoluções, estoque e promoções);
- também é **cliente**, então pode **comprar na loja** e usar a área "Minha conta";
- ao entrar, o sistema pergunta com qual perfil deseja continuar (**Administrador** ou **Cliente**). Depois é possível **trocar de perfil** sem digitar a senha de novo.

---

## 📋 Pré-requisitos

- [Node.js](https://nodejs.org/) **18 ou superior** (confira com `node -v`)
- [PostgreSQL](https://www.postgresql.org/) em execução (recomendado: pgAdmin 4 para executar o script)
- Navegador atualizado
- (Opcional) Conta Gmail com **senha de app** para o envio de e-mails — ou use o modo de teste (veja o `.env`)
- Acesso à internet para a consulta de CEP (ViaCEP)

---

## 🚀 Instalação passo a passo

### 1. Obter o projeto

```bash
git clone URL_DO_REPOSITORIO
cd NOME_DA_PASTA_DO_PROJETO
```

Ou extraia o arquivo `.zip` e abra a pasta no terminal.

### 2. Criar o banco de dados

No pgAdmin 4 (ou `psql`), crie o banco:

```sql
CREATE DATABASE parigot_presentes;
```

Conecte-se a ele e **execute o arquivo inteiro**:

```text
documentacao/DW_proj_4bim.sql
```

Esse é o **script único consolidado**: cria todas as tabelas, índices, módulos de menu, permissões dos cargos e dados de exemplo (pessoas, produtos, pedidos, promoções, avaliações etc.).

> ⚠️ O script **apaga e recria** as tabelas. Não execute em um banco que contenha dados que você queira manter.

Em seguida, confira se o e-mail do usuário coringa no banco é `biancamariana2009@gmail.com` (o script grava `biancamariana@gmail.com`). Se for preciso, corrija com:

```sql
UPDATE pessoa
   SET email_pessoa = 'biancamariana2009@gmail.com'
 WHERE cpf_pessoa = '12381980903';
```

### 3. Configurar o `.env`

Dentro de `backend/`, copie o modelo e preencha:

```bash
cp backend/.env.example backend/.env
```

(No Windows: copie `backend/.env.example` e renomeie a cópia para `.env`.)

Detalhes de cada variável na [próxima seção](#-configuração-do-env).

### 4. Instalar as dependências

Na **pasta raiz** do projeto (onde está o `package.json`):

```bash
npm install
```

Isso instala tudo o que o projeto usa: `express`, `pg`, `cors`, `dotenv`, `jsonwebtoken`, `multer`, `nodemailer`, `sharp` e `nodemon`.

### 5. Iniciar o servidor

```bash
npm start
```

Para desenvolvimento, com reinício automático a cada alteração:

```bash
npm run dev
```

No terminal você deve ver algo como:

```text
🚀 Servidor executando na porta 3001
✅ Banco de Dados parigot_presentes conectado com sucesso!
```

Ao iniciar, o servidor também **cria automaticamente tabelas auxiliares** que ainda não existirem (histórico de movimentações, comentários, notificações, endereços, estoque, promoções, recuperação de senha etc.) e roda um **diagnóstico do ambiente**, avisando no terminal se o banco, o JWT ou o e-mail estiverem mal configurados.

### 6. Abrir o sistema

Com o servidor rodando, acesse:

```text
http://localhost:3001
```

O `index.html` redireciona para a **vitrine da loja** (`frontend/cliente/dashboard/dashboard.html`). O painel administrativo é acessado fazendo login com uma conta de funcionário.

> Você também pode abrir o front-end pelo **Live Server** do VS Code, mas o servidor Node e o PostgreSQL precisam continuar rodando.

---

## ⚙ Configuração do `.env`

Arquivo: `backend/.env` (modelo em `backend/.env.example`). **Não envie esse arquivo a terceiros nem ao GitHub** — ele contém senhas.

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DB_HOST` | Sim | Servidor do PostgreSQL (ex.: `localhost`) |
| `DB_PORT` | Sim | Porta do PostgreSQL (padrão `5432`) |
| `DB_NAME` | Sim | Nome do banco (ex.: `parigot_presentes`) |
| `DB_USER` | Sim | Usuário do PostgreSQL (ex.: `postgres`) |
| `DB_PASSWORD` | Sim | Senha do PostgreSQL |
| `JWT_SECRET` | Sim | Texto longo e aleatório que assina o login |
| `PORT` | Não | Porta do servidor (padrão `3001`) |
| `EMAIL_USER` | Para e-mails | Gmail que envia os códigos e avisos |
| `EMAIL_APP_PASSWORD` | Para e-mails | **Senha de app** do Gmail (não a senha normal) |
| `EMAIL_MODO_TESTE` | Não | `1` = não envia e-mails; os códigos aparecem **no terminal** |
| `FRETE_BASE`, `FRETE_POR_KM`, `FRETE_FATOR_ROTA`, `FRETE_MINIMO`, `FRETE_MAXIMO` | Não | Parâmetros do cálculo de frete (veja [Frete](#-frete-pix-e-imagens)) |
| `COOKIE_SECURE` | Não | `1` em produção com HTTPS |
| `CORS_ORIGENS` | Não | Outros sites autorizados a chamar a API, separados por vírgula |

Exemplo:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=parigot_presentes
DB_USER=postgres
DB_PASSWORD=sua_senha_do_banco

JWT_SECRET=cole_aqui_um_texto_longo_e_aleatorio
EMAIL_USER=seu_email@gmail.com
EMAIL_APP_PASSWORD=senha_de_app_do_gmail
EMAIL_MODO_TESTE=1

PORT=3001
```

Para gerar um `JWT_SECRET` seguro:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 💡 Testando sem Gmail

Defina `EMAIL_MODO_TESTE=1`. Nenhum e-mail será enviado e os **códigos de confirmação** (cadastro, primeiro acesso e "esqueci minha senha") aparecem no **terminal onde o servidor está rodando**. O usuário coringa **não** precisa disso para entrar.

---

## 🛍 Como usar a loja (cliente)

### Vitrine
- Navegue pelos produtos, filtre por **categoria** e use a **busca** (ignora acentos e maiúsculas: "cafe" encontra "Café").
- Produtos **sem estoque** aparecem como **Esgotado** e não podem ser adicionados ao carrinho.
- Clicar em **Parigot Presentes** abre a apresentação da loja com o endereço (Rua Eucalipto, nº 64, Conjunto Parigot de Souza, Campo Mourão – PR).
- Promoções vigentes aparecem nos produtos participantes; a vitrine mostra a **média de avaliações** de cada produto.

### Criar conta
1. Clique no ícone de conta → **Criar conta**.
2. Informe nome (somente letras), CPF, data de nascimento, e-mail, senha (6 a 50 caracteres) e **CEP** — rua, bairro, cidade e UF são preenchidos automaticamente; informe só o número.
3. Um **código de 6 dígitos** é enviado por e-mail (ou aparece no terminal em modo de teste). Digite-o para confirmar.
4. Você é levado ao login com o e-mail já preenchido.

> A loja atende **somente Campo Mourão – PR** (CEPs 87300-000 a 87319-999).

### Login
- Informe e-mail e senha. A opção **"Lembrar meu e-mail"** usa um cookie opcional.
- Se a conta foi criada pelo administrador e **ainda não tem senha**, o sistema leva ao **primeiro acesso**: um código é enviado por e-mail e você cria sua própria senha.
- **Esqueci minha senha:** envia um código (validade de 10 minutos, 5 tentativas) para você definir uma nova senha.
- Quem é cliente **e** funcionário escolhe o perfil ao entrar.

### Comprar
1. Adicione produtos ao **carrinho** (o botão mostra o total de itens; o carrinho fica salvo no navegador).
2. Escolha **entrega** ou retirada e o endereço (o frete é calculado automaticamente).
3. Escolha a **forma de pagamento** na tela de revisão.
   - **PIX:** é exibido o **QR Code** e o **PIX Copia e Cola**.
   - **Cartão (crédito/débito):** preencha os dados na própria tela.
4. Clique em **Concluir pedido**. Em entregas para presente, é possível informar o **nome do destinatário**; o pedido gera um **código de verificação** para a confirmação da entrega.
5. Depois do PIX, use **Avisar pagamento** para notificar a loja.

### Acompanhar e gerenciar pedidos
- **Meus pedidos:** veja status do pagamento e do pedido.
- **Cancelar** um pedido (a loja pode aceitar ou recusar) e **responder** a pedidos de cancelamento feitos pela loja.
- **Confirmar entrega** e **confirmar estorno** quando aplicável.
- **Notificações:** avisos sobre mudanças nos seus pedidos.
- **Devoluções:** consulte suas devoluções registradas.

### Avaliações
Clientes logados podem dar de **1 a 5 estrelas** e escrever até 1.500 caracteres por produto. Cada cliente mantém **uma avaliação por produto** (enviar outra atualiza a anterior). O público vê apenas a média e a quantidade; os textos aparecem só para a administração.

### Minha conta
Edite seus dados pessoais, gerencie **vários endereços** (com cálculo de frete por endereço) e troque de perfil (se for funcionário).

---

## 🧑‍💼 Como usar o painel administrativo

**Entrada:** faça login em `frontend/cliente/login/login.html` com uma conta de funcionário e escolha o perfil **Administrador**. Você cai no **menu** (`frontend/admin/menu/menu.html`), que mostra apenas os módulos liberados para o seu cargo. O botão **Sair** encerra a sessão.

### Módulos

| Módulo | O que faz |
|---|---|
| **Produtos** | CRUD de produtos: nome, descrição, preço, categoria, unidade de medida e **várias imagens** (definir imagem principal, excluir). Não é possível excluir produto que já esteja em pedidos. |
| **Estoque** | Resumo, lista de produtos, **movimentações** (entrada/saída/ajuste), definição de **estoque mínimo** e histórico. |
| **Pedidos → Novo pedido** | Venda no balcão: cliente (ou "Usuário 0 – Venda na Loja"), funcionário, produtos, quantidades, formas de pagamento e conferência do total. Verifica estoque e o desconta ao finalizar. |
| **Pedidos → Pedidos realizados** | Lista e busca (ID, cliente, data) com detalhes de produtos, valores e pagamentos. |
| **Pedidos → Gerenciar pedidos** | **Confirmar pagamento** (ou desfazer), **atualizar status**, **solicitar/retirar cancelamento** e **registrar estorno**. |
| **Devoluções** | Registra devoluções por motivo **Pessoal** ou **Defeito** e ajusta o estoque conforme o motivo. |
| **Cargos** | CRUD de cargos e escolha dos **módulos** que cada cargo pode acessar. |
| **Pessoas** | CRUD de pessoas por CPF, com endereço via CEP. Pode marcar como **Funcionário** (cargo, salário, comissão) e/ou **Cliente** (renda, data de cadastro). A senha **não** é definida pelo admin: a pessoa cria no primeiro acesso. |
| **Categorias** | CRUD de categorias (com imagem). |
| **Unidades de medida** | CRUD de unidades (sigla/ID). |
| **Formas de pagamento** | CRUD das formas aceitas em pedidos. |
| **Promoções** | Cria promoções com período de vigência e produtos participantes. |
| **Relatórios** | **Histórico de movimentações** (quem fez o quê e quando; sem senhas) e **ranking de produtos mais vendidos** (somente pagamentos confirmados e sem devolução). Também exibe as avaliações dos clientes. |
| **Notificações** | Avisos para a equipe (ex.: pagamento informado pelo cliente). |

### Dicas de uso
- Campos de **nome** aceitam apenas letras e espaços e formatam a primeira letra de cada palavra.
- CPF, IDs e quantidades aceitam só dígitos; valores monetários aceitam casas decimais.
- Ao digitar o **CEP** no cadastro de pessoa, o endereço é preenchido automaticamente (apenas Campo Mourão – PR).
- As permissões são lidas do banco **a cada requisição**: alterar o cargo vale na hora e funcionário excluído perde o acesso.

---

## 🔐 Permissões por cargo

O funcionário só acessa os módulos marcados no **cargo** dele (tabela `cargo_has_tabela`, editada na tela **Cargos**). Cargo sem módulos = menu vazio com aviso. Tentativas sem permissão recebem **HTTP 403**.

**Módulos existentes:** `pedidos`, `cargos`, `pessoas`, `clientes`, `funcionarios`, `formas_pagamento`, `categorias`, `unidade_medida`, `produtos`, `devolucoes`, `estoque`, `promocoes`.

**Cargos que já vêm com permissões no script:**

| Cargo | Acesso |
|---|---|
| **Gerente** (id 2) — *inclui o usuário coringa* | Todos os 12 módulos |
| **Diretor** (id 10) | Todos os 12 módulos |
| Demais cargos (Vendedor, Caixa, Supervisor, Atendente, Repositor, Conferente, Assistente, Auxiliar, Vendedor online) | Nenhum módulo até que sejam marcados na tela **Cargos** |

Para dar acesso a outro funcionário: entre como coringa → **Cargos** → edite o cargo desejado → marque os módulos → salve.

---

## 🔄 Status de pedidos e pagamentos

- **Pagamento:** `Não confirmado` → `Confirmado`
- **Pedido:** `Não confirmado` → `Em andamento` → `Pedido pronto` → `Entregue`

Fluxo típico de uma compra online:

1. Cliente conclui o pedido (pagamento **Não confirmado**).
2. Cliente paga o PIX e usa **Avisar pagamento** → a equipe recebe uma notificação.
3. Funcionário confere no extrato do banco e usa **Confirmar pagamento**.
4. Funcionário atualiza o status até **Pedido pronto**.
5. Cliente (ou a loja) conclui como **Entregue**, usando o código de verificação.

---

## 🚚 Frete, PIX e imagens

### Frete
- **Campo Mourão – PR:** taxa fixa de **R$ 6,00**.
- Demais localidades (quando configuradas): `FRETE_BASE + (km × FRETE_POR_KM)`, limitado entre `FRETE_MINIMO` e `FRETE_MAXIMO` e arredondado para cima em R$ 0,50. Os km são a distância em linha reta × `FRETE_FATOR_ROTA`. É uma **estimativa da loja**, não uma cotação de transportadora.
- O **endereço de entrega é lido do cadastro** do cliente autenticado; o servidor ignora qualquer endereço enviado pelo navegador.

### PIX
- Gera **PIX Copia e Cola** (BR Code/EMV, com CRC16) e **QR Code** com o valor validado pelo servidor.
- Para trocar chave, favorecido ou cidade, edite apenas `CONFIG_PIX` no início de `frontend/cliente/pix/pix.js`.
- O PIX estático **não avisa o sistema** quando é pago: a confirmação é **manual**, pelo extrato do banco.

### Imagens
- Ficam em `imagens/` (imagens gerais e de categorias) e `imagens/imagensProdutos/<id_produto>/` (fotos dos produtos).
- O upload é validado: somente imagens, limite de **5 MB** e ID numérico (evita caminhos maliciosos). As imagens são processadas com `sharp`.
- Um produto pode ter **várias imagens**, com uma principal.

---

## 🛡 Segurança, sessão e cookies

- **Login:** JWT válido por **2 horas**, enviado no cabeçalho `Authorization: Bearer` **ou** no cookie `HttpOnly` `sessao`.
- **CSRF:** requisições que alteram dados e se autenticam só por cookie precisam vir da mesma origem (ou de `CORS_ORIGENS`).
- **Rotas administrativas** exigem token de funcionário e o módulo do cargo (`exigirModulo`). Rotas públicas: listar produtos/categorias/unidades, cadastro, login, recuperação de senha, promoções vigentes e avaliações públicas.
- **Aviso de cookies (LGPD):** aparece na primeira visita (*Somente essenciais*, *Personalizar*, *Aceitar todos*) e depois fica o botão **Cookies** para mudar a escolha.

| Cookie | Tipo | Finalidade | Duração |
|---|---|---|---|
| `sessao` | Essencial | Mantém o login | 2 horas |
| `cookies_consentimento` | Essencial | Guarda a escolha do aviso | 180 dias |
| `email_lembrado` | Preferência (opcional) | Preenche o e-mail no login | 30 dias |

O carrinho fica no `localStorage`; o estado do login (perfil, permissões) no `sessionStorage`. Detalhes em `documentacao/cookies.md`.

---

## 🔌 API (rotas principais)

Base: `http://localhost:3001`. 🔓 = pública · 🔑 = exige login · 👤 = exige perfil cliente · 🏷 = exige módulo do cargo.

| Grupo | Rotas |
|---|---|
| **Login** | `POST /login` 🔓 · `POST /login/sair` · `GET /login/permissoes` 🔑 · `GET /login/perfis` 🔑 · `POST /login/trocar-perfil` 🔑 |
| **Cadastro** | `POST /cadastro/cliente` · `POST /cadastro/confirmar` · `POST /cadastro/reenviar-codigo` 🔓 |
| **Senha** | `POST /esqueci-senha/solicitar` · `/verificar` · `/redefinir` 🔓 |
| **Conta** | `GET/PUT /conta` 🔑 |
| **Produto** | `GET /produto/listar` 🔓 · `GET/POST/PUT/DELETE /produto[/:id]` 🏷`produtos` · `POST /produto/:id/imagens` · `DELETE /produto/:id/imagens/:idImagem` · `PUT /produto/:id/imagens/:idImagem/principal` |
| **Categoria** | `GET /categoria/listar` 🔓 · CRUD 🏷`categorias` · `POST/DELETE /categoria/:id/imagem` |
| **Unidade de medida** | `GET /unidade_medida/listar` 🔓 · CRUD 🏷`unidade_medida` |
| **Cargo** | `GET /cargo/listar` · `GET /cargo/modulos` · CRUD |
| **Forma de pagamento** | `GET /forma_pagamento/listar` · CRUD |
| **Pessoa / Cliente / Funcionário** | `/pessoa`, `/cliente`, `/funcionario` (CRUD completo, 🔑 admin) |
| **Endereço** | `GET /endereco/cep/:cep` · `/endereco/meus` 👤 (CRUD + `/:id/frete`) · `/endereco/pessoa/:cpf` 🏷 (CRUD + frete) · `POST /endereco/frete` 🏷 |
| **Pedido (cliente)** | `POST /pedido/validar-carrinho` · `POST /pedido/validar-pagamento` 👤 · `POST /pedido` 👤 · `GET /pedido/meus-pedidos` 👤 · `POST /pedido/:id/avisar-pagamento` · `/cancelar` · `/responder-cancelamento` · `/confirmar-entrega` · `/confirmar-estorno` 👤 · `GET /pedido/minhas-notificacoes` 👤 |
| **Pedido (admin)** | `POST /pedido/admin` · `GET /pedido` · `GET /pedido/:id` · `PATCH /pedido/:id/confirmar-pagamento` · `/status` · `/desfazer-confirmacao` · `POST /pedido/:id/solicitar-cancelamento` · `/retirar-cancelamento` · `PATCH /pedido/:id/estorno-realizado` 🏷`pedidos` |
| **Devolução** | `GET /devolucao/minhas-devolucoes` 👤 · CRUD + `/pedidos-disponiveis` 🏷`devolucoes` |
| **Estoque** | `GET /estoque/resumo` · `/produtos` · `/movimentacoes` · `POST /estoque/movimentar` · `PUT /estoque/minimo/:id` 🏷`estoque` |
| **Promoção** | `GET /promocao/vigentes` 🔓 · CRUD 🏷`promocoes` |
| **Comentário** | `GET /comentario/avaliacoes` 🔓 · `POST /comentario` 👤 · `GET /comentario/admin` 🏷`pedidos` |
| **Relatórios** | `GET /relatorios/historico` · `GET /relatorios/ranking-produtos` 🏷`pedidos` |
| **Notificações** | `GET /notificacao` · `/nao-lidas` · `PATCH /notificacao/lidas` · `PATCH /notificacao/:id/lida` |

Arquivos estáticos: `/imagens/*` e o conteúdo de `frontend/`.

---

## 🗄 Banco de dados

**Script principal:** `documentacao/DW_proj_4bim.sql` (único e consolidado — use este em um banco novo).

**Tabelas:** `cargo`, `tabelas_card_menu`, `cargo_has_tabela`, `pessoa`, `endereco`, `frete_localidade`, `cliente`, `funcionario`, `forma_pagamento`, `categoria`, `unidade_medida`, `produto`, `imagens`, `promocao`, `promocao_produto`, `pedido`, `pedido_has_produto`, `pagamento`, `pagamento_has_forma_pagamento`, `devolucoes`, `devolucao_has_produto`, `notificacao_admin`, `recuperacao_senha`, `cadastro_pendente`, `historico_movimentacao`, `comentarios`, `movimentacao_estoque`.

**Relações principais**
- `cliente` e `funcionario` referenciam `pessoa` (uma pessoa pode ser as duas coisas);
- `funcionario` → `cargo`; `cargo` ↔ `tabelas_card_menu` via `cargo_has_tabela` (permissões);
- `produto` → `categoria` e `unidade_medida`; `imagens` → `produto`;
- `pedido` → cliente e funcionário; `pedido_has_produto` liga pedidos a produtos;
- `pagamento` → pedido; `pagamento_has_forma_pagamento` liga pagamentos às formas de pagamento;
- `devolucoes` / `devolucao_has_produto` → pedidos e produtos;
- `pessoa` com CPF `0` = **"Usuário 0 (Venda na Loja)"**, cliente padrão para vendas de balcão.

**Diagrama:** `documentacao/Mapa de Tabelas Parigot Presentes.png`.

**Migrações** (`documentacao/migracao_*.sql`): servem **apenas para bancos antigos** que precisam ser atualizados. Em banco novo, o script consolidado já inclui tudo.

### Dados de exemplo úteis para testes

| Pessoa | E-mail | Senha | Perfil / cargo |
|---|---|---|---|
| **Bianca Mariana** (coringa) | `biancamariana2009@gmail.com`* | `300606` | Funcionária (Gerente, todos os módulos) + cliente |
| Quétima da Silva | `quetimareis@gmail.com` | `dhiellys123` | Funcionária (Diretor, todos os módulos) |
| Berola | `berola@gmail.com` | `12345` | Cliente |
| Alice Reis | `online@gmail.com` | `abc123` | Cliente |

\* após ajustar o e-mail no banco (veja o passo 2 da [instalação](#-instalação-passo-a-passo)).

---

## 📁 Estrutura de pastas

```text
.
├── backend/
│   ├── controllers/        # Regras de negócio de cada módulo
│   ├── routes/             # Rotas Express
│   ├── middlewares/        # Autenticação, permissões e histórico de movimentações
│   ├── cookies/            # Cookie de sessão e proteção CSRF
│   ├── utils/              # Frete, CEP, e-mail, estoque, promoções, diagnóstico etc.
│   ├── database.js         # Conexão com o PostgreSQL
│   ├── server.js           # Inicialização do servidor
│   └── .env(.example)      # Configurações
├── frontend/
│   ├── cliente/            # Loja: dashboard, login, cadastro, carrinho, pagamento, conta, notificações…
│   ├── admin/              # Painel: menu, produto, estoque, pedido, devolução, cargo, pessoa, promoção, relatórios…
│   ├── cookies/            # Aviso de cookies e sessão no navegador
│   └── tema.css, sessao.js, enderecos.js, combobox-pesquisavel.js …
├── imagens/                # Imagens do sistema e imagensProdutos/<id>/
├── documentacao/           # Scripts SQL, migrações, diagrama e cookies.md
├── MUDANCAS.md             # Histórico de alterações e correções
├── index.html              # Redireciona para a vitrine
└── package.json
```

---

## 🧰 Solução de problemas

| Sintoma | Causa provável / solução |
|---|---|
| `FALHA NA CONEXÃO COM O BANCO DE DADOS` | Confira `DB_*` no `.env`. Código `28P01` = usuário/senha errados; `3D000` = banco não existe; `ECONNREFUSED` = PostgreSQL desligado. |
| "E-mail ou senha incorretos" com o coringa | O e-mail no banco ainda é `biancamariana@gmail.com`. Rode o `UPDATE` do passo 2 da [instalação](#-instalação-passo-a-passo). |
| Menu admin vazio | O cargo do funcionário não tem módulos. Entre como coringa e marque-os em **Cargos**. |
| Não chega e-mail de código | Configure `EMAIL_USER`/`EMAIL_APP_PASSWORD` (senha de app do Gmail) ou use `EMAIL_MODO_TESTE=1` e leia o código no terminal. |
| "Sessão inválida ou expirada" | O login dura 2 horas; entre novamente. Verifique também se `JWT_SECRET` está preenchido. |
| 403 "Origem da requisição não permitida" | Front-end aberto em outro endereço. Use `http://localhost:3001` ou inclua a origem em `CORS_ORIGENS`. |
| Vitrine não carrega / erro de tabela | Execute o `DW_proj_4bim.sql` completo; a tabela `comentarios` precisa existir. |
| "Só atendemos Campo Mourão - PR" | O CEP está fora da faixa 87300-000 a 87319-999. |
| Imagens não aparecem | Confira se a pasta `imagens/` está na raiz e se o servidor foi iniciado pela raiz do projeto. |
| `npm install` falha no `sharp` | Use Node 18+ e rode `npm install` novamente com internet ativa. |
| Porta 3001 em uso | Altere `PORT` no `.env` ou encerre o processo que a utiliza. |

---

## ⚠ Limitações conhecidas

- **Senhas em texto puro** no banco (`senha_pessoa`). Recomenda-se migrar para hash (bcrypt/scrypt) antes de qualquer uso real.
- O **PIX é estático**: a confirmação do pagamento é manual.
- O pagamento por cartão **não** passa por operadora real (é uma simulação do fluxo).
- Atendimento restrito a **Campo Mourão – PR**.
- O arquivo `.env` **não deve** ser versionado nem compartilhado; troque senhas que já tenham sido expostas.

---

## 📝 Histórico de alterações

Veja `MUDANCAS.md` para o detalhamento das correções e melhorias feitas ao longo do projeto.

---

**Projeto:** Parigot Presentes — desenvolvido por **Bianca Mariana Reis Ferreira**.
Contato: `biancamariana2009@gmail.com`
