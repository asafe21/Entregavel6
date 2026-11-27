const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const SECRET = process.env.JWT_SECRET || 'segredo-de-desenvolvimento';
const need = (cond, msg, status = 400) => { if (!cond) throw Object.assign(new Error(msg), { status }); };
const safe = fn => (req, res) => {
  try { fn(req, res); } catch (e) { res.status(e.status || 500).json({ erro: e.status ? e.message : 'Erro interno' }); }
};

function createApp(db) {
  const app = express();
  app.use(cors(), express.json());
  const get = (sql, ...p) => db.prepare(sql).get(...p);
  const all = (sql, ...p) => db.prepare(sql).all(...p);
  const run = (sql, ...p) => db.prepare(sql).run(...p);

  // Autenticação (JWT) e autorização por perfil
  const auth = (...perfis) => (req, res, next) => {
    try { req.user = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET); }
    catch { return res.status(401).json({ erro: 'Faça login para continuar' }); }
    if (perfis.length && !perfis.includes(req.user.perfil)) return res.status(403).json({ erro: 'Você não tem permissão para esta ação' });
    next();
  };

  app.post('/api/login', safe((req, res) => {
    const { email, senha } = req.body;
    const u = get('SELECT * FROM usuarios WHERE email=?', email);
    need(u && bcrypt.compareSync(String(senha || ''), u.senha), 'E-mail ou senha incorretos', 401);
    const usuario = { id: u.id, nome: u.nome, perfil: u.perfil };
    res.json({ token: jwt.sign(usuario, SECRET, { expiresIn: '8h' }), usuario });
  }));

  app.post('/api/usuarios', auth('admin'), safe((req, res) => {
    const { nome, email, senha, perfil } = req.body;
    need(nome && email && String(senha || '').length >= 6, 'Informe nome, e-mail e uma senha com 6+ caracteres');
    need(['admin', 'vendedor'].includes(perfil), 'Perfil inválido');
    need(!get('SELECT 1 FROM usuarios WHERE email=?', email), 'E-mail já cadastrado', 409);
    const r = run('INSERT INTO usuarios(nome,email,senha,perfil) VALUES(?,?,?,?)', nome, email, bcrypt.hashSync(senha, 8), perfil);
    res.status(201).json({ id: r.lastInsertRowid, nome, email, perfil });
  }));

  app.get('/api/produtos', auth(), safe((req, res) => res.json(all('SELECT * FROM produtos ORDER BY nome, cor, id'))));

  app.post('/api/produtos', auth('admin'), safe((req, res) => {
    const { nome, tamanho, cor, preco, estoque = 0 } = req.body;
    need(nome && tamanho && cor, 'Informe modelo, tamanho e cor');
    need(Number(preco) > 0, 'O preço deve ser maior que zero');
    need(Number.isInteger(estoque) && estoque >= 0, 'Estoque inválido');
    const r = run('INSERT INTO produtos(nome,tamanho,cor,preco,estoque) VALUES(?,?,?,?,?)', nome, tamanho, cor, Number(preco), estoque);
    res.status(201).json(get('SELECT * FROM produtos WHERE id=?', r.lastInsertRowid));
  }));

  app.post('/api/produtos/:id/estoque', auth('admin'), safe((req, res) => {
    const q = req.body.quantidade;
    need(Number.isInteger(q) && q > 0, 'A quantidade deve ser um número inteiro maior que zero');
    need(get('SELECT 1 FROM produtos WHERE id=?', req.params.id), 'Camisa não encontrada', 404);
    run('UPDATE produtos SET estoque = estoque + ? WHERE id=?', q, req.params.id);
    res.json(get('SELECT * FROM produtos WHERE id=?', req.params.id));
  }));

  app.get('/api/clientes', auth(), safe((req, res) => res.json(all('SELECT * FROM clientes ORDER BY nome'))));

  app.post('/api/clientes', auth(), safe((req, res) => {
    const { nome, email = null, telefone = null, cidade = null } = req.body;
    need(nome && nome.trim(), 'Informe o nome do cliente');
    const r = run('INSERT INTO clientes(nome,email,telefone,cidade) VALUES(?,?,?,?)', nome.trim(), email, telefone, cidade);
    res.status(201).json(get('SELECT * FROM clientes WHERE id=?', r.lastInsertRowid));
  }));

  app.get('/api/vendas', auth(), safe((req, res) => res.json(all(
    `SELECT v.*, c.nome AS cliente, u.nome AS vendedor FROM vendas v
     LEFT JOIN clientes c ON c.id = v.cliente_id JOIN usuarios u ON u.id = v.usuario_id ORDER BY v.id DESC`))));

  // Venda atômica: ou baixa todo o estoque e grava a venda, ou nada acontece
  app.post('/api/vendas', auth(), safe((req, res) => {
    const { cliente_id = null, pagamento, itens } = req.body;
    need(['pix', 'cartao', 'dinheiro'].includes(pagamento), 'Escolha a forma de pagamento');
    need(Array.isArray(itens) && itens.length, 'Adicione ao menos uma camisa à venda');
    const id = db.transaction(() => {
      if (cliente_id) need(get('SELECT 1 FROM clientes WHERE id=?', cliente_id), 'Cliente não encontrado', 404);
      let total = 0;
      const linhas = itens.map(({ produto_id, qtd }) => {
        const p = get('SELECT * FROM produtos WHERE id=?', produto_id);
        need(p, 'Camisa não encontrada', 404);
        need(Number.isInteger(qtd) && qtd > 0, 'Quantidade inválida');
        need(p.estoque >= qtd, `Estoque insuficiente: ${p.nome} ${p.tamanho}/${p.cor} (restam ${p.estoque})`, 409);
        run('UPDATE produtos SET estoque = estoque - ? WHERE id=?', qtd, p.id);
        total += p.preco * qtd;
        return { p, qtd };
      });
      const v = run('INSERT INTO vendas(cliente_id,usuario_id,pagamento,total) VALUES(?,?,?,?)', cliente_id, req.user.id, pagamento, Math.round(total * 100) / 100);
      linhas.forEach(({ p, qtd }) => run('INSERT INTO itens(venda_id,produto_id,qtd,preco) VALUES(?,?,?,?)', v.lastInsertRowid, p.id, qtd, p.preco));
      return v.lastInsertRowid;
    })();
    res.status(201).json(get('SELECT * FROM vendas WHERE id=?', id));
  }));

  app.post('/api/vendas/:id/cancelar', auth('admin'), safe((req, res) => {
    const v = get('SELECT * FROM vendas WHERE id=?', req.params.id);
    need(v, 'Venda não encontrada', 404);
    need(v.status === 'concluida', 'Esta venda já foi cancelada', 409);
    db.transaction(() => {
      all('SELECT produto_id, qtd FROM itens WHERE venda_id=?', v.id).forEach(i => run('UPDATE produtos SET estoque = estoque + ? WHERE id=?', i.qtd, i.produto_id));
      run("UPDATE vendas SET status='cancelada' WHERE id=?", v.id);
    })();
    res.json({ ok: true });
  }));

  app.get('/api/relatorio', auth(), safe((req, res) => {
    const r = get("SELECT COUNT(*) AS vendas, COALESCE(SUM(total),0) AS faturamento FROM vendas WHERE status='concluida'");
    const top = all(`SELECT p.nome || ' ' || p.tamanho || '/' || p.cor AS nome, SUM(i.qtd) AS qtd FROM itens i
      JOIN vendas v ON v.id = i.venda_id AND v.status='concluida' JOIN produtos p ON p.id = i.produto_id
      GROUP BY p.id ORDER BY qtd DESC LIMIT 5`);
    res.json({ ...r, top, baixo: all('SELECT * FROM produtos WHERE estoque <= 5 ORDER BY estoque, nome') });
  }));

  return app;
}
module.exports = { createApp };
