// Consulta e validação de CEP. Aceita CEPs de QUALQUER cidade do Brasil.
// Tenta o ViaCEP e, se ele estiver fora do ar ou lento, usa outros serviços gratuitos como reserva
// (antes, se o ViaCEP falhasse, nenhum cadastro era possível).
const erroNegocio = require('./erroNegocio');
const IBGE_CAMPO_MOURAO = '4104303';

function limparCep(cepBruto) {
    return String(cepBruto || '').replace(/\D/g, '');
}

const texto = valor => String(valor ?? '').trim();

// Cada provedor devolve null quando o CEP não existe nele.
const PROVEDORES = [
    {
        nome: 'ViaCEP',
        url: cep => `https://viacep.com.br/ws/${cep}/json/`,
        ler: d => (!d || d.erro) ? null : { rua: d.logradouro, bairro: d.bairro, cidade: d.localidade, estado: d.uf, codigo_ibge: d.ibge }
    },
    {
        nome: 'AwesomeAPI',
        url: cep => `https://cep.awesomeapi.com.br/json/${cep}`,
        ler: d => (!d || d.status === 404 || d.code === 'not_found' || !d.city) ? null : { rua: d.address, bairro: d.district, cidade: d.city, estado: d.state, codigo_ibge: d.city_ibge }
    },
    {
        nome: 'BrasilAPI',
        url: cep => `https://brasilapi.com.br/api/cep/v1/${cep}`,
        ler: d => (!d || !d.city) ? null : { rua: d.street, bairro: d.neighborhood, cidade: d.city, estado: d.state, codigo_ibge: '' }
    }
];

async function consultarProvedor(provedor, cep) {
    const resposta = await fetch(provedor.url(cep), { signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } });
    if (resposta.status === 404 || resposta.status === 400) return { respondeu: true, dados: null };
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    return { respondeu: true, dados: provedor.ler(await resposta.json()) };
}

// Retorna { cep, rua, bairro, cidade, estado, codigo_ibge } ou lança Error com mensagem amigável.
async function consultarCep(cepBruto) {
    const cep = limparCep(cepBruto);
    if (!/^\d{8}$/.test(cep)) throw erroNegocio('Informe um CEP válido com 8 números.');
    if (typeof fetch !== 'function') {
        console.error('Esta versão do Node.js não tem fetch. Atualize para o Node 18 ou mais novo.');
        throw erroNegocio('Não foi possível consultar o CEP agora. Tente novamente em instantes.');
    }

    let algumRespondeu = false;
    for (const provedor of PROVEDORES) {
        try {
            const { dados } = await consultarProvedor(provedor, cep);
            algumRespondeu = true;
            if (!dados) continue; // este serviço não conhece o CEP: tenta o próximo
            const resultado = {
                cep,
                rua: texto(dados.rua),
                bairro: texto(dados.bairro),
                cidade: texto(dados.cidade),
                estado: texto(dados.estado).toUpperCase(),
                codigo_ibge: texto(dados.codigo_ibge)
            };
            if (resultado.cidade && /^[A-Z]{2}$/.test(resultado.estado)) return resultado;
        } catch (erro) {
            console.warn(`Falha ao consultar o CEP no ${provedor.nome}: ${erro.message}`);
        }
    }

    if (algumRespondeu) throw erroNegocio('CEP não encontrado.');
    throw erroNegocio('Não foi possível consultar o CEP agora. Tente novamente em instantes.');
}

module.exports = { consultarCep, limparCep, IBGE_CAMPO_MOURAO };
