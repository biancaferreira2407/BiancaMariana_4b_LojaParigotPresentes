// Cálculo do frete de entrega.
//  - Campo Mourão - PR: taxa FIXA de R$ 6,00.
//  - Demais localidades: frete calculado pela distância entre a loja (Campo Mourão) e a cidade de destino.
//
// Fórmula (ajustável no .env):  frete = FRETE_BASE + (distância_km × FRETE_POR_KM), entre FRETE_MINIMO e FRETE_MAXIMO,
// arredondado para cima em R$ 0,50. É uma ESTIMATIVA da loja, não uma cotação de transportadora.
// A distância é a "linha reta" (Haversine) multiplicada por FRETE_FATOR_ROTA (estimativa do trajeto por estrada).
// As coordenadas da cidade vêm do OpenStreetMap (Nominatim); se não for possível obter, usa-se o centro aproximado do estado.
// O resultado de cada cidade fica guardado na tabela frete_localidade, para o valor ser sempre o mesmo e não depender da internet.
const { query } = require('../database');
const { IBGE_CAMPO_MOURAO } = require('./cep');
const erroNegocio = require('./erroNegocio');

const TAXA_CAMPO_MOURAO_CENTAVOS = 600;
const LOJA = { lat: -24.0463, lon: -52.3783 }; // Campo Mourão - PR

const numeroEnv = (nome, padrao) => {
    const texto = String(process.env[nome] ?? '').trim();
    if (texto === '') return padrao; // variável ausente ou vazia: vale o padrão (e não zero)
    const valor = Number(texto.replace(',', '.'));
    return Number.isFinite(valor) && valor >= 0 ? valor : padrao;
};
const FRETE_BASE = () => numeroEnv('FRETE_BASE', 12);          // R$ fixos de qualquer entrega fora da cidade
const FRETE_POR_KM = () => numeroEnv('FRETE_POR_KM', 0.05);    // R$ por km
const FRETE_FATOR_ROTA = () => numeroEnv('FRETE_FATOR_ROTA', 1.3);
const FRETE_MINIMO = () => numeroEnv('FRETE_MINIMO', 12);
const FRETE_MAXIMO = () => numeroEnv('FRETE_MAXIMO', 150);

// Centro aproximado de cada estado (plano B quando a cidade não é localizada).
const CENTRO_UF = {
    AC: [-9.0, -70.5], AL: [-9.6, -36.8], AP: [1.4, -51.8], AM: [-4.0, -64.0], BA: [-12.5, -41.7],
    CE: [-5.2, -39.3], DF: [-15.8, -47.9], ES: [-19.6, -40.6], GO: [-15.9, -49.8], MA: [-5.0, -45.3],
    MT: [-12.9, -56.1], MS: [-20.5, -54.8], MG: [-18.5, -44.6], PA: [-3.8, -52.0], PB: [-7.1, -36.8],
    PR: [-24.6, -51.6], PE: [-8.4, -37.9], PI: [-7.7, -42.7], RJ: [-22.2, -42.6], RN: [-5.8, -36.6],
    RS: [-29.6, -53.2], RO: [-10.9, -62.8], RR: [2.1, -61.4], SC: [-27.2, -50.5], SP: [-22.2, -48.8],
    SE: [-10.6, -37.4], TO: [-10.2, -48.3]
};

function haversineKm(lat1, lon1, lat2, lon2) {
    const rad = g => g * Math.PI / 180;
    const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(a));
}

async function geocodificarCidade(cidade, estado) {
    try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&city=${encodeURIComponent(cidade)}&state=${encodeURIComponent(estado)}`;
        const resposta = await fetch(url, {
            headers: { 'User-Agent': 'ParigotPresentes/1.0 (calculo-de-frete)', 'Accept-Language': 'pt-BR' },
            signal: AbortSignal.timeout(5000)
        });
        if (!resposta.ok) return null;
        const lista = await resposta.json();
        if (!Array.isArray(lista) || !lista.length) return null;
        const lat = Number(lista[0].lat), lon = Number(lista[0].lon);
        return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
    } catch (erro) {
        console.warn('Falha ao localizar a cidade para o frete:', erro.message);
        return null;
    }
}

async function garantirEstrutura() {
    await query(`CREATE TABLE IF NOT EXISTS public.frete_localidade (
        codigo_ibge VARCHAR(7) PRIMARY KEY,
        cidade VARCHAR(80) NOT NULL,
        estado CHAR(2) NOT NULL,
        distancia_km NUMERIC(8,1) NOT NULL,
        origem_distancia VARCHAR(20) NOT NULL,
        valor_frete NUMERIC(10,2) NOT NULL,
        calculado_em TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
}

function ehCampoMourao(endereco) {
    if (endereco.codigo_ibge) return String(endereco.codigo_ibge) === IBGE_CAMPO_MOURAO;
    const sem = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    return sem(endereco.cidade) === 'campo mourao' && String(endereco.estado || '').toUpperCase() === 'PR';
}

// Retorna { taxa_centavos, tipo: 'fixa' | 'calculada', distancia_km, descricao }
async function calcularFrete(endereco) {
    if (ehCampoMourao(endereco)) {
        return { taxa_centavos: TAXA_CAMPO_MOURAO_CENTAVOS, tipo: 'fixa', distancia_km: 0, descricao: 'Campo Mourão - taxa fixa' };
    }

    // O código IBGE (vindo do ViaCEP) identifica a cidade; sem ele não há como guardar o valor para reaproveitar.
    const chave = String(endereco.codigo_ibge || '').trim() || null;

    const guardado = chave
        ? await query('SELECT distancia_km, valor_frete FROM public.frete_localidade WHERE codigo_ibge = $1', [chave])
        : { rowCount: 0, rows: [] };
    if (guardado.rowCount) {
        return {
            taxa_centavos: Math.round(Number(guardado.rows[0].valor_frete) * 100), tipo: 'calculada',
            distancia_km: Number(guardado.rows[0].distancia_km), descricao: `${endereco.cidade}/${endereco.estado} - frete por distância`
        };
    }

    let origem = 'cidade';
    let ponto = await geocodificarCidade(endereco.cidade, endereco.estado);
    if (!ponto) {
        const centro = CENTRO_UF[String(endereco.estado).toUpperCase()];
        if (!centro) throw erroNegocio('Não foi possível calcular o frete para este endereço.');
        ponto = { lat: centro[0], lon: centro[1] };
        origem = 'estado';
    }

    const distancia = haversineKm(LOJA.lat, LOJA.lon, ponto.lat, ponto.lon) * FRETE_FATOR_ROTA();
    const bruto = Math.min(FRETE_MAXIMO(), Math.max(FRETE_MINIMO(), FRETE_BASE() + distancia * FRETE_POR_KM()));
    const valor = Math.ceil(bruto * 2) / 2; // sobe para o próximo R$ 0,50

    // Só guarda quando a cidade foi localizada de verdade (a estimativa por estado pode melhorar depois).
    if (origem === 'cidade' && chave) {
        await query(
            `INSERT INTO public.frete_localidade (codigo_ibge, cidade, estado, distancia_km, origem_distancia, valor_frete)
             VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (codigo_ibge) DO NOTHING`,
            [chave, endereco.cidade, String(endereco.estado).toUpperCase(), distancia.toFixed(1), origem, valor.toFixed(2)]
        );
    }
    return {
        taxa_centavos: Math.round(valor * 100), tipo: 'calculada', distancia_km: Number(distancia.toFixed(1)),
        descricao: `${endereco.cidade}/${endereco.estado} - frete por distância`
    };
}

module.exports = { calcularFrete, garantirEstrutura, ehCampoMourao, TAXA_CAMPO_MOURAO_CENTAVOS };
