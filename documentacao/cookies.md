# Cookies do projeto

## Onde está o código

```
backend/cookies/sessao.js              cria, lê e apaga o cookie de sessão; checagem de origem (CSRF)
frontend/cookies/sessao.js             faz o fetch enviar o cookie à API; Sessao.encerrar() para o "Sair"
frontend/cookies/cookies-aviso.js      aviso de cookies (LGPD) e API CookiesAviso
frontend/cookies/cookies-aviso.css     visual do aviso
```

(O frontend e o backend ficam em pastas separadas porque o servidor só entrega ao navegador o que está dentro de `frontend/`.)

## Cookies usados

| Cookie | Tipo | Quem cria | Para que serve | Dura |
|---|---|---|---|---|
| `sessao` | essencial | servidor (`backend/cookies/sessao.js`) | mantém o login (é o mesmo JWT do login) | 2 horas |
| `cookies_consentimento` | essencial | navegador (`frontend/cookies/cookies-aviso.js`) | guarda a escolha feita no aviso de cookies | 180 dias |
| `email_lembrado` | preferência (opcional) | navegador (`frontend/cliente/login/login.js`) | preenche o e-mail na tela de login | 30 dias |

Além dos cookies, o **carrinho** fica no `localStorage` e o estado do login (`perfil`, `permissoes`, `cliente`) no `sessionStorage`.

## Cookie de sessão (`sessao`)

- Criado em `POST /login` e renovado em `POST /login/trocar-perfil`. Apagado em `POST /login/sair`.
- Atributos: `HttpOnly` (o JavaScript não lê), `SameSite=Lax` (não vai em requisições de outros sites), `Max-Age=7200` e `Secure` quando `COOKIE_SECURE=1` ou `NODE_ENV=production`.
- Os middlewares `authMiddleware.autenticar` e `autenticarCliente` aceitam o token **no cabeçalho `Authorization: Bearer`** (como antes) **ou no cookie**. O cabeçalho tem prioridade.
- O navegador só envia o cookie à API (porta 3001) porque `frontend/cookies/sessao.js` coloca `credentials: 'include'` em todo `fetch` para a API, e o `cors` do servidor usa `credentials: true`.
- Proteção contra CSRF: quando a requisição que altera dados (POST/PUT/PATCH/DELETE) se autentica **só pelo cookie**, o cabeçalho `Origin` precisa ter o mesmo host da API (ex.: `localhost:5500` → `localhost:3001`) ou estar em `CORS_ORIGENS`. Senão a resposta é 403.

## Aviso de cookies (LGPD)

- `frontend/cookies/cookies-aviso.js` + `cookies-aviso.css`, incluídos em todas as telas do cliente.
- Aparece na primeira visita com "Somente essenciais", "Personalizar" e "Aceitar todos". Depois fica um botão **Cookies** no canto da tela para mudar a escolha.
- Cookies essenciais não precisam de consentimento. Os de preferências só são gravados se a pessoa permitir; ao revogar, `email_lembrado` é apagado.
- Marcar **"Lembrar meu e-mail"** no login conta como autorização para o cookie de preferências.

## Variáveis do `backend/.env`

- `COOKIE_SECURE=1` em produção com HTTPS.
- `CORS_ORIGENS=https://meusite.com` para liberar outro site (opcional).
