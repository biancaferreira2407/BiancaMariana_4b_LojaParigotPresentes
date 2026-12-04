// Regras compartilhadas dos endereços (tabela public.endereco): validação, gravação e texto para exibição.
const { consultarCep, limparCep } = require('./cep');
const erroNegocio = require('./erroNegocio');

const MAX_ENDERECOS_POR_PESSOA = 10;

function formatarCep(cep) {
    const d = limparCep(cep);
    return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

// Texto único do endereço (usado no pedido, que guarda uma "foto" do endereço no momento da compra).
function enderecoParaTexto(e) {
    const complemento = e.complemento ? ` - ${e.complemento}` : '';
    return `${e.rua}, ${e.numero}${complemento} - ${e.bairro}, ${e.cidade}/${e.estado} - CEP ${formatarCep(e.cep)}`;
}

// Valida os dados vindos do formulário e devolve o endereço pronto para gravar.
// Cidade, estado e código IBGE vêm SEMPRE do ViaCEP (o cliente não consegue forjá-los, e o frete depende deles).
// Rua e bairro vêm do ViaCEP; se o CEP não os trouxer (cidades pequenas com CEP único), valem os digitados.
async function validarEndereco(entrada) {
    const e = entrada || {};
    const cep = limparCep(e.cep);
    const numero = String(e.numero || '').trim();
    const complemento = String(e.complemento || '').trim();

    if (!/^\d{8}$/.test(cep)) throw erroNegocio('Informe um CEP válido com 8 números.');
    if (!numero) throw erroNegocio('Informe o número do endereço.');
    if (numero.length > 10) throw erroNegocio('O número do endereço deve ter no máximo 10 caracteres.');
    if (complemento.length > 60) throw erroNegocio('O complemento deve ter no máximo 60 caracteres.');

    const via = await consultarCep(cep);
    const rua = via.rua || String(e.rua || '').trim();
    const bairro = via.bairro || String(e.bairro || '').trim();

    if (!rua) throw erroNegocio('Informe a rua do endereço.');
    if (!bairro) throw erroNegocio('Informe o bairro do endereço.');
    if (!via.cidade || !/^[A-Z]{2}$/.test(via.estado)) throw erroNegocio('Não foi possível identificar a cidade e o estado deste CEP.');
    if (rua.length > 120 || bairro.length > 80) throw erroNegocio('Rua ou bairro ultrapassaram o limite de caracteres.');

    return { cep, rua, numero, complemento: complemento || null, bairro, cidade: via.cidade, estado: via.estado, codigo_ibge: via.codigo_ibge || null };
}

async function inserirEndereco(db, cpf, e) {
    const resultado = await db.query(
        `INSERT INTO public.endereco (pessoa_cpf_pessoa, cep, rua, numero, complemento, bairro, cidade, estado, codigo_ibge)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [cpf, e.cep, e.rua, e.numero, e.complemento, e.bairro, e.cidade, e.estado, e.codigo_ibge]
    );
    return resultado.rows[0];
}

module.exports = { validarEndereco, inserirEndereco, enderecoParaTexto, formatarCep, MAX_ENDERECOS_POR_PESSOA };
