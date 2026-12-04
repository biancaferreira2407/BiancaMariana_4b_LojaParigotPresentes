const { query } = require('../database');
const { normalizarTelefone, telefoneValido, MENSAGEM_TELEFONE } = require('../utils/telefone');
const { formatarNome, nomeValido, MENSAGEM_NOME } = require('../utils/nome');
const { validarEndereco, inserirEndereco, enderecoParaTexto } = require('../utils/endereco');
const { pool } = require('../database');



exports.listarPessoas = async (req, res) => {
  try {
    const result = await query(`SELECT p.cpf_pessoa, p.nome_pessoa, p.data_nascimento_pessoa, p.telefone_pessoa, p.email_pessoa,
              (p.senha_pessoa IS NULL) AS senha_pendente,
              COALESCE((SELECT json_agg(e ORDER BY e.id_endereco) FROM endereco e WHERE e.pessoa_cpf_pessoa = p.cpf_pessoa), '[]'::json) AS enderecos
         FROM pessoa p ORDER BY p.cpf_pessoa`);
    const pessoas = result.rows.map(p => ({ ...p, enderecos: p.enderecos.map(e => ({ ...e, texto: enderecoParaTexto(e) })) }));
    res.json({ sucesso: true, pessoas });
  } catch (error) {
    console.error('Erro ao listar pessoas:', error);
    res.status(500).json({ sucesso: false, mensagem: 'Erro interno do servidor' });
  }
};

exports.criarPessoa = async (req, res) => {
  try {
    const { cpf_pessoa, nome_pessoa, data_nascimento_pessoa, endereco, telefone_pessoa, email_pessoa } = req.body;

    // A senha NÃO é definida pelo admin: a própria pessoa cria no primeiro login, confirmando o código enviado ao e-mail.
    const nomeFormatado = formatarNome(nome_pessoa);
    if (!nomeFormatado || !nomeValido(nomeFormatado)) return res.status(400).json({ sucesso: false, mensagem: MENSAGEM_NOME });
    if (!nome_pessoa || !endereco || !telefone_pessoa || !email_pessoa) {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'Nome, email, telefone e endereço (CEP, rua, número, bairro, cidade e estado) são obrigatórios'
      });
    }

    const cpfLimpo = String(cpf_pessoa || '').replace(/\D/g, '');
    let enderecoValidado;
    try {
      enderecoValidado = await validarEndereco(endereco);
    } catch (erroEndereco) {
      if (!erroEndereco.negocio) throw erroEndereco;
      return res.status(400).json({ sucesso: false, mensagem: erroEndereco.message });
    }
    if (!/^\d{11}$/.test(cpfLimpo)) {
      return res.status(400).json({ sucesso: false, mensagem: 'O CPF deve conter exatamente 11 números.' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email_pessoa)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'Formato de email inválido'
      });
    }

    const telefone = normalizarTelefone(telefone_pessoa);
    if (!telefoneValido(telefone)) {
      return res.status(400).json({ sucesso: false, mensagem: MENSAGEM_TELEFONE });
    }

    const emailEmUso = await query('SELECT 1 FROM pessoa WHERE LOWER(email_pessoa) = LOWER($1)', [email_pessoa]);
    if (emailEmUso.rows.length > 0) {
      return res.status(400).json({ sucesso: false, mensagem: 'Este e-mail já está cadastrado' });
    }

    // Pessoa e primeiro endereço são gravados juntos: se um falhar, nenhum fica.
    const conexao = await pool.connect();
    try {
      await conexao.query('BEGIN');
      const result = await conexao.query(
        'INSERT INTO pessoa (cpf_pessoa, nome_pessoa, data_nascimento_pessoa, telefone_pessoa, senha_pessoa, email_pessoa) VALUES ($1, $2, $3, $4, NULL, $5) RETURNING cpf_pessoa, nome_pessoa, data_nascimento_pessoa, telefone_pessoa, email_pessoa',
        [cpfLimpo, nomeFormatado, data_nascimento_pessoa || null, telefone, email_pessoa]
      );
      await inserirEndereco(conexao, cpfLimpo, enderecoValidado);
      await conexao.query('COMMIT');
      res.status(201).json({ sucesso: true, pessoa: result.rows[0] });
    } catch (erroGravacao) {
      await conexao.query('ROLLBACK').catch(() => {});
      throw erroGravacao;
    } finally {
      conexao.release();
    }
  } catch (error) {
    console.error('Erro ao criar pessoa:', error);

    if (error.code === '23505') {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'CPF já está cadastrado'
      });
    }

    if (error.code === '23502') {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'Dados obrigatórios não fornecidos'
      });
    }

    res.status(500).json({ sucesso: false, mensagem: 'Erro interno do servidor' });
  }
};

exports.obterPessoa = async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();

    if (!id) {
      return res.status(400).json({ sucesso: false, mensagem: 'CPF inválido' });
    }

    const result = await query(
      'SELECT cpf_pessoa, nome_pessoa, data_nascimento_pessoa, telefone_pessoa, email_pessoa FROM pessoa WHERE cpf_pessoa = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ sucesso: false, mensagem: 'Pessoa não encontrada' });
    }

    res.json({ sucesso: true, pessoa: result.rows[0] });
  } catch (error) {
    console.error('Erro ao obter pessoa:', error);
    res.status(500).json({ sucesso: false, mensagem: 'Erro interno do servidor' });
  }
};

exports.atualizarPessoa = async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const { nome_pessoa, data_nascimento_pessoa, telefone_pessoa, email_pessoa } = req.body;

    let telefoneNovo;
    if (telefone_pessoa !== undefined) {
      telefoneNovo = normalizarTelefone(telefone_pessoa);
      if (!telefoneValido(telefoneNovo)) {
        return res.status(400).json({ sucesso: false, mensagem: MENSAGEM_TELEFONE });
      }
    }

    if (email_pessoa) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email_pessoa)) {
        return res.status(400).json({
          sucesso: false,
          mensagem: 'Formato de email inválido'
        });
      }
    }

    if (email_pessoa) {
      const emailEmUso = await query(
        'SELECT 1 FROM pessoa WHERE LOWER(email_pessoa) = LOWER($1) AND cpf_pessoa <> $2',
        [email_pessoa, id]
      );
      if (emailEmUso.rows.length > 0) {
        return res.status(400).json({ sucesso: false, mensagem: 'Este e-mail já está cadastrado em outra pessoa' });
      }
    }

    const existingPersonResult = await query(
      'SELECT cpf_pessoa, nome_pessoa, data_nascimento_pessoa, telefone_pessoa, senha_pessoa, email_pessoa FROM pessoa WHERE cpf_pessoa = $1',
      [id]
    );

    if (existingPersonResult.rows.length === 0) {
      return res.status(404).json({ sucesso: false, mensagem: 'Pessoa não encontrada' });
    }

    const currentPerson = existingPersonResult.rows[0];

    const nomeAtualizado = nome_pessoa !== undefined ? formatarNome(nome_pessoa) : currentPerson.nome_pessoa;
    if (nome_pessoa !== undefined && !nomeValido(nomeAtualizado)) return res.status(400).json({ sucesso: false, mensagem: MENSAGEM_NOME });
    const updatedFields = {
      nome_pessoa: nomeAtualizado,
      data_nascimento_pessoa: data_nascimento_pessoa !== undefined ? (data_nascimento_pessoa || null) : currentPerson.data_nascimento_pessoa,
      telefone_pessoa: telefoneNovo !== undefined ? telefoneNovo : currentPerson.telefone_pessoa,
      senha_pessoa: currentPerson.senha_pessoa, // admin nunca altera senha
      email_pessoa: email_pessoa !== undefined ? email_pessoa : currentPerson.email_pessoa
    };

    const updateResult = await query(
      'UPDATE pessoa SET nome_pessoa = $1, data_nascimento_pessoa = $2, telefone_pessoa = $3, senha_pessoa = $4, email_pessoa = $5 WHERE cpf_pessoa = $6 RETURNING cpf_pessoa, nome_pessoa, data_nascimento_pessoa, telefone_pessoa, email_pessoa',
      [updatedFields.nome_pessoa, updatedFields.data_nascimento_pessoa, updatedFields.telefone_pessoa, updatedFields.senha_pessoa, updatedFields.email_pessoa, id]
    );

    res.json({ sucesso: true, pessoa: updateResult.rows[0] });
  } catch (error) {
    console.error('Erro ao atualizar pessoa:', error);

    if (error.code === '23505') {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'Não foi possível atualizar: já existe um registro com esses dados.'
      });
    }

    res.status(500).json({ sucesso: false, mensagem: 'Erro interno do servidor' });
  }
};

exports.deletarPessoa = async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();

    const existingPersonResult = await query(
      'SELECT cpf_pessoa FROM pessoa WHERE cpf_pessoa = $1',
      [id]
    );

    if (existingPersonResult.rows.length === 0) {
      return res.status(404).json({ sucesso: false, mensagem: 'Pessoa não encontrada' });
    }

    await query(
      'DELETE FROM pessoa WHERE cpf_pessoa = $1',
      [id]
    );

    res.json({ sucesso: true, mensagem: 'Pessoa excluída com sucesso' });
  } catch (error) {
    console.error('Erro ao deletar pessoa:', error);

    if (error.code === '23503') {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'Não é possível deletar pessoa com dependências associadas'
      });
    }

    res.status(500).json({ sucesso: false, mensagem: 'Erro interno do servidor' });
  }
};

exports.obterPessoaPorEmail = async (req, res) => {
  try {
    const { email_pessoa } = req.params;

    if (!email_pessoa) {
      return res.status(400).json({ sucesso: false, mensagem: 'Email é obrigatório' });
    }

    const result = await query(
      'SELECT cpf_pessoa, nome_pessoa, data_nascimento_pessoa, telefone_pessoa, email_pessoa FROM pessoa WHERE email_pessoa = $1',
      [email_pessoa]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ sucesso: false, mensagem: 'Pessoa não encontrada' });
    }

    res.json({ sucesso: true, pessoa: result.rows[0] });
  } catch (error) {
    console.error('Erro ao obter pessoa por email:', error);
    res.status(500).json({ sucesso: false, mensagem: 'Erro interno do servidor' });
  }
};

exports.atualizarSenha = async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const { senha_atual, nova_senha } = req.body;

    if (!id) {
      return res.status(400).json({ sucesso: false, mensagem: 'CPF inválido' });
    }

    if (!senha_atual || !nova_senha) {
      return res.status(400).json({ sucesso: false, mensagem: 'Senha atual e nova senha são obrigatórias' });
    }

    const personResult = await query(
      'SELECT * FROM pessoa WHERE cpf_pessoa = $1',
      [id]
    );

    if (personResult.rows.length === 0) {
      return res.status(404).json({ sucesso: false, mensagem: 'Pessoa não encontrada' });
    }

    const person = personResult.rows[0];

    if (person.senha_pessoa !== senha_atual) {
      return res.status(400).json({ sucesso: false, mensagem: 'Senha atual incorreta' });
    }

    const updateResult = await query(
      'UPDATE pessoa SET senha_pessoa = $1 WHERE cpf_pessoa = $2 RETURNING cpf_pessoa, nome_pessoa, telefone_pessoa, data_nascimento_pessoa',
      [nova_senha, id]
    );

    res.json({ sucesso: true, pessoa: updateResult.rows[0] });
  } catch (error) {
    console.error('Erro ao atualizar senha:', error);
    res.status(500).json({ sucesso: false, mensagem: 'Erro interno do servidor' });
  }
};