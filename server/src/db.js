const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

function openDb(file = 'loja.db') {
  const db = new Database(file);
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios(id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT UNIQUE NOT NULL, senha TEXT NOT NULL, perfil TEXT NOT NULL CHECK(perfil IN ('admin','vendedor')));
    CREATE TABLE IF NOT EXISTS produtos(id INTEGER PRIMARY KEY, nome TEXT NOT NULL, tamanho TEXT NOT NULL, cor TEXT NOT NULL, preco REAL NOT NULL CHECK(preco > 0), estoque INTEGER NOT NULL DEFAULT 0 CHECK(estoque >= 0));
    CREATE TABLE IF NOT EXISTS clientes(id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT, telefone TEXT, cidade TEXT);
    CREATE TABLE IF NOT EXISTS vendas(id INTEGER PRIMARY KEY, cliente_id INTEGER REFERENCES clientes(id), usuario_id INTEGER NOT NULL REFERENCES usuarios(id), pagamento TEXT NOT NULL, total REAL NOT NULL, status TEXT NOT NULL DEFAULT 'concluida', criada_em TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE IF NOT EXISTS itens(id INTEGER PRIMARY KEY, venda_id INTEGER NOT NULL REFERENCES vendas(id), produto_id INTEGER NOT NULL REFERENCES produtos(id), qtd INTEGER NOT NULL CHECK(qtd > 0), preco REAL NOT NULL);
  `);
  if (!db.prepare('SELECT 1 FROM usuarios').get()) {
    const u = db.prepare('INSERT INTO usuarios(nome,email,senha,perfil) VALUES(?,?,?,?)');
    u.run('Administrador', 'admin@loja.com', bcrypt.hashSync('admin123', 8), 'admin');
    u.run('Vendedor', 'vendedor@loja.com', bcrypt.hashSync('vendedor123', 8), 'vendedor');
    const p = db.prepare('INSERT INTO produtos(nome,tamanho,cor,preco,estoque) VALUES(?,?,?,?,?)');
    [['Camisa Básica', 'P', 'Preto', 49.9, 12], ['Camisa Básica', 'M', 'Preto', 49.9, 20], ['Camisa Básica', 'G', 'Branco', 49.9, 8],
     ['Camisa Polo', 'M', 'Azul', 89.9, 10], ['Camisa Polo', 'G', 'Verde', 89.9, 4], ['Camisa Estampada', 'M', 'Vermelho', 69.9, 15]]
      .forEach(r => p.run(...r));
    db.prepare('INSERT INTO clientes(nome,email,telefone,cidade) VALUES(?,?,?,?)').run('Maria Souza', 'maria@email.com', '(85) 99999-0000', 'Fortaleza');
  }
  return db;
}
module.exports = { openDb };
