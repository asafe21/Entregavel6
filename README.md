# Malha — gestão de vendas de camisas

Protótipo da Entrega Final (Ambientes de Desenvolvimento de Software). React + Node/Express + SQLite.

## Como rodar
Terminal 1 (API, porta 3001): `cd server && npm install && npm start`
Terminal 2 (site, porta 5173): `cd client && npm install && npm run dev`
Testes da API: `cd server && npm test`

Logins de demonstração: `admin@loja.com / admin123` e `vendedor@loja.com / vendedor123`.

## Requisitos
- Frontend: React (Vite) | Backend: Node + Express (API REST) | Banco: SQLite
- Controle de acesso: login com JWT. Vendedor vende e cadastra clientes; só o administrador cadastra camisas, repõe estoque, cancela vendas e cria usuários.
- Transações: login, cadastrar camisa, cadastrar cliente, registrar venda (baixa estoque), cancelar venda (devolve estoque), repor estoque.
- Relatório: faturamento, mais vendidas e estoque baixo (`GET /api/relatorio`).
- Testes formais: `server/tests/api.test.js` (Jest + Supertest). Versionamento: `git init`.
