/*
 * Cookie de sessão do login.
 *
 * Depois de entrar, o servidor grava o mesmo token JWT em um cookie "sessao":
 *   - httpOnly  → o JavaScript da página NÃO consegue ler o cookie (protege contra roubo por XSS);
 *   - SameSite=Lax → o navegador não envia o cookie em requisições vindas de outros sites;
 *   - Secure (só em produção/HTTPS, com COOKIE_SECURE=1);
 *   - Max-Age de 2h, igual à validade do token.
 *
 * Nenhuma biblioteca extra é necessária: res.cookie()/res.clearCookie() já vêm no Express
 * e a leitura do cabeçalho "Cookie" é feita aqui.
 */

const NOME_COOKIE = 'sessao';
const DURACAO_MS = 2 * 60 * 60 * 1000; // igual ao expiresIn do JWT ('2h')

function opcoesCookie() {
    return {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.COOKIE_SECURE === '1' || process.env.NODE_ENV === 'production',
        path: '/'
    };
}

// Lê o cabeçalho "Cookie: a=1; b=2" e devolve { a: '1', b: '2' }.
function lerCookies(req) {
    const cabecalho = req.headers.cookie;
    const cookies = {};
    if (!cabecalho) return cookies;

    cabecalho.split(';').forEach(par => {
        const indice = par.indexOf('=');
        if (indice < 0) return;
        const nome = par.slice(0, indice).trim();
        let valor = par.slice(indice + 1).trim();
        if (valor.startsWith('"') && valor.endsWith('"')) valor = valor.slice(1, -1);
        try { valor = decodeURIComponent(valor); } catch (erro) { /* mantém o valor bruto */ }
        if (nome && !(nome in cookies)) cookies[nome] = valor;
    });
    return cookies;
}

// Procura o token da sessão: primeiro no cabeçalho Authorization (telas atuais) e, se não houver, no cookie.
// Devolve { token, origem: 'cabecalho' | 'cookie' } ou null.
function lerToken(req) {
    const cabecalho = req.headers.authorization;
    if (cabecalho && cabecalho.startsWith('Bearer ')) {
        const token = cabecalho.slice(7).trim();
        if (token) return { token, origem: 'cabecalho' };
    }

    const doCookie = lerCookies(req)[NOME_COOKIE];
    if (doCookie) return { token: doCookie, origem: 'cookie' };

    return null;
}

function definirCookieSessao(res, token) {
    res.cookie(NOME_COOKIE, token, { ...opcoesCookie(), maxAge: DURACAO_MS });
}

function limparCookieSessao(res) {
    res.clearCookie(NOME_COOKIE, opcoesCookie());
}

// Proteção contra CSRF para quem se autentica só pelo cookie: em requisições que alteram dados,
// o site de origem precisa ser o mesmo host da API (ex.: localhost:5500 → localhost:3001)
// ou estar listado em CORS_ORIGENS (separe por vírgula). Sem cabeçalho Origin (Postman, curl) segue normal.
function origemConfiavel(req) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;

    const origem = req.headers.origin;
    if (!origem) return true;

    const extras = String(process.env.CORS_ORIGENS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (extras.includes(origem)) return true;

    try {
        const hostDaOrigem = new URL(origem).hostname;
        const hostDaApi = String(req.headers.host || '').split(':')[0];
        return hostDaOrigem === hostDaApi;
    } catch (erro) {
        return false;
    }
}

module.exports = { NOME_COOKIE, lerCookies, lerToken, definirCookieSessao, limparCookieSessao, origemConfiavel };
