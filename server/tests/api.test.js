const request = require('supertest');
const { openDb } = require('../src/db');
const { createApp } = require('../src/app');

let app;
beforeEach(() => { app = createApp(openDb(':memory:')); });

const login = async (email, senha) => (await request(app).post('/api/login').send({ email, senha })).body.token;
const admin = () => login('admin@loja.com', 'admin123');
const vendedor = () => login('vendedor@loja.com', 'vendedor123');
const h = t => ({ Authorization: `Bearer ${t}` });
const produtos = async t => (await request(app).get('/api/produtos').set(h(t))).body;

test('login com senha errada retorna 401', async () => {
  const r = await request(app).post('/api/login').send({ email: 'admin@loja.com', senha: 'errada' });
  expect(r.status).toBe(401);
});

test('rotas protegidas exigem token', async () => {
  expect((await request(app).get('/api/produtos')).status).toBe(401);
});

test('vendedor não cadastra camisa (403), administrador cadastra (201)', async () => {
  const body = { nome: 'Camisa Lisa', tamanho: 'M', cor: 'Preto', preco: 59.9, estoque: 3 };
  expect((await request(app).post('/api/produtos').set(h(await vendedor())).send(body)).status).toBe(403);
  expect((await request(app).post('/api/produtos').set(h(await admin())).send(body)).status).toBe(201);
});

test('venda baixa o estoque e o cancelamento devolve', async () => {
  const t = await admin();
  const [p] = await produtos(t);
  const v = await request(app).post('/api/vendas').set(h(t)).send({ pagamento: 'pix', itens: [{ produto_id: p.id, qtd: 2 }] });
  expect(v.status).toBe(201);
  expect(v.body.total).toBeCloseTo(p.preco * 2);
  const estoque = async () => (await produtos(t)).find(x => x.id === p.id).estoque;
  expect(await estoque()).toBe(p.estoque - 2);
  await request(app).post(`/api/vendas/${v.body.id}/cancelar`).set(h(t));
  expect(await estoque()).toBe(p.estoque);
});

test('venda acima do estoque retorna 409 e não altera nada', async () => {
  const t = await admin();
  const [p] = await produtos(t);
  const v = await request(app).post('/api/vendas').set(h(t)).send({ pagamento: 'pix', itens: [{ produto_id: p.id, qtd: p.estoque + 1 }] });
  expect(v.status).toBe(409);
  expect((await produtos(t))[0].estoque).toBe(p.estoque);
});

test('reposição soma ao estoque e o relatório reflete a venda', async () => {
  const t = await admin();
  const [p] = await produtos(t);
  const r = await request(app).post(`/api/produtos/${p.id}/estoque`).set(h(t)).send({ quantidade: 5 });
  expect(r.body.estoque).toBe(p.estoque + 5);
  await request(app).post('/api/vendas').set(h(t)).send({ pagamento: 'cartao', itens: [{ produto_id: p.id, qtd: 1 }] });
  const rel = (await request(app).get('/api/relatorio').set(h(t))).body;
  expect(rel.vendas).toBe(1);
  expect(rel.faturamento).toBeCloseTo(p.preco);
});
